const cron = require('node-cron');
const { logger } = require('../utils/logger');
const Alert = require('../models/Alert');
const Price = require('../models/Price');
const NotificationService = require('./notificationService');
const RateLimiter = require('./rateLimiter');

class AlertProcessor {
  constructor() {
    this.isProcessing = false;
    this.rateLimiter = new RateLimiter();
    this.scheduleAlertProcessing();
  }

  scheduleAlertProcessing() {
    // Process alerts every 5 minutes
    cron.schedule('*/5 * * * *', async () => {
      try {
        if (!this.isProcessing) {
          await this.processPendingAlerts();
        }
      } catch (error) {
        logger.error('Scheduled alert processing failed:', error);
      }
    });

    logger.info('Alert processing scheduled to run every 5 minutes');
  }

  async processPendingAlerts() {
    if (this.isProcessing) {
      return;
    }

    this.isProcessing = true;

    try {
      logger.info('Starting alert processing cycle');

      // Get recent price changes (last 10 minutes)
      const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

      const recentPrices = await Price.find({
        timestamp: { $gte: tenMinutesAgo }
      }).sort({ timestamp: -1 });

      if (recentPrices.length === 0) {
        logger.info('No recent price changes to process');
        return;
      }

      // Group prices by productId and site to get latest price for each
      const latestPrices = new Map();

      for (const price of recentPrices) {
        const key = `${price.productId}-${price.site}`;
        if (!latestPrices.has(key)) {
          latestPrices.set(key, price);
        }
      }

      let totalAlertsProcessed = 0;
      let totalNotificationsSent = 0;

      // Process each unique product
      for (const price of latestPrices.values()) {
        try {
          const result = await NotificationService.processPriceAlerts({
            productId: price.productId,
            site: price.site,
            currentPrice: price.currentPrice,
            previousPrice: price.previousPrice,
            changePercent: price.changePercent,
            productName: price.productName,
            url: price.url
          });

          totalAlertsProcessed += result.processed;
          totalNotificationsSent += result.notifications;

        } catch (error) {
          logger.error(`Failed to process alerts for ${price.productId}:`, error);
        }
      }

      logger.info(`Alert processing completed: ${totalAlertsProcessed} alerts processed, ${totalNotificationsSent} notifications sent`);

    } catch (error) {
      logger.error('Alert processing cycle failed:', error);
    } finally {
      this.isProcessing = false;
    }
  }

  async processAlertsForProduct(productId, site) {
    try {
      // Get the latest price for this product
      const latestPrice = await Price.findOne({ productId, site })
        .sort({ timestamp: -1 });

      if (!latestPrice) {
        logger.warn(`No price data found for product ${productId} on ${site}`);
        return { processed: 0, notifications: 0 };
      }

      // Get previous price for comparison
      const previousPrice = await Price.findOne({
        productId,
        site,
        timestamp: { $lt: latestPrice.timestamp }
      }).sort({ timestamp: -1 });

      const result = await NotificationService.processPriceAlerts({
        productId: latestPrice.productId,
        site: latestPrice.site,
        currentPrice: latestPrice.currentPrice,
        previousPrice: previousPrice ? previousPrice.currentPrice : null,
        changePercent: previousPrice ?
          ((latestPrice.currentPrice - previousPrice.currentPrice) / previousPrice.currentPrice) * 100 : 0,
        productName: latestPrice.productName,
        url: latestPrice.url
      });

      logger.info(`Processed alerts for ${productId}: ${result.processed} alerts, ${result.notifications} notifications`);

      return result;
    } catch (error) {
      logger.error(`Failed to process alerts for product ${productId}:`, error);
      throw error;
    }
  }

  async triggerImmediateAlertCheck(productIds = null) {
    try {
      logger.info('Triggering immediate alert check');

      let query = {};
      if (productIds) {
        query.productId = { $in: productIds };
      }

      // Get recent prices (last hour)
      const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
      const recentPrices = await Price.find({
        ...query,
        timestamp: { $gte: oneHourAgo }
      }).sort({ timestamp: -1 });

      if (recentPrices.length === 0) {
        return { processed: 0, notifications: 0 };
      }

      // Group by product and site
      const productMap = new Map();

      for (const price of recentPrices) {
        const key = `${price.productId}-${price.site}`;
        if (!productMap.has(key)) {
          productMap.set(key, price);
        }
      }

      let totalProcessed = 0;
      let totalNotifications = 0;

      for (const price of productMap.values()) {
        const result = await this.processAlertsForProduct(price.productId, price.site);
        totalProcessed += result.processed;
        totalNotifications += result.notifications;
      }

      logger.info(`Immediate alert check completed: ${totalProcessed} alerts processed, ${totalNotifications} notifications sent`);

      return { processed: totalProcessed, notifications: totalNotifications };
    } catch (error) {
      logger.error('Immediate alert check failed:', error);
      throw error;
    }
  }

  async getAlertProcessingStatus() {
    const now = new Date();
    const nextRun = new Date(now);
    nextRun.setMinutes(now.getMinutes() + (5 - (now.getMinutes() % 5)), 0, 0);

    return {
      isProcessing: this.isProcessing,
      schedule: 'Every 5 minutes',
      nextRun: nextRun.toISOString(),
      lastRun: null, // Would need to track this
      activeAlerts: await Alert.countDocuments({ isActive: true })
    };
  }

  async cleanupOldAlerts() {
    try {
      // Deactivate alerts that haven't been triggered in 90 days
      const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);

      const result = await Alert.updateMany(
        {
          isActive: true,
          lastTriggered: { $lt: ninetyDaysAgo }
        },
        {
          isActive: false
        }
      );

      if (result.modifiedCount > 0) {
        logger.info(`Deactivated ${result.modifiedCount} old alerts`);
      }

      return result.modifiedCount;
    } catch (error) {
      logger.error('Failed to cleanup old alerts:', error);
      throw error;
    }
  }
}

module.exports = new AlertProcessor();