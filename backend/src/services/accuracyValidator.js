const logger = require('../utils/logger');
const Price = require('../models/Price');
const GDPRAuditLog = require('../models/GDPRAuditLog');

class AccuracyValidator {
  static async validatePriceAccuracy(productId, newPrice, threshold = 0.02, req = null) {
    try {
      // Get recent price history (last 7 days)
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const recentPrices = await Price.find({
        productId,
        timestamp: { $gte: sevenDaysAgo }
      }).sort({ timestamp: -1 }).limit(10);

      if (recentPrices.length === 0) {
        const result = {
          isAccurate: true,
          deviation: 0,
          confidence: 'low',
          reason: 'No historical data available',
          validationTimestamp: new Date()
        };

        // Log validation attempt
        await GDPRAuditLog.create({
          action: 'data_accuracy_validation',
          status: 'completed',
          details: {
            productId,
            newPrice,
            result,
            validationType: 'price_accuracy'
          },
          metadata: {
            dataCategories: ['price_data'],
            validationThreshold: threshold
          }
        });

        return result;
      }

      // Calculate average of recent prices
      const prices = recentPrices.map(p => p.currentPrice);
      const averagePrice = prices.reduce((sum, price) => sum + price, 0) / prices.length;

      // Calculate deviation from average
      const deviation = Math.abs(newPrice - averagePrice) / averagePrice;
      const isAccurate = deviation <= threshold;

      // Determine confidence level
      let confidence = 'low';
      if (recentPrices.length >= 5) confidence = 'medium';
      if (recentPrices.length >= 10) confidence = 'high';

      // Additional checks
      const maxPrice = Math.max(...prices);
      const minPrice = Math.min(...prices);
      const priceRange = maxPrice - minPrice;
      const isWithinRange = newPrice >= minPrice * 0.5 && newPrice <= maxPrice * 1.5;

      const result = {
        isAccurate,
        deviation: Math.round(deviation * 10000) / 100, // Convert to percentage
        threshold: threshold * 100,
        confidence,
        averagePrice: Math.round(averagePrice * 100) / 100,
        priceRange: Math.round(priceRange * 100) / 100,
        isWithinRange,
        sampleSize: recentPrices.length,
        validationTimestamp: new Date()
      };

      // Log validation result
      await GDPRAuditLog.create({
        action: 'data_accuracy_validation',
        status: 'completed',
        details: {
          productId,
          newPrice,
          result,
          historicalPrices: prices.slice(0, 5), // Log last 5 prices for audit
          validationType: 'price_accuracy'
        },
        metadata: {
          dataCategories: ['price_data'],
          validationThreshold: threshold,
          accuracyResult: isAccurate ? 'passed' : 'failed'
        }
      });

      return result;
    } catch (error) {
      logger.error(`Error validating price accuracy for ${productId}: ${error.message}`);

      const errorResult = {
        isAccurate: false,
        deviation: 0,
        confidence: 'error',
        reason: `Validation error: ${error.message}`,
        validationTimestamp: new Date()
      };

      // Log validation error
      await GDPRAuditLog.create({
        action: 'data_accuracy_validation',
        status: 'failed',
        errorMessage: error.message,
        details: {
          productId,
          newPrice,
          result: errorResult,
          validationType: 'price_accuracy'
        },
        metadata: {
          dataCategories: ['price_data'],
          validationThreshold: threshold
        }
      });

      return errorResult;
    }
  }

  static async validateBatchAccuracy(priceDataArray) {
    const results = [];

    for (const priceData of priceDataArray) {
      const productId = priceData.productId || `${priceData.site}_${priceData.url}`;
      const validation = await this.validatePriceAccuracy(productId, priceData.currentPrice);

      results.push({
        productId,
        price: priceData.currentPrice,
        validation
      });
    }

    // Summary statistics
    const accurateCount = results.filter(r => r.validation.isAccurate).length;
    const totalCount = results.length;
    const accuracyRate = totalCount > 0 ? (accurateCount / totalCount) * 100 : 0;

    return {
      results,
      summary: {
        totalProducts: totalCount,
        accurateProducts: accurateCount,
        accuracyRate: Math.round(accuracyRate * 100) / 100,
        averageDeviation: results.length > 0 ?
          results.reduce((sum, r) => sum + r.validation.deviation, 0) / results.length : 0
      }
    };
  }

