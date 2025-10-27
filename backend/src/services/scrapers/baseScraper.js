const puppeteer = require('puppeteer');
const { ProxyAgent } = require('proxy-agent');
const randomUseragent = require('random-useragent');
const logger = require('../../utils/logger');
const { userAgents, proxies, requestTimeout, retryAttempts, retryDelay, rateLimitDelay } = require('../../config/scraping');

class BaseScraper {
  constructor(siteConfig) {
    this.siteConfig = siteConfig;
    this.browser = null;
    this.page = null;
  }

  async initializeBrowser() {
    const args = [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu'
    ];

    // Add proxy if available
    if (proxies.length > 0) {
      const proxy = proxies[Math.floor(Math.random() * proxies.length)];
      args.push(`--proxy-server=${proxy}`);
    }

    this.browser = await puppeteer.launch({
      headless: 'new',
      args,
      timeout: requestTimeout
    });
  }

  async createPage() {
    if (!this.browser) {
      await this.initializeBrowser();
    }

    this.page = await this.browser.newPage();

    // Set random user agent
    const userAgent = userAgents[Math.floor(Math.random() * userAgents.length)];
    await this.page.setUserAgent(userAgent);

    // Set viewport
    await this.page.setViewport({ width: 1366, height: 768 });

    // Set extra HTTP headers
    await this.page.setExtraHTTPHeaders({
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.5',
      'Accept-Encoding': 'gzip, deflate',
      'DNT': '1',
      'Connection': 'keep-alive',
      'Upgrade-Insecure-Requests': '1',
    });

    // Block unnecessary resources
    await this.page.setRequestInterception(true);
    this.page.on('request', (req) => {
      const resourceType = req.resourceType();
      if (['image', 'stylesheet', 'font', 'media'].includes(resourceType)) {
        req.abort();
      } else {
        req.continue();
      }
    });
  }

  async navigateToUrl(url, retries = retryAttempts) {
    for (let attempt = 1; attempt <= retries; attempt++) {
      try {
        if (!this.page) {
          await this.createPage();
        }

        logger.info(`Navigating to ${url} (attempt ${attempt})`);
        await this.page.goto(url, {
          waitUntil: 'networkidle2',
          timeout: requestTimeout
        });

        // Anti-detection delay
        await this.delay(this.siteConfig.antiDetectionDelay || 2000);

        return true;
      } catch (error) {
        logger.warn(`Navigation failed (attempt ${attempt}): ${error.message}`);
        if (attempt === retries) {
          throw new Error(`Failed to navigate to ${url} after ${retries} attempts: ${error.message}`);
        }
        await this.delay(retryDelay);
      }
    }
  }

  async extractPrice() {
    try {
      await this.page.waitForSelector(this.siteConfig.waitForSelector, { timeout: 10000 });

      for (const selector of this.siteConfig.selectors.price) {
        try {
          const priceElement = await this.page.$(selector);
          if (priceElement) {
            const priceText = await this.page.evaluate(el => el.textContent, priceElement);
            const price = this.parsePrice(priceText);
            if (price) {
              return price;
            }
          }
        } catch (error) {
          logger.debug(`Selector ${selector} failed: ${error.message}`);
        }
      }

      throw new Error('Price not found with any selector');
    } catch (error) {
      logger.error(`Price extraction failed: ${error.message}`);
      throw error;
    }
  }

  async extractTitle() {
    try {
      for (const selector of this.siteConfig.selectors.title) {
        try {
          const titleElement = await this.page.$(selector);
          if (titleElement) {
            const title = await this.page.evaluate(el => el.textContent.trim(), titleElement);
            if (title) {
              return title;
            }
          }
        } catch (error) {
          logger.debug(`Title selector ${selector} failed: ${error.message}`);
        }
      }

      return 'Unknown Product';
    } catch (error) {
      logger.error(`Title extraction failed: ${error.message}`);
      return 'Unknown Product';
    }
  }

  async extractAvailability() {
    try {
      for (const selector of this.siteConfig.selectors.availability) {
        try {
          const availabilityElement = await this.page.$(selector);
          if (availabilityElement) {
            const availabilityText = await this.page.evaluate(el => el.textContent.toLowerCase(), availabilityElement);
            return !availabilityText.includes('out of stock') && !availabilityText.includes('unavailable');
          }
        } catch (error) {
          logger.debug(`Availability selector ${selector} failed: ${error.message}`);
        }
      }

      return true; // Assume available if not explicitly out of stock
    } catch (error) {
      logger.error(`Availability extraction failed: ${error.message}`);
      return false;
    }
  }

  parsePrice(priceText) {
    if (!priceText) return null;

    // Remove currency symbols and extra text
    const cleaned = priceText.replace(/[^\d.,]/g, '').replace(/,/g, '');

    // Handle different decimal formats
    const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
    return match ? parseFloat(match[1]) : null;
  }

  async delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  async rateLimitDelay() {
    await this.delay(rateLimitDelay);
  }

  async close() {
    if (this.page) {
      await this.page.close();
      this.page = null;
    }
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  async scrapeProduct(url) {
    const startTime = Date.now();

    try {
      await this.navigateToUrl(url);
      await this.rateLimitDelay();

      const price = await this.extractPrice();
      const title = await this.extractTitle();
      const available = await this.extractAvailability();

      const responseTime = Date.now() - startTime;

      return {
        success: true,
        data: {
          price,
          productName: title,
          available,
          url
        },
        responseTime
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      logger.error(`Scraping failed for ${url}: ${error.message}`);

      return {
        success: false,
        error: error.message,
        responseTime
      };
    } finally {
      await this.close();
    }
  }
}

module.exports = BaseScraper;