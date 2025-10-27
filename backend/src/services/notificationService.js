const nodemailer = require('nodemailer');
const webpush = require('web-push');
const handlebars = require('handlebars');
const fs = require('fs').promises;
const path = require('path');
const { logger } = require('../utils/logger');
const Alert = require('../models/Alert');
const User = require('../models/User');
const NotificationHistory = require('../models/NotificationHistory');
const RateLimiter = require('./rateLimiter');
const GDPRCompliance = require('./gdprCompliance');

class NotificationService {
  constructor() {
    this.emailTransporter = null;
    this.rateLimiter = new RateLimiter();
    this.templates = new Map();
    this.initializeEmailService();
    this.initializeWebPush();
    this.loadTemplates();
  }

  async initializeEmailService() {
    try {
      this.emailTransporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST || 'smtp.gmail.com',
        port: process.env.SMTP_PORT || 587,
        secure: false,
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        },
        // Rate limiting for email sending
        pool: true,
        maxConnections: 5,
        maxMessages: 100
      });

      // Verify connection
      await this.emailTransporter.verify();
      logger.info('Email service initialized successfully');
    } catch (error) {
      logger.systemEvent('email_service_init_failed', {
        error: error.message,
        stack: error.stack
      });
      // Continue without email service for development
    }
  }

  initializeWebPush() {
    try {
      webpush.setVapidDetails(
        `mailto:${process.env.VAPID_EMAIL || 'noreply@pricetracker.com'}`,
        process.env.VAPID_PUBLIC_KEY,
        process.env.VAPID_PRIVATE_KEY
      );
      logger.info('Web Push service initialized successfully');
    } catch (error) {
      logger.systemEvent('web_push_init_failed', {
        error: error.message,
        stack: error.stack
      });
    }
  }

  async loadTemplates() {
    try {
      const templatesDir = path.join(__dirname, '../templates');
      const templateFiles = ['price-alert.hbs', 'welcome.hbs'];

      for (const templateFile of templateFiles) {
        const templatePath = path.join(templatesDir, templateFile);
        try {
          const templateContent = await fs.readFile(templatePath, 'utf8');
          this.templates.set(templateFile.replace('.hbs', ''), handlebars.compile(templateContent));
        } catch (error) {
          logger.warn(`Failed to load template ${templateFile}:`, error.message);
        }
      }
    } catch (error) {
      logger.systemEvent('email_template_load_failed', {
        error: error.message,
        stack: error.stack
      });
    }
  }

  async processPriceAlerts(priceData) {
    try {
      const { productId, site, currentPrice, previousPrice, changePercent, productName, url } = priceData;

      // Find active alerts for this product
      const alerts = await Alert.find({
        productId,
        site,
        isActive: true
      }).populate('userId', 'email name preferences');

      if (alerts.length === 0) {
        return { processed: 0, notifications: 0 };
      }

      let notificationsSent = 0;

      for (const alert of alerts) {
        try {
          const shouldTrigger = this.evaluateAlertCondition(alert, currentPrice, previousPrice, changePercent);

          if (shouldTrigger) {
            // Check user preferences and GDPR consent
            const userPrefs = alert.userId.preferences;
            if (!userPrefs.notifications[alert.notificationMethod]) {
              logger.info(`Notification blocked for user ${alert.userId._id}: notification preferences`);
              continue;
            }

            // Check GDPR consent for data processing
            const consentCheck = await GDPRCompliance.checkConsent(alert.userId._id, 'data_processing');
            if (!consentCheck.hasConsent) {
              logger.info(`Notification blocked for user ${alert.userId._id}: GDPR consent not granted`);
              continue;
            }

            // Check rate limiting
            const canSend = this.rateLimiter.checkNotificationLimit(alert.userId._id);
            if (!canSend) {
              logger.warn(`Rate limit exceeded for user ${alert.userId._id}, skipping notification`);
              continue;
            }

            // Send notification based on method
            const notificationResult = await this.sendNotification(alert, {
              currentPrice,
              previousPrice,
              changePercent,
              productName,
              url,
              site
            });

            if (notificationResult.success) {
              notificationsSent++;

              // Record notification in rate limiter
              this.rateLimiter.recordNotification(alert.userId._id);

              // Update alert last triggered
              alert.lastTriggered = new Date();
              await alert.save();

              // Log notification history
              await NotificationHistory.create({
                userId: alert.userId._id,
                alertId: alert._id,
                productId,
                site,
                notificationType: alert.notificationMethod,
                status: 'sent',
                priceData: {
                  currentPrice,
                  previousPrice,
                  changePercent,
                  targetPrice: alert.targetPrice,
                  condition: alert.condition
                },
                productInfo: {
                  productName,
                  url
                },
                sentAt: new Date()
              });
            }
          }
        } catch (error) {
          logger.systemEvent('alert_processing_failed', {
            alertId: alert._id,
            error: error.message,
            stack: error.stack
          });

          // Log failed notification
          await NotificationHistory.create({
            userId: alert.userId._id,
            alertId: alert._id,
            productId,
            site,
            notificationType: alert.notificationMethod,
            status: 'failed',
            errorMessage: error.message,
            priceData: {
              currentPrice,
              previousPrice,
              changePercent,
              targetPrice: alert.targetPrice,
              condition: alert.condition
            },
            productInfo: {
              productName,
              url
            }
          });
        }
      }

      return { processed: alerts.length, notifications: notificationsSent };
    } catch (error) {
      logger.systemEvent('price_alerts_processing_failed', {
        error: error.message,
        stack: error.stack
      });
      throw error;
    }
  }

  evaluateAlertCondition(alert, currentPrice, previousPrice, changePercent) {
    const { condition, targetPrice } = alert;

    switch (condition) {
      case 'below':
        return currentPrice <= targetPrice;
      case 'above':
        return currentPrice >= targetPrice;
      case 'change':
        // For change alerts, check if price changed significantly
        return Math.abs(changePercent) >= 5; // 5% change threshold
      default:
        return false;
    }
  }

  async sendNotification(alert, priceData) {
    const { notificationMethod } = alert;

    try {
      switch (notificationMethod) {
        case 'email':
          return await this.sendEmailNotification(alert, priceData);
        case 'push':
          return await this.sendPushNotification(alert, priceData);
        case 'sms':
          // SMS implementation would go here
          logger.info(`SMS notification not implemented yet for alert ${alert._id}`);
          return { success: false, error: 'SMS not implemented' };
        default:
          return { success: false, error: 'Unknown notification method' };
      }
    } catch (error) {
      logger.systemEvent('notification_send_failed', {
        notificationMethod,
        error: error.message,
        stack: error.stack
      });
      return { success: false, error: error.message };
    }
  }

  async sendEmailNotification(alert, priceData) {
    if (!this.emailTransporter) {
      return { success: false, error: 'Email service not configured' };
    }

    const user = alert.userId;

    // Check GDPR consent for marketing emails if this is promotional
    const marketingConsent = await GDPRCompliance.checkConsent(user._id, 'marketing_emails');
    if (!marketingConsent.hasConsent) {
      return { success: false, error: 'User has not consented to marketing emails' };
    }

    const template = this.templates.get('price-alert');

    if (!template) {
      return { success: false, error: 'Email template not found' };
    }

    const html = template({
      userName: user.name || 'Valued Customer',
      productName: priceData.productName,
      currentPrice: priceData.currentPrice.toFixed(2),
      previousPrice: priceData.previousPrice ? priceData.previousPrice.toFixed(2) : 'N/A',
      changePercent: priceData.changePercent.toFixed(2),
      targetPrice: alert.targetPrice.toFixed(2),
      condition: alert.condition,
      productUrl: priceData.url,
      site: priceData.site,
      alertId: alert._id
    });

    try {
      await this.emailTransporter.sendMail({
        from: process.env.SMTP_FROM || 'Price Tracker <noreply@pricetracker.com>',
        to: user.email,
        subject: `Price Alert: ${priceData.productName} - $${priceData.currentPrice.toFixed(2)}`,
        html
      });

      return { success: true };
    } catch (error) {
      logger.systemEvent('email_send_failed', {
        error: error.message,
        stack: error.stack
      });
      return { success: false, error: error.message };
    }
  }

  async sendPushNotification(alert, priceData) {
    // This would require storing push subscriptions in the database
    // For now, return not implemented
    logger.info(`Push notification not implemented yet for alert ${alert._id}`);
    return { success: false, error: 'Push notifications not implemented' };
  }

  async sendBulkNotifications(notifications) {
    const results = [];

    for (const notification of notifications) {
      try {
        const result = await this.sendNotification(notification.alert, notification.priceData);
        results.push({
          alertId: notification.alert._id,
          success: result.success,
          error: result.error
        });
      } catch (error) {
        results.push({
          alertId: notification.alert._id,
          success: false,
          error: error.message
        });
      }
    }

    return results;
  }

  async getNotificationHistory(userId, limit = 50) {
    return await NotificationHistory.find({ userId })
      .sort({ createdAt: -1 })
      .limit(limit)
      .populate('alertId', 'productId site targetPrice condition');
  }

  async getNotificationStats(userId, days = 30) {
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const stats = await NotificationHistory.aggregate([
      {
        $match: {
          userId: userId,
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    return stats.reduce((acc, stat) => {
      acc[stat._id] = stat.count;
      return acc;
    }, { sent: 0, failed: 0, pending: 0 });
  }
}

module.exports = new NotificationService();