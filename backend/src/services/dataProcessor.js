const logger = require('../utils/logger');

class DataProcessor {
  static validatePrice(price) {
    if (typeof price !== 'number' || isNaN(price) || price <= 0) {
      throw new Error(`Invalid price: ${price}`);
    }
    return true;
  }

  static normalizePrice(price, site) {
    try {
      this.validatePrice(price);

      // Round to 2 decimal places
      const normalized = Math.round(price * 100) / 100;

      // Apply site-specific normalization if needed
      const siteSpecificRules = {
        amazon: (p) => p, // Amazon prices are usually clean
        ebay: (p) => p, // eBay prices are usually clean
        walmart: (p) => p, // Walmart prices are usually clean
        bestbuy: (p) => p, // Best Buy prices are usually clean
        target: (p) => p, // Target prices are usually clean
        costco: (p) => p, // Costco prices are usually clean
        homedepot: (p) => p, // Home Depot prices are usually clean
        lowes: (p) => p, // Lowe's prices are usually clean
        newegg: (p) => p, // Newegg prices are usually clean
        aliexpress: (p) => p // AliExpress prices are usually clean
      };

      const rule = siteSpecificRules[site.toLowerCase()] || ((p) => p);
      return rule(normalized);
    } catch (error) {
      logger.error(`Price normalization failed for site ${site}: ${error.message}`);
      throw error;
    }
  }

  static cleanProductName(name) {
    if (!name || typeof name !== 'string') {
      return 'Unknown Product';
    }

    return name
      .trim()
      .replace(/\s+/g, ' ') // Replace multiple spaces with single space
      .replace(/[^\w\s\-.,&()]/g, '') // Remove special characters except common ones
      .substring(0, 200); // Limit length
  }

  static validateAccuracy(currentPrice, previousPrice, threshold = 0.02) {
    if (!previousPrice || previousPrice <= 0) {
      return { isAccurate: true, deviation: 0 };
    }

    const deviation = Math.abs(currentPrice - previousPrice) / previousPrice;
    const isAccurate = deviation <= threshold;

    return {
      isAccurate,
      deviation: Math.round(deviation * 10000) / 100, // Convert to percentage with 2 decimal places
      threshold: threshold * 100
    };
  }

  static calculatePriceChange(currentPrice, previousPrice) {
    if (!previousPrice || previousPrice <= 0) {
      return {
        changeAmount: 0,
        changePercent: 0,
        direction: 'no_change'
      };
    }

    const changeAmount = currentPrice - previousPrice;
    const changePercent = (changeAmount / previousPrice) * 100;

    let direction = 'no_change';
    if (changeAmount > 0.01) direction = 'increase';
    else if (changeAmount < -0.01) direction = 'decrease';

    return {
      changeAmount: Math.round(changeAmount * 100) / 100,
      changePercent: Math.round(changePercent * 100) / 100,
      direction
    };
  }

  static processScrapedData(rawData, site) {
    try {
      const processedData = {
        site: site.toLowerCase(),
        productName: this.cleanProductName(rawData.productName),
        currentPrice: this.normalizePrice(rawData.price, site),
        url: rawData.url,
        available: Boolean(rawData.available),
        timestamp: new Date(),
        metadata: {
          scrapedAt: new Date(),
          processingVersion: '1.0'
        }
      };

      // Validate processed data
      this.validatePrice(processedData.currentPrice);

      logger.info(`Successfully processed data for ${site}: ${processedData.productName} - $${processedData.currentPrice}`);

      return processedData;
    } catch (error) {
      logger.error(`Data processing failed for ${site}: ${error.message}`);
      throw new Error(`Data processing failed: ${error.message}`);
    }
  }

  static generateProductId(site, url) {
    // Create a consistent product ID from URL
    const urlObj = new URL(url);
    const pathParts = urlObj.pathname.split('/').filter(part => part.length > 0);

    // Extract product identifier from URL path
    let productId = pathParts[pathParts.length - 1];

    // Clean up the product ID
    productId = productId.replace(/[^\w\-]/g, '').substring(0, 50);

    return `${site.toLowerCase()}_${productId}`;
  }

  static sanitizeUrl(url) {
    if (!url || typeof url !== 'string') {
      throw new Error('Invalid URL provided');
    }

    try {
      const urlObj = new URL(url);
      // Remove tracking parameters
      const trackingParams = ['tag', 'ref', 'utm_source', 'utm_medium', 'utm_campaign'];
      trackingParams.forEach(param => urlObj.searchParams.delete(param));

      return urlObj.toString();
    } catch (error) {
      throw new Error(`Invalid URL format: ${url}`);
    }
  }
}

module.exports = DataProcessor;