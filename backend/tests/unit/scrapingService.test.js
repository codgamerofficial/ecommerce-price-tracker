const scrapingService = require('../../src/services/scrapingService');
const ScraperFactory = require('../../src/services/scraperFactory');
const DataProcessor = require('../../src/services/dataProcessor');
const RateLimiter = require('../../src/services/rateLimiter');
const GDPRCompliance = require('../../src/services/gdprCompliance');
const AccuracyValidator = require('../../src/services/accuracyValidator');
const AlertProcessor = require('../../src/services/alertProcessor');
const ScrapingLog = require('../../src/models/ScrapingLog');
const Price = require('../../src/models/Price');

// Mock all dependencies
jest.mock('../../src/services/scraperFactory');
jest.mock('../../src/services/dataProcessor');
jest.mock('../../src/services/rateLimiter');
jest.mock('../../src/services/gdprCompliance');
jest.mock('../../src/services/accuracyValidator');
jest.mock('../../src/services/alertProcessor');
jest.mock('../../src/models/ScrapingLog');
jest.mock('../../src/models/Price');

describe('ScrapingService', () => {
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

  describe('scrapePrices', () => {
    it('should successfully scrape prices from multiple sites', async () => {
      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.sitesScraped).toBe(1);
      expect(result.productsProcessed).toBe(1);
      expect(result.errors).toHaveLength(0);
      expect(ScraperFactory.createScraper).toHaveBeenCalledWith('amazon');
    });

    it('should handle scraping failures gracefully', async () => {
      mockScraper.scrapeProduct.mockRejectedValue(new Error('Network error'));

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.success).toBe(true);
      expect(result.sitesScraped).toBe(0);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].site).toBe('amazon');
    });

    it('should respect rate limiting', async () => {
      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      await scrapingService.scrapePrices(['amazon']);

      expect(mockRateLimiter.waitForNextRequest).toHaveBeenCalledWith('amazon');
    });

    it('should process GDPR compliance checks', async () => {
      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      await scrapingService.scrapePrices(['amazon']);

      expect(GDPRCompliance.checkRobotsTxt).toHaveBeenCalled();
      expect(GDPRCompliance.sanitizeScrapedData).toHaveBeenCalled();
    });

    it('should validate price accuracy', async () => {
      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      await scrapingService.scrapePrices(['amazon']);

      expect(AccuracyValidator.validatePriceAccuracy).toHaveBeenCalled();
    });

    it('should log accuracy warnings', async () => {
      AccuracyValidator.validatePriceAccuracy.mockResolvedValue({
        isAccurate: false,
        deviation: 15,
        threshold: 10,
        confidence: 0.8
      });

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      await scrapingService.scrapePrices(['amazon']);

      expect(ScrapingLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'accuracy_warning',
          errorMessage: expect.stringContaining('Price deviation: 15%')
        })
      );
    });

    it('should trigger alert processing', async () => {
      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      await scrapingService.scrapePrices(['amazon']);

      expect(AlertProcessor.processAlertsForProduct).toHaveBeenCalled();
    });

    it('should handle empty URL lists', async () => {
      // Mock getProductUrlsForSite to return empty array
      const originalScrapeSite = scrapingService.scrapeSite;
      scrapingService.scrapeSite = jest.fn().mockResolvedValue({ productsProcessed: 0 });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.sitesScraped).toBe(1);
      expect(result.productsProcessed).toBe(0);

      scrapingService.scrapeSite = originalScrapeSite;
    });
  });

  describe('getScrapingStatus', () => {
    it('should return scraping status information', () => {
      const status = scrapingService.getScrapingStatus();

      expect(status).toHaveProperty('isScheduled', true);
      expect(status).toHaveProperty('schedule');
      expect(status).toHaveProperty('nextRun');
      expect(status).toHaveProperty('supportedSites');
      expect(status).toHaveProperty('config');
    });

    it('should include supported sites', () => {
      const status = scrapingService.getScrapingStatus();

      expect(status.supportedSites).toEqual(['amazon', 'walmart']);
    });
  });

  describe('triggerManualScrape', () => {
    it('should trigger manual scraping', async () => {
      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      const result = await scrapingService.triggerManualScrape(['amazon']);

      expect(result.success).toBe(true);
      expect(result.sitesScraped).toBe(1);
    });

    it('should handle manual scraping errors', async () => {
      mockScraper.scrapeProduct.mockRejectedValue(new Error('Manual scrape error'));

      await expect(scrapingService.triggerManualScrape(['amazon']))
        .rejects.toThrow('Manual scrape error');
    });
  });

  describe('error handling', () => {
    it('should handle database errors during price saving', async () => {
      Price.create.mockRejectedValue(new Error('Database error'));

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      await expect(scrapingService.scrapePrices(['amazon']))
        .rejects.toThrow('Database error');
    });

    it('should handle scraper creation failures', async () => {
      ScraperFactory.createScraper.mockImplementation(() => {
        throw new Error('Scraper creation failed');
      });

      const result = await scrapingService.scrapePrices(['amazon']);

      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].error).toBe('Scraper creation failed');
    });

    it('should handle concurrent scraping with proper batching', async () => {
      const sites = ['amazon', 'walmart', 'target', 'bestbuy', 'costco'];
      ScraperFactory.getSupportedSites.mockReturnValue(sites);

      mockScraper.scrapeProduct.mockResolvedValue({
        success: true,
        data: { price: 99.99, name: 'Test Product' },
        responseTime: 1000
      });

      const result = await scrapingService.scrapePrices(sites);

      expect(result.sitesScraped).toBe(5);
      // Verify batching logic doesn't break
    });
  });
});