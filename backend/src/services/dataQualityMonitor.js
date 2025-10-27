const { logger } = require('../utils/logger');
const Price = require('../models/Price');
const ScrapingLog = require('../models/ScrapingLog');
const AccuracyValidator = require('./accuracyValidator');
const NotificationService = require('./notificationService');
const GDPRAuditLog = require('../models/GDPRAuditLog');

class DataQualityMonitor {
  constructor() {
    this.alertThresholds = {
      accuracyRate: 0.85, // 85% accuracy minimum
      errorRate: 0.10, // 10% error rate maximum
      dataFreshnessHours: 24, // Data should be fresh within 24 hours
      anomalyRate: 0.05 // 5% anomaly rate maximum
    };

    this.monitoringInterval = 60 * 60 * 1000; // 1 hour
    this.startMonitoring();
  }

  startMonitoring() {
    // Run initial check
    this.performQualityCheck();

    // Schedule regular monitoring
    setInterval(() => {
      this.performQualityCheck();
    }, this.monitoringInterval);
  }

  async performQualityCheck() {
    try {
      logger.info('Starting data quality monitoring check');

      const results = {
        timestamp: new Date(),
        checks: {
          accuracy: await this.checkDataAccuracy(),
          freshness: await this.checkDataFreshness(),
          errors: await this.checkErrorRates(),
          anomalies: await this.checkAnomalies(),
          completeness: await this.checkDataCompleteness()
        }
      };

      // Generate alerts for issues
      const alerts = this.generateAlerts(results);

      // Send notifications for critical issues
      if (alerts.length > 0) {
        await this.sendQualityAlerts(alerts);
      }

      // Log monitoring results
      await GDPRAuditLog.create({
        action: 'data_quality_monitoring',
        status: 'completed',
        details: {
          results,
          alertsGenerated: alerts.length
        },
        metadata: {
          dataCategories: ['monitoring_data'],
          monitoringType: 'automated_quality_check'
        }
      });

      logger.info(`Data quality check completed. Generated ${alerts.length} alerts.`);
      return results;
    } catch (error) {
      logger.error('Data quality monitoring failed:', error);

      // Log monitoring failure
      await GDPRAuditLog.create({
        action: 'data_quality_monitoring',
        status: 'failed',
        errorMessage: error.message,
        metadata: {
          dataCategories: ['monitoring_data'],
          monitoringType: 'automated_quality_check'
        }
      });

      throw error;
    }
  }

