const NotificationService = require('../../src/services/notificationService');
const Alert = require('../../src/models/Alert');
const User = require('../../src/models/User');
const NotificationHistory = require('../../src/models/NotificationHistory');
const RateLimiter = require('../../src/services/rateLimiter');

// Mock all dependencies
jest.mock('../../src/models/Alert');
jest.mock('../../src/models/User');
jest.mock('../../src/models/NotificationHistory');
jest.mock('../../src/services/rateLimiter');
jest.mock('nodemailer');
jest.mock('web-push');
jest.mock('fs', () => ({
  promises: {
    readFile: jest.fn()
  }
}));
jest.mock('handlebars', () => ({
  compile: jest.fn()
}));

describe('NotificationService', () => {
  let mockRateLimiter;
  let mockEmailTransporter;
  let mockTemplate;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock rate limiter
    mockRateLimiter = {
      checkNotificationLimit: jest.fn().mockReturnValue(true),
      recordNotification: jest.fn()
    };
    RateLimiter.mockImplementation(() => mockRateLimiter);

    // Setup mock email transporter
    mockEmailTransporter = {
      verify: jest.fn().mockResolvedValue(),
      sendMail: jest.fn().mockResolvedValue()
    };
    require('nodemailer').createTransport.mockReturnValue(mockEmailTransporter);

    // Setup mock template
    mockTemplate = jest.fn().mockReturnValue('<html>Email content</html>');
    require('handlebars').compile.mockReturnValue(mockTemplate);

    // Setup file system mock
    require('fs').promises.readFile.mockResolvedValue('template content');

    // Reset the singleton instance
    delete require.cache[require.resolve('../../src/services/notificationService')];
  });

  describe('processPriceAlerts', () => {
    it('should process alerts and send notifications successfully', async () => {
      const mockAlert = {
        _id: 'alert123',
        productId: 'product123',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below',
        notificationMethod: 'email',
        lastTriggered: null,
        save: jest.fn().mockResolvedValue(),
        userId: {
          _id: 'user123',
          email: 'test@example.com',
          name: 'Test User',
          preferences: {
            notifications: { email: true },
            gdprConsent: { dataProcessing: true }
          }
        }
      };

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        previousPrice: 110,
        changePercent: -18.18,
        productName: 'Test Product',
        url: 'https://amazon.com/test'
      };

      Alert.find.mockResolvedValue([mockAlert]);
      NotificationHistory.create.mockResolvedValue();

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(1);
      expect(result.notifications).toBe(1);
      expect(mockEmailTransporter.sendMail).toHaveBeenCalled();
      expect(NotificationHistory.create).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user123',
          alertId: 'alert123',
          status: 'sent'
        })
      );
    });

    it('should not send notifications when conditions are not met', async () => {
      const mockAlert = {
        _id: 'alert123',
        productId: 'product123',
        site: 'amazon',
        targetPrice: 80,
        condition: 'below',
        notificationMethod: 'email',
        userId: {
          _id: 'user123',
          preferences: {
            notifications: { email: true },
            gdprConsent: { dataProcessing: true }
          }
        }
      };

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90, // Above target price
        previousPrice: 110,
        changePercent: -18.18
      };

      Alert.find.mockResolvedValue([mockAlert]);

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(1);
      expect(result.notifications).toBe(0);
      expect(mockEmailTransporter.sendMail).not.toHaveBeenCalled();
    });

    it('should respect user notification preferences', async () => {
      const mockAlert = {
        _id: 'alert123',
        productId: 'product123',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below',
        notificationMethod: 'email',
        userId: {
          _id: 'user123',
          preferences: {
            notifications: { email: false }, // Disabled
            gdprConsent: { dataProcessing: true }
          }
        }
      };

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        previousPrice: 110,
        changePercent: -18.18
      };

      Alert.find.mockResolvedValue([mockAlert]);

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.notifications).toBe(0);
      expect(mockEmailTransporter.sendMail).not.toHaveBeenCalled();
    });

    it('should respect GDPR consent', async () => {
      const mockAlert = {
        _id: 'alert123',
        productId: 'product123',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below',
        notificationMethod: 'email',
        userId: {
          _id: 'user123',
          preferences: {
            notifications: { email: true },
            gdprConsent: { dataProcessing: false } // No consent
          }
        }
      };

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        previousPrice: 110,
        changePercent: -18.18
      };

      Alert.find.mockResolvedValue([mockAlert]);

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.notifications).toBe(0);
      expect(mockEmailTransporter.sendMail).not.toHaveBeenCalled();
    });

    it('should handle rate limiting', async () => {
      mockRateLimiter.checkNotificationLimit.mockReturnValue(false);

      const mockAlert = {
        _id: 'alert123',
        productId: 'product123',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below',
        notificationMethod: 'email',
        userId: {
          _id: 'user123',
          preferences: {
            notifications: { email: true },
            gdprConsent: { dataProcessing: true }
          }
        }
      };

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        previousPrice: 110,
        changePercent: -18.18
      };

      Alert.find.mockResolvedValue([mockAlert]);

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.notifications).toBe(0);
      expect(mockRateLimiter.checkNotificationLimit).toHaveBeenCalledWith('user123');
    });

    it('should handle multiple alerts', async () => {
      const alerts = [
        {
          _id: 'alert1',
          productId: 'product123',
          site: 'amazon',
          targetPrice: 100,
          condition: 'below',
          notificationMethod: 'email',
          save: jest.fn().mockResolvedValue(),
          userId: {
            _id: 'user1',
            email: 'user1@example.com',
            name: 'User 1',
            preferences: {
              notifications: { email: true },
              gdprConsent: { dataProcessing: true }
            }
          }
        },
        {
          _id: 'alert2',
          productId: 'product123',
          site: 'amazon',
          targetPrice: 120,
          condition: 'above',
          notificationMethod: 'email',
          save: jest.fn().mockResolvedValue(),
          userId: {
            _id: 'user2',
            email: 'user2@example.com',
            name: 'User 2',
            preferences: {
              notifications: { email: true },
              gdprConsent: { dataProcessing: true }
            }
          }
        }
      ];

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        previousPrice: 110,
        changePercent: -18.18,
        productName: 'Test Product',
        url: 'https://amazon.com/test'
      };

      Alert.find.mockResolvedValue(alerts);
      NotificationHistory.create.mockResolvedValue();

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(2);
      expect(result.notifications).toBe(1); // Only first alert should trigger
      expect(mockEmailTransporter.sendMail).toHaveBeenCalledTimes(1);
    });
  });

  describe('evaluateAlertCondition', () => {
    it('should evaluate "below" condition correctly', async () => {
      const alert = { condition: 'below', targetPrice: 100 };
      const result = NotificationService.evaluateAlertCondition(alert, 90, 110, -18.18);
      expect(result).toBe(true);
    });

    it('should evaluate "above" condition correctly', async () => {
      const alert = { condition: 'above', targetPrice: 100 };
      const result = NotificationService.evaluateAlertCondition(alert, 120, 110, 9.09);
      expect(result).toBe(true);
    });

    it('should evaluate "change" condition correctly', async () => {
      const alert = { condition: 'change' };
      const result = NotificationService.evaluateAlertCondition(alert, 120, 100, 20);
      expect(result).toBe(true);
    });

    it('should return false for unknown conditions', async () => {
      const alert = { condition: 'unknown' };
      const result = NotificationService.evaluateAlertCondition(alert, 100, 100, 0);
      expect(result).toBe(false);
    });
  });

  describe('sendEmailNotification', () => {
    it('should send email notification successfully', async () => {
      const alert = {
        _id: 'alert123',
        targetPrice: 100,
        condition: 'below',
        userId: {
          name: 'Test User',
          email: 'test@example.com'
        }
      };

      const priceData = {
        currentPrice: 90,
        previousPrice: 110,
        changePercent: -18.18,
        productName: 'Test Product',
        url: 'https://amazon.com/test',
        site: 'amazon'
      };

      const result = await NotificationService.sendEmailNotification(alert, priceData);

      expect(result.success).toBe(true);
      expect(mockEmailTransporter.sendMail).toHaveBeenCalledWith({
        from: expect.any(String),
        to: 'test@example.com',
        subject: expect.stringContaining('Price Alert'),
        html: '<html>Email content</html>'
      });
      expect(mockTemplate).toHaveBeenCalledWith({
        userName: 'Test User',
        productName: 'Test Product',
        currentPrice: '90.00',
        previousPrice: '110.00',
        changePercent: '-18.18',
        targetPrice: '100.00',
        condition: 'below',
        productUrl: 'https://amazon.com/test',
        site: 'amazon',
        alertId: 'alert123'
      });
    });

    it('should handle email service not configured', async () => {
      // Create a new instance without email transporter
      const serviceWithoutEmail = new (require('../../src/services/notificationService').constructor)();
      serviceWithoutEmail.emailTransporter = null;

      const alert = { userId: { email: 'test@example.com' } };
      const priceData = {};

      const result = await serviceWithoutEmail.sendEmailNotification(alert, priceData);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Email service not configured');
    });

    it('should handle missing email template', async () => {
      const serviceWithoutTemplate = new (require('../../src/services/notificationService').constructor)();
      serviceWithoutTemplate.templates.set('price-alert', null);

      const alert = { userId: { email: 'test@example.com' } };
      const priceData = {};

      const result = await serviceWithoutTemplate.sendEmailNotification(alert, priceData);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Email template not found');
    });
  });

  describe('sendPushNotification', () => {
    it('should return not implemented for push notifications', async () => {
      const alert = { _id: 'alert123' };
      const priceData = {};

      const result = await NotificationService.sendPushNotification(alert, priceData);

      expect(result.success).toBe(false);
      expect(result.error).toBe('Push notifications not implemented');
    });
  });

  describe('getNotificationHistory', () => {
    it('should retrieve notification history', async () => {
      const mockHistory = [
        { _id: '1', status: 'sent', createdAt: new Date() },
        { _id: '2', status: 'failed', createdAt: new Date() }
      ];

      NotificationHistory.find.mockReturnValue({
        sort: jest.fn().mockReturnThis(),
        limit: jest.fn().mockResolvedValue(mockHistory),
        populate: jest.fn().mockReturnThis()
      });

      const result = await NotificationService.getNotificationHistory('user123', 50);

      expect(result).toEqual(mockHistory);
      expect(NotificationHistory.find).toHaveBeenCalledWith({ userId: 'user123' });
    });
  });

  describe('getNotificationStats', () => {
    it('should calculate notification statistics', async () => {
      const mockStats = [
        { _id: 'sent', count: 10 },
        { _id: 'failed', count: 2 }
      ];

      NotificationHistory.aggregate.mockResolvedValue(mockStats);

      const result = await NotificationService.getNotificationStats('user123', 30);

      expect(result.sent).toBe(10);
      expect(result.failed).toBe(2);
      expect(result.pending).toBe(0);
    });
  });

  describe('error handling', () => {
    it('should handle database errors during alert processing', async () => {
      Alert.find.mockRejectedValue(new Error('Database error'));

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90
      };

      await expect(NotificationService.processPriceAlerts(priceData))
        .rejects.toThrow('Database error');
    });

    it('should log failed notifications', async () => {
      const mockAlert = {
        _id: 'alert123',
        productId: 'product123',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below',
        notificationMethod: 'email',
        userId: {
          _id: 'user123',
          preferences: {
            notifications: { email: true },
            gdprConsent: { dataProcessing: true }
          }
        }
      };

      mockEmailTransporter.sendMail.mockRejectedValue(new Error('Email send failed'));

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        previousPrice: 110,
        changePercent: -18.18,
        productName: 'Test Product',
        url: 'https://amazon.com/test'
      };

      Alert.find.mockResolvedValue([mockAlert]);

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.notifications).toBe(0);
      expect(NotificationHistory.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'failed',
          errorMessage: 'Email send failed'
        })
      );
    });
  });
});