  static async detectAnomalies(productId, newPrice) {
    try {
      // Get price history for trend analysis
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const priceHistory = await Price.find({
        productId,
        timestamp: { $gte: thirtyDaysAgo }
      }).sort({ timestamp: 1 });

      if (priceHistory.length < 3) {
        return { isAnomaly: false, reason: 'Insufficient data for anomaly detection' };
      }

      // Simple anomaly detection using standard deviation
      const prices = priceHistory.map(p => p.currentPrice);
      const mean = prices.reduce((sum, price) => sum + price, 0) / prices.length;
      const variance = prices.reduce((sum, price) => sum + Math.pow(price - mean, 2), 0) / prices.length;
      const stdDev = Math.sqrt(variance);

      // Check if new price is more than 3 standard deviations from mean
      const zScore = Math.abs(newPrice - mean) / stdDev;
      const isAnomaly = zScore > 3;

      return {
        isAnomaly,
        zScore: Math.round(zScore * 100) / 100,
        mean: Math.round(mean * 100) / 100,
        stdDev: Math.round(stdDev * 100) / 100,
        confidence: isAnomaly ? 'high' : 'normal'
      };
    } catch (error) {
      logger.error(`Error detecting anomalies for ${productId}: ${error.message}`);
      return { isAnomaly: false, reason: `Detection error: ${error.message}` };
    }
  }

  static async getAccuracyReport(site, days = 7) {
    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      const prices = await Price.find({
        site,
        timestamp: { $gte: startDate }
      }).sort({ timestamp: -1 });

      if (prices.length === 0) {
        return { site, period: `${days} days`, message: 'No data available' };
      }

      // Group by product
      const productGroups = {};
      prices.forEach(price => {
        if (!productGroups[price.productId]) {
          productGroups[price.productId] = [];
        }
        productGroups[price.productId].push(price);
      });

      // Calculate accuracy metrics for each product
      const productMetrics = [];
      for (const [productId, productPrices] of Object.entries(productGroups)) {
        if (productPrices.length >= 2) {
          const sortedPrices = productPrices.sort((a, b) => a.timestamp - b.timestamp);
          const priceChanges = [];

          for (let i = 1; i < sortedPrices.length; i++) {
            const prevPrice = sortedPrices[i - 1].currentPrice;
            const currPrice = sortedPrices[i].currentPrice;
            const change = Math.abs(currPrice - prevPrice) / prevPrice;
            priceChanges.push(change);
          }

          const avgChange = priceChanges.reduce((sum, change) => sum + change, 0) / priceChanges.length;
          const maxChange = Math.max(...priceChanges);

          productMetrics.push({
            productId,
            priceCount: productPrices.length,
            avgDailyChange: Math.round(avgChange * 10000) / 100,
            maxDailyChange: Math.round(maxChange * 10000) / 100,
            volatility: maxChange > 0.1 ? 'high' : maxChange > 0.05 ? 'medium' : 'low'
          });
        }
      }

      return {
        site,
        period: `${days} days`,
        totalPrices: prices.length,
        uniqueProducts: Object.keys(productGroups).length,
        averageVolatility: productMetrics.length > 0 ?
          productMetrics.reduce((sum, p) => sum + p.avgDailyChange, 0) / productMetrics.length : 0,
        highVolatilityProducts: productMetrics.filter(p => p.volatility === 'high').length,
        productMetrics: productMetrics.slice(0, 10) // Top 10 for brevity
      };
    } catch (error) {
      logger.error(`Error generating accuracy report for ${site}: ${error.message}`);
      return { site, error: error.message };
    }
  }
}

module.exports = AccuracyValidator;