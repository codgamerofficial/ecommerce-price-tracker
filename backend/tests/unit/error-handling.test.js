const scrapingService = require('../../src/services/scrapingService');
const NotificationService = require('../../src/services/notificationService');
const User = require('../../src/models/User');
const Price = require('../../src/models/Price');
const Alert = require('../../src/models/Alert');

// Mock all dependencies
jest.mock('../../src/services/scraperFactory');
jest.mock('../../src/services/dataProcessor');
jest.mock('../../src/services/rateLimiter');
jest.mock('../../src/services/gdprCompliance');
jest.mock('../../src/services/accuracyValidator');
jest.mock('../../src/services/alertProcessor');
jest.mock('../../src/models/ScrapingLog');
jest.mock('../../src/models/Price');
jest.mock('../../src/models/User');
jest.mock('../../src/models/Alert');
jest.mock('axios');

describe('Error Handling and Edge Cases', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('ScrapingService Error Handling', () => {
    it('should handle null/undefined sites parameter', async () => {
      const result = await scrapingService.scrapePrices(null);
      expect(result).toBeDefined();
      expect(result.success).toBe(true);
      expect(result.sitesScraped).toBe(0);
    });

    it('should handle empty sites array', async () => {
      const result = await scrapingService.scrapePrices([]);
      expect(result.success).toBe(true);
      expect(result.sitesScraped).toBe(0);
      expect(result.productsProcessed).toBe(0);
    });

    it('should handle sites with special characters', async () => {
      const ScraperFactory = require('../../src/services/scraperFactory');
      ScraperFactory.createScraper.mockImplementation(() => {
        throw new Error('Invalid site name');
      });

      const result = await scrapingService.scrapePrices(['site-with-dashes', 'site_with_underscores']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(2);
      expect(result.errors[0].error).toBe('Invalid site name');
    });

    it('should handle extremely long site names', async () => {
      const longSiteName = 'a'.repeat(1000);
      const ScraperFactory = require('../../src/services/scraperFactory');
      ScraperFactory.createScraper.mockImplementation(() => {
        throw new Error('Site name too long');
      });

      const result = await scrapingService.scrapePrices([longSiteName]);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
    });

    it('should handle concurrent scraping with mixed success/failure', async () => {
      const ScraperFactory = require('../../src/services/scraperFactory');
      const mockScraper = {
        scrapeProduct: jest.fn()
          .mockResolvedValueOnce({
            success: true,
            data: { price: 100, name: 'Success Product' },
            responseTime: 500
          })
          .mockRejectedValueOnce(new Error('Network failure'))
      };

      ScraperFactory.createScraper.mockReturnValue(mockScraper);
      ScraperFactory.getSupportedSites.mockReturnValue(['amazon', 'walmart']);

      const result = await scrapingService.scrapePrices(['amazon', 'walmart']);

      expect(result.success).toBe(true);
      expect(result.sitesScraped).toBe(1); // Only one successful
      expect(result.errors.length).toBe(1);
    });

    it('should handle database connection failures during scraping', async () => {
      const Price = require('../../src/models/Price');
      Price.create.mockRejectedValue(new Error('Database connection lost'));

      const ScraperFactory = require('../../src/services/scraperFactory');
      const mockScraper = {
        scrapeProduct: jest.fn().mockResolvedValue({
          success: true,
          data: { price: 100, name: 'DB Test Product' },
          responseTime: 500
        })
      };

      ScraperFactory.createScraper.mockReturnValue(mockScraper);

      await expect(scrapingService.scrapePrices(['amazon']))
        .rejects.toThrow('Database connection lost');
    });

    it('should handle memory exhaustion scenarios', async () => {
      const ScraperFactory = require('../../src/services/scraperFactory');
      const mockScraper = {
        scrapeProduct: jest.fn().mockRejectedValue(new Error('JavaScript heap out of memory'))
      };

      ScraperFactory.createScraper.mockReturnValue(mockScraper);

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('heap out of memory');
    });

    it('should handle circular reference errors', async () => {
      const ScraperFactory = require('../../src/services/scraperFactory');
      const circularObj = {};
      circularObj.self = circularObj;

      const mockScraper = {
        scrapeProduct: jest.fn().mockRejectedValue(circularObj)
      };

      ScraperFactory.createScraper.mockReturnValue(mockScraper);

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
    });
  });

  describe('NotificationService Error Handling', () => {
    let mockAlert, mockUser;

    beforeEach(() => {
      mockUser = {
        _id: 'user123',
        email: 'test@example.com',
        name: 'Test User',
        preferences: {
          notifications: { email: true },
          gdprConsent: { dataProcessing: true }
        }
      };

      mockAlert = {
        _id: 'alert123',
        userId: mockUser,
        productId: 'product123',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below',
        notificationMethod: 'email',
        save: jest.fn().mockResolvedValue()
      };
    });

    it('should handle invalid alert conditions gracefully', async () => {
      const invalidAlert = { ...mockAlert, condition: 'invalid_condition' };
      Alert.find.mockResolvedValue([invalidAlert]);

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90
      };

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(1);
      expect(result.notifications).toBe(0); // No notifications sent due to invalid condition
    });

    it('should handle email service failures', async () => {
      Alert.find.mockResolvedValue([mockAlert]);

      // Mock email transporter to fail
      const nodemailer = require('nodemailer');
      const mockTransporter = {
        sendMail: jest.fn().mockRejectedValue(new Error('SMTP server error'))
      };
      nodemailer.createTransport.mockReturnValue(mockTransporter);

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        productName: 'Test Product',
        url: 'https://amazon.com/test'
      };

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(1);
      expect(result.notifications).toBe(0); // Notification failed
    });

    it('should handle malformed email addresses', async () => {
      const alertWithBadEmail = {
        ...mockAlert,
        userId: { ...mockUser, email: 'not-an-email-address' }
      };
      Alert.find.mockResolvedValue([alertWithBadEmail]);

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        productName: 'Test Product',
        url: 'https://amazon.com/test'
      };

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(1);
      // Should still attempt to send, but fail gracefully
    });

    it('should handle missing user preferences', async () => {
      const alertWithoutPrefs = {
        ...mockAlert,
        userId: { ...mockUser, preferences: null }
      };
      Alert.find.mockResolvedValue([alertWithoutPrefs]);

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90
      };

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(1);
      expect(result.notifications).toBe(0); // No preferences means no notifications
    });

    it('should handle template rendering errors', async () => {
      Alert.find.mockResolvedValue([mockAlert]);

      // Mock handlebars to fail
      const handlebars = require('handlebars');
      handlebars.compile.mockReturnValue(() => {
        throw new Error('Template compilation failed');
      });

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        productName: 'Test Product',
        url: 'https://amazon.com/test'
      };

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(1);
      expect(result.notifications).toBe(0);
    });

    it('should handle database errors during alert processing', async () => {
      Alert.find.mockRejectedValue(new Error('Database connection failed'));

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90
      };

      await expect(NotificationService.processPriceAlerts(priceData))
        .rejects.toThrow('Database connection failed');
    });

    it('should handle extremely long product names', async () => {
      Alert.find.mockResolvedValue([mockAlert]);

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        productName: 'A'.repeat(10000), // Very long name
        url: 'https://amazon.com/test'
      };

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(1);
      // Should handle long names without crashing
    });

    it('should handle special characters in product data', async () => {
      Alert.find.mockResolvedValue([mockAlert]);

      const priceData = {
        productId: 'product123',
        site: 'amazon',
        currentPrice: 90,
        productName: 'Product with spécial chärs & symbols ©™®',
        url: 'https://amazon.com/test'
      };

      const result = await NotificationService.processPriceAlerts(priceData);

      expect(result.processed).toBe(1);
    });
  });

  describe('Database Model Error Handling', () => {
    it('should handle User model validation errors', async () => {
      const invalidUserData = {
        email: 'not-an-email',
        password: '123', // Too short
        name: '' // Empty
      };

      await expect(User.create(invalidUserData)).rejects.toThrow();
    });

    it('should handle Price model with invalid data types', async () => {
      const invalidPriceData = {
        productId: null, // Should be string
        site: 'amazon',
        productName: 'Test',
        currentPrice: 'not-a-number', // Should be number
        timestamp: 'invalid-date' // Should be Date
      };

      await expect(Price.create(invalidPriceData)).rejects.toThrow();
    });

    it('should handle Alert model with invalid references', async () => {
      const invalidAlertData = {
        userId: 'invalid-user-id',
        productId: 'product123',
        site: 'invalid-site',
        targetPrice: -100, // Negative price
        condition: 'invalid-condition'
      };

      await expect(Alert.create(invalidAlertData)).rejects.toThrow();
    });

    it('should handle bulk operations with mixed valid/invalid data', async () => {
      const mixedData = [
        {
          productId: 'valid1',
          site: 'amazon',
          productName: 'Valid Product',
          currentPrice: 100,
          timestamp: new Date()
        },
        {
          productId: null, // Invalid
          site: 'amazon',
          productName: 'Invalid Product',
          currentPrice: 'not-a-number',
          timestamp: new Date()
        }
      ];

      await expect(Price.insertMany(mixedData)).rejects.toThrow();
    });

    it('should handle concurrent database operations', async () => {
      const operations = Array.from({ length: 10 }, (_, i) => ({
        productId: `concurrent-${i}`,
        site: 'amazon',
        productName: `Concurrent Product ${i}`,
        currentPrice: Math.random() * 100,
        timestamp: new Date()
      }));

      // Attempt concurrent inserts
      const promises = operations.map(op => Price.create(op));

      // Some may succeed, some may fail due to constraints
      const results = await Promise.allSettled(promises);

      const fulfilled = results.filter(r => r.status === 'fulfilled').length;
      const rejected = results.filter(r => r.status === 'rejected').length;

      expect(fulfilled + rejected).toBe(10);
    });
  });

  describe('Authentication Edge Cases', () => {
    it('should handle extremely long passwords', async () => {
      const longPassword = 'a'.repeat(10000);
      const userData = {
        email: 'longpass@example.com',
        password: longPassword,
        name: 'Long Pass User'
      };

      const user = new User(userData);
      expect(user.password).toBe(longPassword);
    });

    it('should handle passwords with special characters', async () => {
      const specialPassword = 'P@ssw0rd!#$%^&*()_+{}|:<>?[]\\;\'",./`~';
      const userData = {
        email: 'special@example.com',
        password: specialPassword,
        name: 'Special User'
      };

      const user = new User(userData);
      expect(user.password).toBe(specialPassword);
    });

    it('should handle Unicode characters in user data', async () => {
      const unicodeData = {
        email: 'unicode@example.com',
        password: 'password123',
        name: '用户名称 🚀 émojis'
      };

      const user = new User(unicodeData);
      expect(user.name).toBe(unicodeData.name);
    });

    it('should handle empty strings in required fields', async () => {
      const emptyData = {
        email: '',
        password: '',
        name: ''
      };

      await expect(User.create(emptyData)).rejects.toThrow();
    });

    it('should handle null values in user data', async () => {
      const nullData = {
        email: null,
        password: null,
        name: null
      };

      await expect(User.create(nullData)).rejects.toThrow();
    });
  });

  describe('Validation Edge Cases', () => {
    it('should handle extremely large numbers', async () => {
      const largePrice = Number.MAX_SAFE_INTEGER;
      const priceData = {
        productId: 'large-price',
        site: 'amazon',
        productName: 'Large Price Product',
        currentPrice: largePrice,
        timestamp: new Date()
      };

      const price = new Price(priceData);
      expect(price.currentPrice).toBe(largePrice);
    });

    it('should handle very small decimal prices', async () => {
      const smallPrice = 0.000001;
      const priceData = {
        productId: 'small-price',
        site: 'amazon',
        productName: 'Small Price Product',
        currentPrice: smallPrice,
        timestamp: new Date()
      };

      const price = new Price(priceData);
      expect(price.currentPrice).toBe(smallPrice);
    });

    it('should handle negative prices (edge case)', async () => {
      const negativePrice = -100;
      const priceData = {
        productId: 'negative-price',
        site: 'amazon',
        productName: 'Negative Price Product',
        currentPrice: negativePrice,
        timestamp: new Date()
      };

      // Mongoose might allow this, but business logic should prevent it
      const price = new Price(priceData);
      expect(price.currentPrice).toBe(negativePrice);
    });

    it('should handle future dates', async () => {
      const futureDate = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 1 year from now
      const priceData = {
        productId: 'future-date',
        site: 'amazon',
        productName: 'Future Date Product',
        currentPrice: 100,
        timestamp: futureDate
      };

      const price = new Price(priceData);
      expect(price.timestamp).toEqual(futureDate);
    });

    it('should handle very old dates', async () => {
      const oldDate = new Date('1900-01-01');
      const priceData = {
        productId: 'old-date',
        site: 'amazon',
        productName: 'Old Date Product',
        currentPrice: 100,
        timestamp: oldDate
      };

      const price = new Price(priceData);
      expect(price.timestamp).toEqual(oldDate);
    });
  });

  describe('Concurrency and Race Conditions', () => {
    it('should handle concurrent price updates for same product', async () => {
      const productId = 'concurrent-product';
      const baseData = {
        productId,
        site: 'amazon',
        productName: 'Concurrent Product',
        timestamp: new Date()
      };

      const updates = [
        { ...baseData, currentPrice: 100 },
        { ...baseData, currentPrice: 110 },
        { ...baseData, currentPrice: 105 }
      ];

      // Attempt concurrent inserts
      const promises = updates.map(update => Price.create(update));
      const results = await Promise.allSettled(promises);

      // At least one should succeed
      const successful = results.filter(r => r.status === 'fulfilled');
      expect(successful.length).toBeGreaterThan(0);
    });

    it('should handle concurrent alert creations', async () => {
      const user = await User.create({
        email: 'concurrent@example.com',
        password: 'password123',
        name: 'Concurrent User'
      });

      const alerts = Array.from({ length: 5 }, (_, i) => ({
        userId: user._id,
        productId: `concurrent-product-${i}`,
        site: 'amazon',
        targetPrice: 100 + i * 10,
        condition: 'below',
        notificationMethod: 'email'
      }));

      const promises = alerts.map(alert => Alert.create(alert));
      const results = await Promise.allSettled(promises);

      const successful = results.filter(r => r.status === 'fulfilled');
      expect(successful.length).toBe(5); // All should succeed
    });

    it('should handle concurrent user registrations with same email', async () => {
      const userData = {
        email: 'race-condition@example.com',
        password: 'password123',
        name: 'Race Condition User'
      };

      // Attempt concurrent registrations
      const promises = Array.from({ length: 3 }, () => User.create(userData));
      const results = await Promise.allSettled(promises);

      const successful = results.filter(r => r.status === 'fulfilled');
      const failed = results.filter(r => r.status === 'rejected');

      expect(successful.length).toBe(1); // Only one should succeed due to unique constraint
      expect(failed.length).toBe(2); // Others should fail
    });
  });

  describe('Memory and Performance Edge Cases', () => {
    it('should handle large result sets', async () => {
      const largeDataset = Array.from({ length: 1000 }, (_, i) => ({
        productId: `large-dataset-${i}`,
        site: 'amazon',
        productName: `Product ${i}`,
        currentPrice: Math.random() * 1000,
        timestamp: new Date()
      }));

      const startTime = Date.now();
      await Price.insertMany(largeDataset);
      const endTime = Date.now();

      expect(endTime - startTime).toBeLessThan(30000); // Should complete within 30 seconds
    });

    it('should handle deep object nesting', async () => {
      const deepObject = {
        level1: {
          level2: {
            level3: {
              level4: {
                level5: 'deep value'
              }
            }
          }
        }
      };

      const priceData = {
        productId: 'deep-object',
        site: 'amazon',
        productName: 'Deep Object Product',
        currentPrice: 100,
        timestamp: new Date(),
        metadata: deepObject
      };

      const price = new Price(priceData);
      expect(price.metadata.level1.level2.level3.level4.level5).toBe('deep value');
    });

    it('should handle array fields with many elements', async () => {
      const largeArray = Array.from({ length: 1000 }, (_, i) => `item-${i}`);

      const priceData = {
        productId: 'large-array',
        site: 'amazon',
        productName: 'Large Array Product',
        currentPrice: 100,
        timestamp: new Date(),
        metadata: {
          tags: largeArray
        }
      };

      const price = new Price(priceData);
      expect(price.metadata.tags).toHaveLength(1000);
    });
  });
});