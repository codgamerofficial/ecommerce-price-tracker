const cron = require('node-cron');
const { logger } = require('../utils/logger');
const ScraperFactory = require('./scraperFactory');
const DataProcessor = require('./dataProcessor');
const RateLimiter = require('./rateLimiter');
const GDPRCompliance = require('./gdprCompliance');
const AccuracyValidator = require('./accuracyValidator');
const AlertProcessor = require('./alertProcessor');
const ScrapingLog = require('../models/ScrapingLog');
const Price = require('../models/Price');
const { maxConcurrentScrapes, retryAttempts, retryDelay } = require('../config/scraping');

const rateLimiter = new RateLimiter();

// Enhanced scraping function with actual implementation
const scrapePrices = async (sites = ScraperFactory.getSupportedSites()) => {
  const startTime = Date.now();
  const results = {
    success: true,
    sitesScraped: 0,
    productsProcessed: 0,
    errors: [],
    duration: 0
  };

  try {
    logger.systemEvent('scraping_started', { sites, totalSites: sites.length, correlationId: require('crypto').randomUUID() });

    // Process sites with concurrency control
    const siteBatches = [];
    for (let i = 0; i < sites.length; i += maxConcurrentScrapes) {
      siteBatches.push(sites.slice(i, i + maxConcurrentScrapes));
    }

    for (const batch of siteBatches) {
      const batchPromises = batch.map(site => scrapeSite(site));
      const batchResults = await Promise.allSettled(batchPromises);

      batchResults.forEach((result, index) => {
        const site = batch[index];
        if (result.status === 'fulfilled') {
          results.sitesScraped++;
          results.productsProcessed += result.value.productsProcessed || 0;
        } else {
          results.errors.push({ site, error: result.reason.message });
          logger.scrapingError(`Failed to scrape ${site}`, result.reason, { site });
        }
      });
    }

    results.duration = Date.now() - startTime;
    logger.systemEvent('scraping_completed', {
      duration: results.duration,
      sitesScraped: results.sitesScraped,
      productsProcessed: results.productsProcessed,
      errors: results.errors.length,
      success: results.success
    });

    return results;
  } catch (error) {
    logger.scrapingError('Scraping error', error);
    results.success = false;
    results.duration = Date.now() - startTime;
    throw error;
  }
};

const scrapeSite = async (site) => {
  const siteStartTime = Date.now();
  let productsProcessed = 0;

  try {
    logger.scraping(`Starting scraping for ${site}`, { site });

    // For now, we'll simulate scraping URLs. In a real implementation,
    // you would fetch URLs from a product database or configuration
    const urls = await getProductUrlsForSite(site);

    if (urls.length === 0) {
      logger.scraping(`No URLs found for site ${site}`, { site });
      return { productsProcessed: 0 };
    }

    const scraper = ScraperFactory.createScraper(site);

    for (const url of urls) {
      let attempt = 0;
      let success = false;

      while (attempt < retryAttempts && !success) {
        attempt++;
        try {
          // Wait for rate limiter
          await rateLimiter.waitForNextRequest(site);

          const scrapeResult = await scraper.scrapeProduct(url);

          if (scrapeResult.success) {
            // GDPR compliance check
            const robotsCheck = await GDPRCompliance.checkRobotsTxt(url);
            if (!robotsCheck.allowed) {
              logger.warn(`Skipping ${url} due to robots.txt: ${robotsCheck.reason}`);
              continue;
            }

            // Sanitize data for GDPR compliance
            const sanitizedData = GDPRCompliance.sanitizeScrapedData(scrapeResult.data);

            // Process and save the data
            const processedData = DataProcessor.processScrapedData(sanitizedData, site);

            // Validate price accuracy
            const productId = DataProcessor.generateProductId(site, url);
            const accuracyValidation = await AccuracyValidator.validatePriceAccuracy(productId, processedData.currentPrice);

            if (!accuracyValidation.isAccurate) {
              logger.scraping(`Price accuracy validation failed for ${productId}`, {
                productId,
                deviation: accuracyValidation.deviation,
                threshold: accuracyValidation.threshold,
                confidence: accuracyValidation.confidence
              });

              // Log accuracy issue but still save the data
              await ScrapingLog.create({
                site,
                url,
                status: 'accuracy_warning',
                responseTime: scrapeResult.responseTime,
                errorMessage: `Price deviation: ${accuracyValidation.deviation}% exceeds threshold ${accuracyValidation.threshold}%`,
                scrapedData: {
                  price: processedData.currentPrice,
                  productName: processedData.productName,
                  available: processedData.available
                }
              });
            }

            await savePriceData(processedData);

            logger.performance(`Scraped product ${productId}`, scrapeResult.responseTime, { site, url });

            // Log successful scraping
            await ScrapingLog.create({
              site,
              url,
              status: 'success',
              responseTime: scrapeResult.responseTime,
              scrapedData: {
                price: processedData.currentPrice,
                productName: processedData.productName,
                available: processedData.available
              }
            });

            // Trigger alert processing for this product
            try {
              await AlertProcessor.processAlertsForProduct(productId, site);
            } catch (alertError) {
              logger.error(`Failed to process alerts for ${productId}:`, alertError);
              // Don't fail the scraping process if alert processing fails
            }

            productsProcessed++;
            success = true;
          } else {
            // Log failed scraping
            await ScrapingLog.create({
              site,
              url,
              status: 'error',
              errorMessage: scrapeResult.error,
              responseTime: scrapeResult.responseTime
            });

            if (attempt < retryAttempts) {
              logger.warn(`Attempt ${attempt} failed for ${url}, retrying in ${retryDelay}ms`);
              await new Promise(resolve => setTimeout(resolve, retryDelay));
            }
          }
        } catch (error) {
          logger.error(`Error scraping ${url} (attempt ${attempt}): ${error.message}`);

          // Log error
          await ScrapingLog.create({
            site,
            url,
            status: 'error',
            errorMessage: error.message,
            responseTime: Date.now() - siteStartTime
          });

          if (attempt < retryAttempts) {
            logger.warn(`Attempt ${attempt} failed for ${url}, retrying in ${retryDelay}ms`);
            await new Promise(resolve => setTimeout(resolve, retryDelay));
          }
        }
      }

      if (!success) {
        logger.error(`All ${retryAttempts} attempts failed for ${url}`);
      }
    }

    const siteDuration = Date.now() - siteStartTime;
    logger.scraping(`Completed scraping ${site}`, {
      site,
      duration: siteDuration,
      productsProcessed
    });

    return { productsProcessed };
  } catch (error) {
    logger.scrapingError(`Site scraping failed for ${site}`, error, { site });
    throw error;
  }
};

