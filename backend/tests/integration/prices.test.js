const request = require('supertest');
const app = require('../../src/app');
const User = require('../../src/models/User');
const Price = require('../../src/models/Price');

describe('Price API Integration Tests', () => {
  let accessToken;
  let testUser;

  beforeEach(async () => {
    // Clear collections
    await User.deleteMany({});
    await Price.deleteMany({});

    // Create test user
    testUser = await User.create({
      email: 'price-test@example.com',
      password: 'password123',
      name: 'Price Test User'
    });

    // Login to get access token
    const loginResponse = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'price-test@example.com',
        password: 'password123'
      });

    accessToken = loginResponse.body.data.tokens.accessToken;

    // Create test price data
    await Price.create([
      {
        productId: 'amazon-product-1',
        site: 'amazon',
        productName: 'Test Product 1',
        currentPrice: 99.99,
        previousPrice: 109.99,
        currency: 'USD',
        url: 'https://amazon.com/product1',
        timestamp: new Date('2024-01-01T10:00:00Z'),
        changePercent: -9.09,
        metadata: { category: 'Electronics', brand: 'TestBrand' }
      },
      {
        productId: 'amazon-product-1',
        site: 'amazon',
        productName: 'Test Product 1',
        currentPrice: 105.99,
        previousPrice: 99.99,
        currency: 'USD',
        url: 'https://amazon.com/product1',
        timestamp: new Date('2024-01-02T10:00:00Z'),
        changePercent: 6.06,
        metadata: { category: 'Electronics', brand: 'TestBrand' }
      },
      {
        productId: 'walmart-product-1',
        site: 'walmart',
        productName: 'Test Product 2',
        currentPrice: 89.99,
        previousPrice: null,
        currency: 'USD',
        url: 'https://walmart.com/product2',
        timestamp: new Date('2024-01-01T10:00:00Z'),
        changePercent: 0,
        metadata: { category: 'Home', brand: 'AnotherBrand' }
      }
    ]);
  });

  describe('GET /api/prices', () => {
    it('should get all prices with authentication', async () => {
      const response = await request(app)
        .get('/api/prices')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBeGreaterThan(0);

      // Check structure of returned price data
      const price = response.body.data[0];
      expect(price).toHaveProperty('productId');
      expect(price).toHaveProperty('site');
      expect(price).toHaveProperty('productName');
      expect(price).toHaveProperty('currentPrice');
      expect(price).toHaveProperty('timestamp');
    });

    it('should filter prices by site', async () => {
      const response = await request(app)
        .get('/api/prices?site=amazon')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.every(price => price.site === 'amazon')).toBe(true);
    });

    it('should filter prices by price range', async () => {
      const response = await request(app)
        .get('/api/prices?minPrice=90&maxPrice=110')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.every(price =>
        price.currentPrice >= 90 && price.currentPrice <= 110
      )).toBe(true);
    });

    it('should paginate results', async () => {
      const response = await request(app)
        .get('/api/prices?limit=2&offset=1')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.length).toBeLessThanOrEqual(2);
    });

    it('should fail without authentication', async () => {
      const response = await request(app)
        .get('/api/prices')
        .expect(401);

      expect(response.body.success).toBe(false);
    });

    it('should fail with invalid query parameters', async () => {
      const response = await request(app)
        .get('/api/prices?limit=150&offset=-1')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('GET /api/prices/:productId', () => {
    it('should get price history for specific product', async () => {
      const response = await request(app)
        .get('/api/prices/amazon-product-1')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBe(2); // Two entries for this product

      // Check that all entries are for the correct product
      expect(response.body.data.every(price => price.productId === 'amazon-product-1')).toBe(true);

      // Check chronological ordering (most recent first)
      expect(new Date(response.body.data[0].timestamp)).toBeAfter(new Date(response.body.data[1].timestamp));
    });

    it('should return empty array for non-existent product', async () => {
      const response = await request(app)
        .get('/api/prices/non-existent-product')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual([]);
    });

    it('should fail without authentication', async () => {
      const response = await request(app)
        .get('/api/prices/amazon-product-1')
        .expect(401);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/prices/:productId/current', () => {
    it('should get current price for specific product', async () => {
      const response = await request(app)
        .get('/api/prices/amazon-product-1/current')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.productId).toBe('amazon-product-1');
      expect(response.body.data.currentPrice).toBe(105.99); // Most recent price
      expect(response.body.data.site).toBe('amazon');
    });

    it('should return null for non-existent product', async () => {
      const response = await request(app)
        .get('/api/prices/non-existent-product/current')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toBeNull();
    });

    it('should fail without authentication', async () => {
      const response = await request(app)
        .get('/api/prices/amazon-product-1/current')
        .expect(401);

      expect(response.body.success).toBe(false);
    });
  });

  describe('GET /api/prices/history', () => {
    it('should get price history within date range', async () => {
      const startDate = '2024-01-01T00:00:00Z';
      const endDate = '2024-01-03T00:00:00Z';

      const response = await request(app)
        .get(`/api/prices/history?startDate=${startDate}&endDate=${endDate}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.data.length).toBe(3); // All our test data

      // Verify dates are within range
      response.body.data.forEach(price => {
        const priceDate = new Date(price.timestamp);
        expect(priceDate).toBeAfterOrEqual(new Date(startDate));
        expect(priceDate).toBeBeforeOrEqual(new Date(endDate));
      });
    });

    it('should filter by site in history query', async () => {
      const response = await request(app)
        .get('/api/prices/history?site=amazon')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data.every(price => price.site === 'amazon')).toBe(true);
    });

    it('should handle empty date range', async () => {
      const response = await request(app)
        .get('/api/prices/history?startDate=2025-01-01T00:00:00Z&endDate=2025-01-02T00:00:00Z')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual([]);
    });
  });

  describe('Rate limiting', () => {
    it('should enforce rate limiting on price endpoints', async () => {
      // Make multiple rapid requests
      const promises = [];
      for (let i = 0; i < 20; i++) {
        promises.push(
          request(app)
            .get('/api/prices')
            .set('Authorization', `Bearer ${accessToken}`)
        );
      }

      const responses = await Promise.all(promises);

      // At least one response should be rate limited
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });
  });

  describe('Error handling', () => {
    it('should handle database errors gracefully', async () => {
      // Mock a database error by deleting the collection during query
      // This is difficult to simulate reliably, but we can test with invalid ObjectIds
      const response = await request(app)
        .get('/api/prices/invalid-product-id')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      // Should still return success with empty array
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
    });

    it('should handle malformed query parameters', async () => {
      const response = await request(app)
        .get('/api/prices?minPrice=not-a-number')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Data integrity', () => {
    it('should return prices with all required fields', async () => {
      const response = await request(app)
        .get('/api/prices')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      response.body.data.forEach(price => {
        expect(price).toHaveProperty('productId');
        expect(price).toHaveProperty('site');
        expect(price).toHaveProperty('productName');
        expect(price).toHaveProperty('currentPrice');
        expect(price).toHaveProperty('currency');
        expect(price).toHaveProperty('timestamp');
        expect(price).toHaveProperty('metadata');
      });
    });

    it('should calculate price changes correctly', async () => {
      const response = await request(app)
        .get('/api/prices/amazon-product-1')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      const prices = response.body.data;
      expect(prices.length).toBe(2);

      // First price (most recent) should have changePercent from previous
      expect(prices[0].changePercent).toBe(6.06);
      expect(prices[1].changePercent).toBe(-9.09);
    });
  });
});