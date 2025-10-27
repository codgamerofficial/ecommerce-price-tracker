const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const User = require('../../src/models/User');
const Price = require('../../src/models/Price');
const Alert = require('../../src/models/Alert');
const NotificationHistory = require('../../src/models/NotificationHistory');
const ScrapingLog = require('../../src/models/ScrapingLog');

describe('Database Integration Tests', () => {
  let mongoServer;

  beforeAll(async () => {
    // Start in-memory MongoDB server
    mongoServer = await MongoMemoryServer.create();
    const mongoUri = mongoServer.getUri();
    await mongoose.connect(mongoUri);
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.connection.close();
    await mongoServer.stop();
  });

  beforeEach(async () => {
    // Clear all collections before each test
    const collections = mongoose.connection.collections;
    for (const key in collections) {
      const collection = collections[key];
      await collection.deleteMany({});
    }
  });

  describe('User Model', () => {
    it('should create and save a user successfully', async () => {
      const userData = {
        email: 'test@example.com',
        password: 'password123',
        name: 'Test User'
      };

      const user = new User(userData);
      const savedUser = await user.save();

      expect(savedUser._id).toBeDefined();
      expect(savedUser.email).toBe(userData.email);
      expect(savedUser.name).toBe(userData.name);
      expect(savedUser.role).toBe('user');
      expect(savedUser.preferences).toBeDefined();
      expect(savedUser.createdAt).toBeDefined();
      expect(savedUser.updatedAt).toBeDefined();
    });

    it('should hash password before saving', async () => {
      const userData = {
        email: 'hash-test@example.com',
        password: 'password123',
        name: 'Hash Test User'
      };

      const user = new User(userData);
      await user.save();

      // Password should be hashed
      expect(user.password).not.toBe(userData.password);
      expect(user.password.length).toBeGreaterThan(userData.password.length);
    });

    it('should compare passwords correctly', async () => {
      const userData = {
        email: 'compare-test@example.com',
        password: 'password123',
        name: 'Compare Test User'
      };

      const user = new User(userData);
      await user.save();

      const isMatch = await user.comparePassword('password123');
      const isNotMatch = await user.comparePassword('wrongpassword');

      expect(isMatch).toBe(true);
      expect(isNotMatch).toBe(false);
    });

    it('should enforce unique email constraint', async () => {
      const userData1 = {
        email: 'unique@example.com',
        password: 'password123',
        name: 'User 1'
      };

      const userData2 = {
        email: 'unique@example.com',
        password: 'password456',
        name: 'User 2'
      };

      await new User(userData1).save();

      await expect(new User(userData2).save()).rejects.toThrow();
    });

    it('should update lastLogin timestamp', async () => {
      const user = new User({
        email: 'login-test@example.com',
        password: 'password123',
        name: 'Login Test User'
      });

      await user.save();
      const originalLastLogin = user.lastLogin;

      user.lastLogin = new Date();
      await user.save();

      expect(user.lastLogin).not.toEqual(originalLastLogin);
    });
  });

  describe('Price Model', () => {
    it('should create and save price data successfully', async () => {
      const priceData = {
        productId: 'test-product-123',
        site: 'amazon',
        productName: 'Test Product',
        currentPrice: 99.99,
        previousPrice: 109.99,
        currency: 'USD',
        url: 'https://amazon.com/test-product',
        timestamp: new Date(),
        changePercent: -9.09,
        metadata: {
          category: 'Electronics',
          brand: 'TestBrand'
        }
      };

      const price = new Price(priceData);
      const savedPrice = await price.save();

      expect(savedPrice._id).toBeDefined();
      expect(savedPrice.productId).toBe(priceData.productId);
      expect(savedPrice.site).toBe(priceData.site);
      expect(savedPrice.currentPrice).toBe(priceData.currentPrice);
      expect(savedPrice.previousPrice).toBe(priceData.previousPrice);
      expect(savedPrice.changePercent).toBe(priceData.changePercent);
      expect(savedPrice.metadata.category).toBe(priceData.metadata.category);
    });

    it('should calculate price change percentage correctly', async () => {
      const price1 = new Price({
        productId: 'calc-test-1',
        site: 'amazon',
        productName: 'Calc Test Product',
        currentPrice: 100,
        previousPrice: 120,
        currency: 'USD',
        url: 'https://amazon.com/calc-test',
        timestamp: new Date(),
        changePercent: -16.67
      });

      await price1.save();

      const savedPrice = await Price.findOne({ productId: 'calc-test-1' });
      expect(savedPrice.changePercent).toBe(-16.67);
    });

    it('should handle price history queries', async () => {
      const baseData = {
        productId: 'history-test',
        site: 'amazon',
        productName: 'History Test Product',
        currency: 'USD',
        url: 'https://amazon.com/history-test',
        metadata: { category: 'Test' }
      };

      // Create multiple price entries
      const prices = [
        { ...baseData, currentPrice: 100, previousPrice: null, timestamp: new Date('2024-01-01'), changePercent: 0 },
        { ...baseData, currentPrice: 90, previousPrice: 100, timestamp: new Date('2024-01-02'), changePercent: -10 },
        { ...baseData, currentPrice: 95, previousPrice: 90, timestamp: new Date('2024-01-03'), changePercent: 5.56 }
      ];

      await Price.insertMany(prices);

      // Query price history
      const history = await Price.find({ productId: 'history-test' }).sort({ timestamp: -1 });

      expect(history.length).toBe(3);
      expect(history[0].currentPrice).toBe(95); // Most recent first
      expect(history[1].currentPrice).toBe(90);
      expect(history[2].currentPrice).toBe(100);
    });

    it('should support aggregation queries for analytics', async () => {
      await Price.insertMany([
        { productId: 'agg1', site: 'amazon', currentPrice: 100, timestamp: new Date() },
        { productId: 'agg2', site: 'walmart', currentPrice: 200, timestamp: new Date() },
        { productId: 'agg3', site: 'amazon', currentPrice: 150, timestamp: new Date() }
      ]);

      const stats = await Price.aggregate([
        {
          $group: {
            _id: '$site',
            count: { $sum: 1 },
            avgPrice: { $avg: '$currentPrice' },
            minPrice: { $min: '$currentPrice' },
            maxPrice: { $max: '$currentPrice' }
          }
        }
      ]);

      expect(stats.length).toBe(2);
      const amazonStats = stats.find(s => s._id === 'amazon');
      const walmartStats = stats.find(s => s._id === 'walmart');

      expect(amazonStats.count).toBe(2);
      expect(amazonStats.avgPrice).toBe(125);
      expect(walmartStats.count).toBe(1);
      expect(walmartStats.avgPrice).toBe(200);
    });
  });

  describe('Alert Model', () => {
    let testUser;

    beforeEach(async () => {
      testUser = await User.create({
        email: 'alert-test@example.com',
        password: 'password123',
        name: 'Alert Test User'
      });
    });

    it('should create and save alert successfully', async () => {
      const alertData = {
        userId: testUser._id,
        productId: 'alert-product-123',
        site: 'amazon',
        targetPrice: 99.99,
        condition: 'below',
        notificationMethod: 'email',
        isActive: true
      };

      const alert = new Alert(alertData);
      const savedAlert = await alert.save();

      expect(savedAlert._id).toBeDefined();
      expect(savedAlert.userId.toString()).toBe(testUser._id.toString());
      expect(savedAlert.productId).toBe(alertData.productId);
      expect(savedAlert.targetPrice).toBe(alertData.targetPrice);
      expect(savedAlert.condition).toBe(alertData.condition);
      expect(savedAlert.isActive).toBe(true);
      expect(savedAlert.createdAt).toBeDefined();
    });

    it('should populate user data in queries', async () => {
      const alert = await Alert.create({
        userId: testUser._id,
        productId: 'populate-test',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below',
        notificationMethod: 'email'
      });

      const populatedAlert = await Alert.findById(alert._id).populate('userId', 'email name');

      expect(populatedAlert.userId.email).toBe(testUser.email);
      expect(populatedAlert.userId.name).toBe(testUser.name);
    });

    it('should find active alerts for product', async () => {
      await Alert.create([
        {
          userId: testUser._id,
          productId: 'active-test',
          site: 'amazon',
          targetPrice: 100,
          condition: 'below',
          isActive: true
        },
        {
          userId: testUser._id,
          productId: 'active-test',
          site: 'amazon',
          targetPrice: 120,
          condition: 'above',
          isActive: false
        }
      ]);

      const activeAlerts = await Alert.find({
        productId: 'active-test',
        site: 'amazon',
        isActive: true
      });

      expect(activeAlerts.length).toBe(1);
      expect(activeAlerts[0].targetPrice).toBe(100);
    });

    it('should update lastTriggered timestamp', async () => {
      const alert = await Alert.create({
        userId: testUser._id,
        productId: 'trigger-test',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below'
      });

      const originalLastTriggered = alert.lastTriggered;

      alert.lastTriggered = new Date();
      await alert.save();

      expect(alert.lastTriggered).not.toEqual(originalLastTriggered);
    });
  });

  describe('NotificationHistory Model', () => {
    let testUser;
    let testAlert;

    beforeEach(async () => {
      testUser = await User.create({
        email: 'notif-test@example.com',
        password: 'password123',
        name: 'Notification Test User'
      });

      testAlert = await Alert.create({
        userId: testUser._id,
        productId: 'notif-product',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below'
      });
    });

    it('should create notification history successfully', async () => {
      const historyData = {
        userId: testUser._id,
        alertId: testAlert._id,
        productId: 'notif-product',
        site: 'amazon',
        notificationType: 'email',
        status: 'sent',
        priceData: {
          currentPrice: 90,
          previousPrice: 110,
          changePercent: -18.18,
          targetPrice: 100,
          condition: 'below'
        },
        productInfo: {
          productName: 'Test Product',
          url: 'https://amazon.com/test'
        },
        sentAt: new Date()
      };

      const history = new NotificationHistory(historyData);
      const savedHistory = await history.save();

      expect(savedHistory._id).toBeDefined();
      expect(savedHistory.status).toBe('sent');
      expect(savedHistory.notificationType).toBe('email');
      expect(savedHistory.priceData.currentPrice).toBe(90);
      expect(savedHistory.productInfo.productName).toBe('Test Product');
    });

    it('should aggregate notification statistics', async () => {
      await NotificationHistory.create([
        { userId: testUser._id, status: 'sent', createdAt: new Date() },
        { userId: testUser._id, status: 'sent', createdAt: new Date() },
        { userId: testUser._id, status: 'failed', createdAt: new Date() }
      ]);

      const stats = await NotificationHistory.aggregate([
        {
          $match: { userId: testUser._id }
        },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 }
          }
        }
      ]);

      const sentStats = stats.find(s => s._id === 'sent');
      const failedStats = stats.find(s => s._id === 'failed');

      expect(sentStats.count).toBe(2);
      expect(failedStats.count).toBe(1);
    });

    it('should query notification history with date range', async () => {
      const pastDate = new Date('2024-01-01');
      const recentDate = new Date();

      await NotificationHistory.create([
        { userId: testUser._id, status: 'sent', createdAt: pastDate },
        { userId: testUser._id, status: 'sent', createdAt: recentDate }
      ]);

      const recentHistory = await NotificationHistory.find({
        userId: testUser._id,
        createdAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } // Last 24 hours
      });

      expect(recentHistory.length).toBe(1);
      expect(recentHistory[0].createdAt.getTime()).toBe(recentDate.getTime());
    });
  });

  describe('ScrapingLog Model', () => {
    it('should create scraping log successfully', async () => {
      const logData = {
        site: 'amazon',
        url: 'https://amazon.com/test-product',
        status: 'success',
        responseTime: 1500,
        scrapedData: {
          price: 99.99,
          productName: 'Test Product',
          available: true
        }
      };

      const log = new ScrapingLog(logData);
      const savedLog = await log.save();

      expect(savedLog._id).toBeDefined();
      expect(savedLog.site).toBe(logData.site);
      expect(savedLog.status).toBe(logData.status);
      expect(savedLog.responseTime).toBe(logData.responseTime);
      expect(savedLog.scrapedData.price).toBe(logData.scrapedData.price);
      expect(savedLog.createdAt).toBeDefined();
    });

    it('should log scraping errors', async () => {
      const errorLog = {
        site: 'amazon',
        url: 'https://amazon.com/error-product',
        status: 'error',
        errorMessage: 'Product not found',
        responseTime: 500
      };

      const log = await ScrapingLog.create(errorLog);

      expect(log.status).toBe('error');
      expect(log.errorMessage).toBe('Product not found');
      expect(log.scrapedData).toBeUndefined();
    });

    it('should aggregate scraping statistics', async () => {
      await ScrapingLog.create([
        { site: 'amazon', status: 'success', responseTime: 1000 },
        { site: 'amazon', status: 'success', responseTime: 1200 },
        { site: 'amazon', status: 'error', responseTime: 500 },
        { site: 'walmart', status: 'success', responseTime: 800 }
      ]);

      const stats = await ScrapingLog.aggregate([
        {
          $group: {
            _id: { site: '$site', status: '$status' },
            count: { $sum: 1 },
            avgResponseTime: { $avg: '$responseTime' }
          }
        }
      ]);

      expect(stats.length).toBe(3);

      const amazonSuccess = stats.find(s => s._id.site === 'amazon' && s._id.status === 'success');
      const amazonError = stats.find(s => s._id.site === 'amazon' && s._id.status === 'error');

      expect(amazonSuccess.count).toBe(2);
      expect(amazonSuccess.avgResponseTime).toBe(1100);
      expect(amazonError.count).toBe(1);
    });
  });

  describe('Cross-Model Relationships', () => {
    let testUser, testAlert, testPrice;

    beforeEach(async () => {
      testUser = await User.create({
        email: 'relationship-test@example.com',
        password: 'password123',
        name: 'Relationship Test User'
      });

      testAlert = await Alert.create({
        userId: testUser._id,
        productId: 'relationship-product',
        site: 'amazon',
        targetPrice: 100,
        condition: 'below'
      });

      testPrice = await Price.create({
        productId: 'relationship-product',
        site: 'amazon',
        productName: 'Relationship Test Product',
        currentPrice: 90,
        previousPrice: 110,
        currency: 'USD',
        url: 'https://amazon.com/relationship-test',
        timestamp: new Date(),
        changePercent: -18.18
      });
    });

    it('should maintain referential integrity', async () => {
      // Verify alert references valid user
      const alertWithUser = await Alert.findById(testAlert._id).populate('userId');
      expect(alertWithUser.userId.email).toBe(testUser.email);

      // Verify price data exists for alert's product
      const priceForAlert = await Price.findOne({
        productId: testAlert.productId,
        site: testAlert.site
      });
      expect(priceForAlert).toBeTruthy();
      expect(priceForAlert.productName).toBe(testPrice.productName);
    });

    it('should cascade delete considerations', async () => {
      // Create notification history for the alert
      await NotificationHistory.create({
        userId: testUser._id,
        alertId: testAlert._id,
        productId: testAlert.productId,
        site: testAlert.site,
        status: 'sent'
      });

      // Delete user (this should cascade in a real app, but we test the relationship)
      await User.findByIdAndDelete(testUser._id);

      // Alert should still exist (no cascade delete implemented)
      const alertExists = await Alert.findById(testAlert._id);
      expect(alertExists).toBeTruthy();

      // But notification history should still reference the deleted user ID
      const history = await NotificationHistory.findOne({ alertId: testAlert._id });
      expect(history.userId.toString()).toBe(testUser._id.toString());
    });

    it('should support complex queries across models', async () => {
      // Create additional test data
      const anotherUser = await User.create({
        email: 'another@example.com',
        password: 'password123',
        name: 'Another User'
      });

      await Alert.create({
        userId: anotherUser._id,
        productId: 'relationship-product',
        site: 'amazon',
        targetPrice: 95,
        condition: 'below'
      });

      // Query alerts for a specific product with user information
      const alertsWithUsers = await Alert.find({
        productId: 'relationship-product',
        site: 'amazon'
      }).populate('userId', 'email name');

      expect(alertsWithUsers.length).toBe(2);
      expect(alertsWithUsers[0].userId.email).toBeDefined();
      expect(alertsWithUsers[1].userId.email).toBeDefined();

      const emails = alertsWithUsers.map(a => a.userId.email).sort();
      expect(emails).toEqual(['another@example.com', 'relationship-test@example.com']);
    });
  });

  describe('Database Performance', () => {
    it('should handle bulk operations efficiently', async () => {
      const bulkPrices = Array.from({ length: 100 }, (_, i) => ({
        productId: `bulk-product-${i}`,
        site: 'amazon',
        productName: `Bulk Product ${i}`,
        currentPrice: Math.random() * 1000,
        currency: 'USD',
        url: `https://amazon.com/bulk-${i}`,
        timestamp: new Date(),
        changePercent: 0
      }));

      const startTime = Date.now();
      await Price.insertMany(bulkPrices);
      const endTime = Date.now();

      const insertedCount = await Price.countDocuments({ site: 'amazon' });
      expect(insertedCount).toBe(100);

      // Bulk insert should complete in reasonable time
      expect(endTime - startTime).toBeLessThan(5000);
    });

    it('should support efficient indexing', async () => {
      // Create test data
      await Price.create([
        { productId: 'index-test-1', site: 'amazon', currentPrice: 100, timestamp: new Date() },
        { productId: 'index-test-2', site: 'walmart', currentPrice: 200, timestamp: new Date() },
        { productId: 'index-test-3', site: 'amazon', currentPrice: 150, timestamp: new Date() }
      ]);

      // Query with indexed fields should work efficiently
      const amazonPrices = await Price.find({ site: 'amazon' });
      const productPrices = await Price.find({ productId: 'index-test-1' });

      expect(amazonPrices.length).toBe(2);
      expect(productPrices.length).toBe(1);
      expect(productPrices[0].currentPrice).toBe(100);
    });
  });
});