const getProductUrlsForSite = async (site) => {
  // In a real implementation, this would query the database for products to scrape
  // For now, return empty array to avoid actual scraping during development
  return [];
};

const savePriceData = async (processedData) => {
  try {
    const productId = DataProcessor.generateProductId(processedData.site, processedData.url);

    // Check for existing price to calculate change
    const lastPrice = await Price.findOne({ productId }).sort({ timestamp: -1 });

    const priceData = {
      productId,
      site: processedData.site,
      productName: processedData.productName,
      currentPrice: processedData.currentPrice,
      previousPrice: lastPrice ? lastPrice.currentPrice : null,
      currency: 'USD',
      url: processedData.url,
      timestamp: processedData.timestamp,
      changePercent: lastPrice ?
        ((processedData.currentPrice - lastPrice.currentPrice) / lastPrice.currentPrice) * 100 : 0,
      metadata: {
        category: 'Unknown', // Would be determined from scraping
        brand: 'Unknown', // Would be determined from scraping
        imageUrl: null // Would be determined from scraping
      }
    };

    await Price.create(priceData);
    logger.debug(`Saved price data for ${productId}: $${processedData.currentPrice}`);
  } catch (error) {
    logger.error(`Failed to save price data: ${error.message}`);
    throw error;
  }
};

// Schedule scraping job - twice daily at 9 AM and 9 PM
const scheduleScraping = () => {
  // Run twice daily: 9 AM and 9 PM
  const cronExpressions = ['0 9 * * *', '0 21 * * *'];

  cronExpressions.forEach((expression, index) => {
    const timeLabel = index === 0 ? '9 AM' : '9 PM';
    logger.info(`Scheduling scraping job at ${timeLabel} with cron expression: ${expression}`);

    cron.schedule(expression, async () => {
      try {
        logger.info(`Starting scheduled scraping job at ${timeLabel}`);
        const result = await scrapePrices();

        if (result.success) {
          logger.info(`Scheduled scraping completed successfully at ${timeLabel}. Sites: ${result.sitesScraped}, Products: ${result.productsProcessed}`);
        } else {
          logger.warn(`Scheduled scraping completed with errors at ${timeLabel}. Sites: ${result.sitesScraped}, Errors: ${result.errors.length}`);
        }
      } catch (error) {
        logger.error(`Scheduled scraping failed at ${timeLabel}:`, error);
      }
    }, {
      scheduled: false, // Don't start immediately
      timezone: 'America/New_York' // Use Eastern Time for consistency
    });
  });
};

// Manual scraping trigger
const triggerManualScrape = async (sites) => {
  try {
    logger.info('Manual scraping triggered');
    return await scrapePrices(sites);
  } catch (error) {
    logger.error('Manual scraping failed:', error);
    throw error;
  }
};

// Get scraping status
const getScrapingStatus = () => {
  const now = new Date();
  const currentHour = now.getHours();

  // Calculate next run times (9 AM and 9 PM EST)
  const next9AM = new Date(now);
  next9AM.setHours(9, 0, 0, 0);
  if (currentHour >= 9) {
    next9AM.setDate(next9AM.getDate() + 1);
  }

  const next9PM = new Date(now);
  next9PM.setHours(21, 0, 0, 0);
  if (currentHour >= 21) {
    next9PM.setDate(next9PM.getDate() + 1);
  }

  const nextRun = next9AM < next9PM ? next9AM : next9PM;

  return {
    isScheduled: true,
    schedule: 'Twice daily (9 AM and 9 PM EST)',
    lastRun: null, // Would be tracked in a real implementation
    nextRun: nextRun.toISOString(),
    supportedSites: ScraperFactory.getSupportedSites(),
    config: {
      maxConcurrentScrapes,
      antiDetectionEnabled: true,
      retryAttempts: 3,
      rateLimitDelay: 2000
    }
  };
};

module.exports = {
  scrapePrices,
  scheduleScraping,
  triggerManualScrape,
  getScrapingStatus,
  getRateLimitStatus: () => rateLimiter.getStatus()
};