  async checkDataAccuracy() {
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      // Get recent prices for accuracy validation
      const recentPrices = await Price.find({
        timestamp: { $gte: sevenDaysAgo }
      }).sort({ timestamp: -1 }).limit(1000);

      if (recentPrices.length === 0) {
        return {
          status: 'insufficient_data',
          accuracyRate: 0,
          totalChecked: 0,
          message: 'No recent price data available for accuracy check'
        };
      }

      // Group by product and validate accuracy
      const productGroups = {};
      recentPrices.forEach(price => {
        if (!productGroups[price.productId]) {
          productGroups[price.productId] = [];
        }
        productGroups[price.productId].push(price);
      });

      let accurateCount = 0;
      let totalChecked = 0;

      for (const [productId, prices] of Object.entries(productGroups)) {
        if (prices.length >= 3) {
          // Use the most recent price for validation
          const latestPrice = prices[0];
          const validation = await AccuracyValidator.validatePriceAccuracy(
            productId,
            latestPrice.currentPrice,
            0.02 // 2% threshold
          );

          if (validation.isAccurate) {
            accurateCount++;
          }
          totalChecked++;
        }
      }

      const accuracyRate = totalChecked > 0 ? accurateCount / totalChecked : 0;

      return {
        status: accuracyRate >= this.alertThresholds.accuracyRate ? 'good' : 'warning',
        accuracyRate: Math.round(accuracyRate * 10000) / 100,
        totalChecked,
        accurateCount,
        threshold: this.alertThresholds.accuracyRate * 100
      };
    } catch (error) {
      logger.error('Accuracy check failed:', error);
      return {
        status: 'error',
        error: error.message
      };
    }
  }

  async checkDataFreshness() {
    try {
      const twentyFourHoursAgo = new Date();
      twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);

      const freshDataCount = await Price.countDocuments({
        timestamp: { $gte: twentyFourHoursAgo }
      });

      const totalDataCount = await Price.countDocuments();
      const freshnessRate = totalDataCount > 0 ? freshDataCount / totalDataCount : 0;

      return {
        status: freshnessRate >= 0.8 ? 'good' : 'warning', // 80% should be fresh
        freshnessRate: Math.round(freshnessRate * 10000) / 100,
        freshDataCount,
        totalDataCount,
        thresholdHours: this.alertThresholds.dataFreshnessHours
      };
    } catch (error) {
      logger.error('Freshness check failed:', error);
      return {
        status: 'error',
        error: error.message
      };
    }
  }

  async checkErrorRates() {
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const logs = await ScrapingLog.find({
        timestamp: { $gte: sevenDaysAgo }
      });

      const totalLogs = logs.length;
      const errorLogs = logs.filter(log => log.status === 'error').length;
      const errorRate = totalLogs > 0 ? errorLogs / totalLogs : 0;

      return {
        status: errorRate <= this.alertThresholds.errorRate ? 'good' : 'critical',
        errorRate: Math.round(errorRate * 10000) / 100,
        totalLogs,
        errorLogs,
        threshold: this.alertThresholds.errorRate * 100
      };
    } catch (error) {
      logger.error('Error rate check failed:', error);
      return {
        status: 'error',
        error: error.message
      };
    }
  }

  async checkAnomalies() {
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const recentPrices = await Price.find({
        timestamp: { $gte: thirtyDaysAgo }
      }).sort({ timestamp: -1 }).limit(5000);

      // Group by product
      const productGroups = {};
      recentPrices.forEach(price => {
        if (!productGroups[price.productId]) {
          productGroups[price.productId] = [];
        }
        productGroups[price.productId].push(price);
      });

      let anomalyCount = 0;
      let totalChecked = 0;

      for (const [productId, prices] of Object.entries(productGroups)) {
        if (prices.length >= 5) {
          const latestPrice = prices[0];
          const anomalyCheck = await AccuracyValidator.detectAnomalies(
            productId,
            latestPrice.currentPrice
          );

          if (anomalyCheck.isAnomaly) {
            anomalyCount++;
          }
          totalChecked++;
        }
      }

      const anomalyRate = totalChecked > 0 ? anomalyCount / totalChecked : 0;

      return {
        status: anomalyRate <= this.alertThresholds.anomalyRate ? 'good' : 'warning',
        anomalyRate: Math.round(anomalyRate * 10000) / 100,
        anomalyCount,
        totalChecked,
        threshold: this.alertThresholds.anomalyRate * 100
      };
    } catch (error) {
      logger.error('Anomaly check failed:', error);
      return {
        status: 'error',
        error: error.message
      };
    }
  }

  async checkDataCompleteness() {
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const recentPrices = await Price.find({
        timestamp: { $gte: sevenDaysAgo }
      }).limit(1000);

      let completeRecords = 0;
      let totalRecords = recentPrices.length;

      // Check for required fields
      recentPrices.forEach(price => {
        if (price.productId &&
            price.site &&
            price.productName &&
            price.currentPrice &&
            price.timestamp) {
          completeRecords++;
        }
      });

      const completenessRate = totalRecords > 0 ? completeRecords / totalRecords : 0;

      return {
        status: completenessRate >= 0.95 ? 'good' : 'warning', // 95% completeness minimum
        completenessRate: Math.round(completenessRate * 10000) / 100,
        completeRecords,
        totalRecords
      };
    } catch (error) {
      logger.error('Completeness check failed:', error);
      return {
        status: 'error',
        error: error.message
      };
    }
  }

  generateAlerts(results) {
    const alerts = [];

    // Accuracy alerts
    if (results.checks.accuracy.status === 'warning') {
      alerts.push({
        type: 'accuracy',
        severity: 'high',
        message: `Data accuracy rate (${results.checks.accuracy.accuracyRate}%) below threshold (${results.checks.accuracy.threshold}%)`,
        details: results.checks.accuracy
      });
    }

    // Error rate alerts
    if (results.checks.errors.status === 'critical') {
      alerts.push({
        type: 'error_rate',
        severity: 'critical',
        message: `Scraping error rate (${results.checks.errors.errorRate}%) above threshold (${results.checks.errors.threshold}%)`,
        details: results.checks.errors
      });
    }

    // Freshness alerts
    if (results.checks.freshness.status === 'warning') {
      alerts.push({
        type: 'data_freshness',
        severity: 'medium',
        message: `Data freshness rate (${results.checks.freshness.freshnessRate}%) indicates stale data`,
        details: results.checks.freshness
      });
    }

    // Anomaly alerts
    if (results.checks.anomalies.status === 'warning') {
      alerts.push({
        type: 'anomalies',
        severity: 'medium',
        message: `Anomaly rate (${results.checks.anomalies.anomalyRate}%) above threshold (${results.checks.anomalies.threshold}%)`,
        details: results.checks.anomalies
      });
    }

    // Completeness alerts
    if (results.checks.completeness.status === 'warning') {
      alerts.push({
        type: 'data_completeness',
        severity: 'medium',
        message: `Data completeness rate (${results.checks.completeness.completenessRate}%) below acceptable level`,
        details: results.checks.completeness
      });
    }

    return alerts;
  }

  async sendQualityAlerts(alerts) {
    try {
      // In a real implementation, this would send alerts to administrators
      // For now, we'll log them and could send email notifications

      for (const alert of alerts) {
        logger.warn(`Data Quality Alert: ${alert.type} - ${alert.message}`, {
          severity: alert.severity,
          details: alert.details
        });

        // TODO: Send email/SMS notifications to administrators
        // await NotificationService.sendAdminAlert(alert);
      }

      // Log alerts
      await GDPRAuditLog.create({
        action: 'data_quality_alert',
        status: 'completed',
        details: {
          alertsGenerated: alerts.length,
          alertTypes: alerts.map(a => a.type),
          severities: alerts.map(a => a.severity)
        },
        metadata: {
          dataCategories: ['monitoring_data'],
          alertType: 'quality_monitoring'
        }
      });

    } catch (error) {
      logger.error('Failed to send quality alerts:', error);
    }
  }

  // Manual quality check endpoint
  async runManualCheck() {
    return await this.performQualityCheck();
  }

  // Get quality metrics for dashboard
  async getQualityMetrics(timeframe = 30) {
    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - timeframe);

      // Get accuracy trends
      const accuracyLogs = await GDPRAuditLog.find({
        action: 'data_accuracy_validation',
        createdAt: { $gte: startDate }
      }).sort({ createdAt: -1 }).limit(1000);

      // Calculate accuracy trend
      const accuracyTrend = this.calculateAccuracyTrend(accuracyLogs);

      return {
        timeframe,
        metrics: {
          accuracy: accuracyTrend,
          currentStatus: await this.getCurrentStatus(),
          alertsCount: await GDPRAuditLog.countDocuments({
            action: 'data_quality_alert',
            createdAt: { $gte: startDate }
          })
        }
      };
    } catch (error) {
      logger.error('Failed to get quality metrics:', error);
      throw error;
    }
  }

  calculateAccuracyTrend(logs) {
    const passed = logs.filter(log => log.metadata?.accuracyResult === 'passed').length;
    const total = logs.length;
    const rate = total > 0 ? (passed / total) * 100 : 0;

    return {
      rate: Math.round(rate * 100) / 100,
      passed,
      total,
      trend: rate >= 85 ? 'good' : rate >= 70 ? 'warning' : 'critical'
    };
  }

  async getCurrentStatus() {
    const results = await this.performQualityCheck();
    return {
      overall: this.calculateOverallStatus(results.checks),
      checks: results.checks,
      lastChecked: results.timestamp
    };
  }

  calculateOverallStatus(checks) {
    const statuses = Object.values(checks).map(check => check.status);

    if (statuses.includes('error') || statuses.includes('critical')) {
      return 'critical';
    } else if (statuses.includes('warning')) {
      return 'warning';
    } else if (statuses.every(status => status === 'good')) {
      return 'good';
    } else {
      return 'unknown';
    }
  }
}

module.exports = new DataQualityMonitor();