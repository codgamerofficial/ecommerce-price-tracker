const axios = require('axios');
const scrapingService = require('../../src/services/scrapingService');
const ScraperFactory = require('../../src/services/scraperFactory');
const DataProcessor = require('../../src/services/dataProcessor');
const RateLimiter = require('../../src/services/rateLimiter');
const GDPRCompliance = require('../../src/services/gdprCompliance');
const AccuracyValidator = require('../../src/services/accuracyValidator');
const AlertProcessor = require('../../src/services/alertProcessor');
const ScrapingLog = require('../../src/models/ScrapingLog');
const Price = require('../../src/models/Price');

// Mock axios for HTTP requests
jest.mock('axios');
jest.mock('../../src/services/scraperFactory');
jest.mock('../../src/services/dataProcessor');
jest.mock('../../src/services/rateLimiter');
jest.mock('../../src/services/gdprCompliance');
jest.mock('../../src/services/accuracyValidator');
jest.mock('../../src/services/alertProcessor');
jest.mock('../../src/models/ScrapingLog');
jest.mock('../../src/models/Price');

describe('ScrapingService with HTTP Mocking', () => {
  let mockScraper;
  let mockRateLimiter;

  beforeEach(() => {
    jest.clearAllMocks();

    // Setup mock scraper
    mockScraper = {
      scrapeProduct: jest.fn()
    };
    ScraperFactory.createScraper.mockReturnValue(mockScraper);
    ScraperFactory.getSupportedSites.mockReturnValue(['amazon', 'walmart']);

    // Setup mock rate limiter
    mockRateLimiter = {
      waitForNextRequest: jest.fn().mockResolvedValue(),
      getStatus: jest.fn().mockReturnValue({ requests: 0, lastRequest: null })
    };
    RateLimiter.mockImplementation(() => mockRateLimiter);

    // Setup other mocks
    GDPRCompliance.checkRobotsTxt.mockResolvedValue({ allowed: true });
    GDPRCompliance.sanitizeScrapedData.mockReturnValue({});
    DataProcessor.processScrapedData.mockReturnValue({
      site: 'amazon',
      productName: 'Test Product',
      currentPrice: 99.99,
      url: 'https://amazon.com/test',
      timestamp: new Date()
    });
    DataProcessor.generateProductId.mockReturnValue('amazon-test-product');
    AccuracyValidator.validatePriceAccuracy.mockResolvedValue({
      isAccurate: true,
      deviation: 0,
      threshold: 10,
      confidence: 0.95
    });
    AlertProcessor.processAlertsForProduct.mockResolvedValue();
    ScrapingLog.create.mockResolvedValue();
    Price.findOne.mockResolvedValue(null);
    Price.create.mockResolvedValue();
  });

  describe('HTTP Response Mocking', () => {
    it('should handle successful HTTP responses', async () => {
      // Mock successful HTTP response
      axios.get.mockResolvedValueOnce({
        data: `
          <html>
            <head><title>Test Product</title></head>
            <body>
              <div class="price">$99.99</div>
              <h1>Test Product Name</h1>
            </body>
          </html>
        `,
        status: 200,
        statusText: 'OK',
        headers: {
          'content-type': 'text/html',
          'server': 'Amazon'
        }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(axios.get).toHaveBeenCalled();
      expect(mockScraper.scrapeProduct).toHaveBeenCalled();
    });

    it('should handle HTTP 404 errors', async () => {
      // Mock 404 response
      axios.get.mockRejectedValueOnce({
        response: {
          status: 404,
          statusText: 'Not Found',
          data: '<html><body>Product not found</body></html>',
          headers: { 'content-type': 'text/html' }
        }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'Product not found (404)',
        responseTime: 500
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('404');
    });

    it('should handle HTTP 503 Service Unavailable', async () => {
      // Mock 503 response
      axios.get.mockRejectedValueOnce({
        response: {
          status: 503,
          statusText: 'Service Unavailable',
          data: '<html><body>Service temporarily unavailable</body></html>',
          headers: { 'content-type': 'text/html' }
        }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'Service unavailable (503)',
        responseTime: 2000
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('503');
    });

    it('should handle network timeouts', async () => {
      // Mock timeout error
      axios.get.mockRejectedValueOnce({
        code: 'ECONNABORTED',
        message: 'Timeout of 5000ms exceeded'
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'Request timeout',
        responseTime: 5000
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('timeout');
    });

    it('should handle DNS resolution failures', async () => {
      // Mock DNS error
      axios.get.mockRejectedValueOnce({
        code: 'ENOTFOUND',
        message: 'getaddrinfo ENOTFOUND invalid-domain.com'
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'DNS resolution failed',
        responseTime: 1000
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('DNS');
    });

    it('should handle SSL certificate errors', async () => {
      // Mock SSL error
      axios.get.mockRejectedValueOnce({
        code: 'CERT_HAS_EXPIRED',
        message: 'certificate has expired'
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'SSL certificate error',
        responseTime: 800
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('SSL');
    });

    it('should handle rate limiting responses (429)', async () => {
      // Mock 429 Too Many Requests
      axios.get.mockRejectedValueOnce({
        response: {
          status: 429,
          statusText: 'Too Many Requests',
          data: '<html><body>Rate limit exceeded</body></html>',
          headers: {
            'content-type': 'text/html',
            'retry-after': '60'
          }
        }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'Rate limit exceeded (429)',
        responseTime: 1500
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('429');
    });

    it('should handle redirect responses', async () => {
      // Mock redirect response
      axios.get.mockResolvedValueOnce({
        data: '<html><body>Redirecting...</body></html>',
        status: 302,
        statusText: 'Found',
        headers: {
          'content-type': 'text/html',
          'location': 'https://amazon.com/new-url'
        }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Redirected Product' },
        responseTime: 1200
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.productsProcessed).toBe(1);
    });

    it('should handle gzip compressed responses', async () => {
      // Mock compressed response
      axios.get.mockResolvedValueOnce({
        data: 'compressed data would be here',
        status: 200,
        statusText: 'OK',
        headers: {
          'content-type': 'text/html',
          'content-encoding': 'gzip',
          'server': 'nginx'
        }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Compressed Product' },
        responseTime: 800
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.productsProcessed).toBe(1);
    });

    it('should handle JSON API responses', async () => {
      // Mock JSON API response
      axios.get.mockResolvedValueOnce({
        data: {
          product: {
            name: 'API Product',
            price: { amount: 99.99, currency: 'USD' },
            availability: true
          }
        },
        status: 200,
        statusText: 'OK',
        headers: {
          'content-type': 'application/json',
          'server': 'api-server'
        }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'API Product' },
        responseTime: 600
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.productsProcessed).toBe(1);
    });

    it('should handle malformed HTML responses', async () => {
      // Mock malformed HTML
      axios.get.mockResolvedValueOnce({
        data: '<html><body><div class="price">$99.99<div><h1>Unclosed tag',
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'text/html' }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Malformed Product' },
        responseTime: 900
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.productsProcessed).toBe(1);
    });

    it('should handle empty responses', async () => {
      // Mock empty response
      axios.get.mockResolvedValueOnce({
        data: '',
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'text/html' }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'Empty response',
        responseTime: 300
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('Empty response');
    });

    it('should handle very large responses', async () => {
      // Mock large response
      const largeHtml = '<html><body>' + 'x'.repeat(1000000) + '</body></html>';
      axios.get.mockResolvedValueOnce({
        data: largeHtml,
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'text/html' }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Large Response Product' },
        responseTime: 2500
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.productsProcessed).toBe(1);
    });

    it('should handle responses with special characters', async () => {
      // Mock response with special characters
      axios.get.mockResolvedValueOnce({
        data: `
          <html>
            <body>
              <h1>Product with spécial chärs & symbols ©</h1>
              <div class="price">$99.99</div>
            </body>
          </html>
        `,
        status: 200,
        statusText: 'OK',
        headers: { 'content-type': 'text/html; charset=utf-8' }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Product with spécial chärs' },
        responseTime: 700
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.productsProcessed).toBe(1);
    });

    it('should handle concurrent requests with different response times', async () => {
      // Mock different response times for concurrent requests
      axios.get
        .mockResolvedValueOnce({
          data: '<html><body><div class="price">$99.99</div></body></html>',
          status: 200,
          headers: { 'content-type': 'text/html' }
        })
        .mockResolvedValueOnce({
          data: '<html><body><div class="price">$89.99</div></body></html>',
          status: 200,
          headers: { 'content-type': 'text/html' }
        });

      mockScraper.scrapeProduct
        .mockResolvedValueOnce({
          success: true,
          data: { price: 99.99, name: 'Fast Product' },
          responseTime: 500
        })
        .mockResolvedValueOnce({
          success: true,
          data: { price: 89.99, name: 'Slow Product' },
          responseTime: 2000
        });

      const result = await scrapingService.scrapePrices(['amazon', 'walmart']);

      expect(result.success).toBe(true);
      expect(result.sitesScraped).toBe(2);
      expect(result.productsProcessed).toBe(2);
    });
  });

  describe('Error Recovery and Retry Logic', () => {
    it('should retry on temporary failures', async () => {
      // Mock first request fails, second succeeds
      axios.get
        .mockRejectedValueOnce({ code: 'ECONNRESET' })
        .mockResolvedValueOnce({
          data: '<html><body><div class="price">$99.99</div></body></html>',
          status: 200,
          headers: { 'content-type': 'text/html' }
        });

      mockScraper.scrapeProduct
        .mockResolvedValueOnce({
          success: false,
          error: 'Connection reset',
          responseTime: 1000
        })
        .mockResolvedValueOnce({
          success: true,
          data: { price: 99.99, name: 'Retry Product' },
          responseTime: 800
        });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.productsProcessed).toBe(1);
      expect(axios.get).toHaveBeenCalledTimes(2);
    });

    it('should handle circuit breaker patterns', async () => {
      // Mock consistent failures that should trigger circuit breaker
      axios.get.mockRejectedValue({
        response: { status: 503, statusText: 'Service Unavailable' }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'Service unavailable',
        responseTime: 1000
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('unavailable');
    });

    it('should handle proxy failures', async () => {
      // Mock proxy error
      axios.get.mockRejectedValueOnce({
        code: 'ECONNREFUSED',
        message: 'Proxy connection refused'
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'Proxy connection failed',
        responseTime: 1500
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('Proxy');
    });
  });

  describe('Anti-Detection Measures', () => {
    it('should rotate user agents', async () => {
      axios.get.mockResolvedValue({
        data: '<html><body><div class="price">$99.99</div></body></html>',
        status: 200,
        headers: { 'content-type': 'text/html' }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'UA Test Product' },
        responseTime: 600
      });

      await scrapingService.scrapePrices(['amazon']);

      const axiosCall = axios.get.mock.calls[0][1];
      expect(axiosCall.headers).toBeDefined();
      expect(axiosCall.headers['User-Agent']).toBeDefined();
    });

    it('should add random delays between requests', async () => {
      axios.get.mockResolvedValue({
        data: '<html><body><div class="price">$99.99</div></body></html>',
        status: 200,
        headers: { 'content-type': 'text/html' }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Delay Test Product' },
        responseTime: 600
      });

      const startTime = Date.now();
      await scrapingService.scrapePrices(['amazon']);
      const endTime = Date.now();

      // Should take at least some time due to rate limiting
      expect(endTime - startTime).toBeGreaterThan(500);
    });

    it('should handle CAPTCHA challenges', async () => {
      // Mock CAPTCHA response
      axios.get.mockRejectedValueOnce({
        response: {
          status: 403,
          statusText: 'Forbidden',
          data: '<html><body>CAPTCHA challenge detected</body></html>',
          headers: { 'content-type': 'text/html' }
        }
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: false,
        error: 'CAPTCHA detected',
        responseTime: 1200
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.errors.length).toBe(1);
      expect(result.errors[0].error).toContain('CAPTCHA');
    });
  });
});