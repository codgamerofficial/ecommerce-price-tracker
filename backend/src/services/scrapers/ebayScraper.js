const BaseScraper = require('./baseScraper');

class EbayScraper extends BaseScraper {
  constructor() {
    const { sites } = require('../../config/scraping');
    super(sites.ebay);
  }

  async extractPrice() {
    try {
      await this.page.waitForSelector(this.siteConfig.waitForSelector, { timeout: 15000 });

      const priceSelectors = [
        '.notranslate',
        '.u-flL .notranslate',
        '#prcIsum',
        '.notranslate .notranslate',
        '[itemprop="price"]'
      ];

      for (const selector of priceSelectors) {
        try {
          const priceElement = await this.page.$(selector);
          if (priceElement) {
            const priceText = await this.page.evaluate(el => el.textContent, priceElement);
            const price = this.parsePrice(priceText);
            if (price && price > 0) {
              return price;
            }
          }
        } catch (error) {
          // Continue to next selector
        }
      }

      throw new Error('Price not found on eBay page');
    } catch (error) {
      throw new Error(`eBay price extraction failed: ${error.message}`);
    }
  }

  async extractTitle() {
    try {
      const titleSelectors = [
        '#itemTitle',
        'h1[id*="title"]',
        '.it-ttl',
        '[data-testid="item-title"]'
      ];

      for (const selector of titleSelectors) {
        try {
          const titleElement = await this.page.$(selector);
          if (titleElement) {
            const title = await this.page.evaluate(el => el.textContent.trim(), titleElement);
            if (title && title.length > 0) {
              // Remove "Details about" prefix if present
              return title.replace(/^Details about\s+/i, '');
            }
          }
        } catch (error) {
          // Continue to next selector
        }
      }

      return 'eBay Item';
    } catch (error) {
      return 'eBay Item';
    }
  }

  async extractAvailability() {
    try {
      // Check for sold out or ended listing
      const unavailableSelectors = [
        '.u-flL .notranslate',
        '.endedDate',
        '.sold'
      ];

      for (const selector of unavailableSelectors) {
        try {
          const element = await this.page.$(selector);
          if (element) {
            const text = await this.page.evaluate(el => el.textContent.toLowerCase(), element);
            if (text.includes('sold') || text.includes('ended') || text.includes('unavailable')) {
              return false;
            }
          }
        } catch (error) {
          // Continue checking
        }
      }

      // Check for bid/buy buttons
      const buyButton = await this.page.$('#binBtn_btn');
      const bidButton = await this.page.$('#bidBtn_btn');

      return !!(buyButton || bidButton);
    } catch (error) {
      return false;
    }
  }
}

module.exports = EbayScraper;