const logger = require('../utils/logger');
const Price = require('../models/Price');
const Alert = require('../models/Alert');
const NotificationHistory = require('../models/NotificationHistory');
const ScrapingLog = require('../models/ScrapingLog');
const User = require('../models/User');
const ConsentRecord = require('../models/ConsentRecord');

class DataRetentionService {
  // Automatic data cleanup based on retention policies
  static async performDataRetentionCleanup() {
    try {
      logger.info('Starting automated data retention cleanup');

      const results = {
        pricesDeleted: 0,
        scrapingLogsDeleted: 0,
        notificationHistoryDeleted: 0,
        consentRecordsDeleted: 0,
        alertsDeactivated: 0
      };

      // 1. Delete price data older than 6 months
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      const priceDeletion = await Price.deleteMany({
        timestamp: { $lt: sixMonthsAgo }
      });
      results.pricesDeleted = priceDeletion.deletedCount;
      logger.info(`Deleted ${priceDeletion.deletedCount} price records older than 6 months`);

      // 2. Delete scraping logs older than 6 months
      const scrapingLogDeletion = await ScrapingLog.deleteMany({
        timestamp: { $lt: sixMonthsAgo }
      });
      results.scrapingLogsDeleted = scrapingLogDeletion.deletedCount;
      logger.info(`Deleted ${scrapingLogDeletion.deletedCount} scraping log records older than 6 months`);

      // 3. Deactivate alerts that haven't been triggered in 6 months
      const sixMonthsAgoDate = new Date();
      sixMonthsAgoDate.setMonth(sixMonthsAgoDate.getMonth() - 6);

      const alertDeactivation = await Alert.updateMany(
        {
          lastTriggered: { $lt: sixMonthsAgoDate },
          isActive: true
        },
        {
          isActive: false,
          updatedAt: new Date()
        }
      );
      results.alertsDeactivated = alertDeactivation.modifiedCount;
      logger.info(`Deactivated ${alertDeactivation.modifiedCount} alerts not triggered in 6 months`);

      // 4. Clean up old notification history (already handled by TTL index, but log it)
      const notificationCount = await NotificationHistory.countDocuments();
      results.notificationHistoryDeleted = 0; // TTL index handles this automatically
      logger.info(`Notification history count: ${notificationCount} (TTL index manages cleanup)`);

      // 5. Clean up withdrawn consent records (TTL index handles this)
      const consentCount = await ConsentRecord.countDocuments();
      results.consentRecordsDeleted = 0; // TTL index handles this automatically
      logger.info(`Consent records count: ${consentCount} (TTL index manages cleanup)`);

      logger.info('Data retention cleanup completed successfully', results);
      return results;
    } catch (error) {
      logger.error('Data retention cleanup failed:', error);
      throw error;
    }
  }

  // Manual data cleanup for specific user (GDPR erasure)
  static async cleanupUserData(userId) {
    try {
      logger.info(`Starting manual data cleanup for user ${userId}`);

      const results = {
        pricesDeleted: 0,
        alertsDeleted: 0,
        notificationsDeleted: 0,
        scrapingLogsDeleted: 0,
        consentRecordsDeleted: 0
      };

      // Get user's product IDs from alerts
      const userAlerts = await Alert.find({ userId }).select('productId site');
      const userProductIds = [...new Set(userAlerts.map(alert => alert.productId))];

      // Delete price data for user's products (older than retention period)
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      if (userProductIds.length > 0) {
        const priceDeletion = await Price.deleteMany({
          productId: { $in: userProductIds },
          timestamp: { $lt: sixMonthsAgo }
        });
        results.pricesDeleted = priceDeletion.deletedCount;
      }

      // Delete scraping logs for user's products
      if (userProductIds.length > 0) {
        const scrapingLogDeletion = await ScrapingLog.deleteMany({
          productId: { $in: userProductIds },
          timestamp: { $lt: sixMonthsAgo }
        });
        results.scrapingLogsDeleted = scrapingLogDeletion.deletedCount;
      }

      // Delete notification history
      const notificationDeletion = await NotificationHistory.deleteMany({ userId });
      results.notificationsDeleted = notificationDeletion.deletedCount;

      // Delete consent records
      const consentDeletion = await ConsentRecord.deleteMany({ userId });
      results.consentRecordsDeleted = consentDeletion.deletedCount;

      // Delete alerts
      const alertDeletion = await Alert.deleteMany({ userId });
      results.alertsDeleted = alertDeletion.deletedCount;

      logger.info(`Manual data cleanup completed for user ${userId}`, results);
      return results;
    } catch (error) {
      logger.error(`Manual data cleanup failed for user ${userId}:`, error);
      throw error;
    }
  }

  // Get data retention statistics
  static async getRetentionStatistics() {
    try {
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      const stats = {
        totalPrices: await Price.countDocuments(),
        pricesOlderThan6Months: await Price.countDocuments({ timestamp: { $lt: sixMonthsAgo } }),
        totalScrapingLogs: await ScrapingLog.countDocuments(),
        scrapingLogsOlderThan6Months: await ScrapingLog.countDocuments({ timestamp: { $lt: sixMonthsAgo } }),
        totalNotificationHistory: await NotificationHistory.countDocuments(),
        totalConsentRecords: await ConsentRecord.countDocuments(),
        activeAlerts: await Alert.countDocuments({ isActive: true }),
        inactiveAlerts: await Alert.countDocuments({ isActive: false }),
        retentionPolicy: {
          priceData: '6 months',
          scrapingLogs: '6 months',
          notificationHistory: '90 days (TTL)',
          consentRecords: '7 years after withdrawal (TTL)',
          alerts: 'Deactivated after 6 months of inactivity'
        }
      };

      return stats;
    } catch (error) {
      logger.error('Failed to get retention statistics:', error);
      throw error;
    }
  }

  // Check if data exceeds retention limits
  static async checkRetentionCompliance() {
    try {
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      const issues = [];

      // Check for price data older than 6 months
      const oldPrices = await Price.countDocuments({ timestamp: { $lt: sixMonthsAgo } });
      if (oldPrices > 0) {
        issues.push({
          type: 'retention_violation',
          dataType: 'price_data',
          count: oldPrices,
          policy: '6 months',
          recommendation: 'Run data retention cleanup'
        });
      }

      // Check for scraping logs older than 6 months
      const oldLogs = await ScrapingLog.countDocuments({ timestamp: { $lt: sixMonthsAgo } });
      if (oldLogs > 0) {
        issues.push({
          type: 'retention_violation',
          dataType: 'scraping_logs',
          count: oldLogs,
          policy: '6 months',
          recommendation: 'Run data retention cleanup'
        });
      }

      // Check for inactive alerts older than 6 months
      const sixMonthsAgoDate = new Date();
      sixMonthsAgoDate.setMonth(sixMonthsAgoDate.getMonth() - 6);

      const oldInactiveAlerts = await Alert.countDocuments({
        isActive: false,
        lastTriggered: { $lt: sixMonthsAgoDate }
      });

      if (oldInactiveAlerts > 0) {
        issues.push({
          type: 'cleanup_needed',
          dataType: 'inactive_alerts',
          count: oldInactiveAlerts,
          policy: 'Consider permanent deletion after 6 months inactivity',
          recommendation: 'Review and clean up old inactive alerts'
        });
      }

      return {
        compliant: issues.length === 0,
        issues,
        lastChecked: new Date()
      };
    } catch (error) {
      logger.error('Retention compliance check failed:', error);
      throw error;
    }
  }
}

module.exports = DataRetentionService;