const BaseScraper = require('./baseScraper');

class HomeDepotScraper extends BaseScraper {
  constructor() {
    const { sites } = require('../../config/scraping');
    super(sites.homedepot);
  }

  async extractPrice() {
    try {
      await this.page.waitForSelector(this.siteConfig.waitForSelector, { timeout: 15000 });

      const priceSelectors = [
        '.price-format__large',
        '[data-testid="price-format-large"]',
        '.price',
        '.price-format',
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

      throw new Error('Price not found on Home Depot page');
    } catch (error) {
      throw new Error(`Home Depot price extraction failed: ${error.message}`);
    }
  }

  async extractTitle() {
    try {
      const titleSelectors = [
        'h1[data-automation="product-title"]',
        '#product-title',
        '.product-title',
        '[data-testid="product-title"]'
      ];

      for (const selector of titleSelectors) {
        try {
          const titleElement = await this.page.$(selector);
          if (titleElement) {
            const title = await this.page.evaluate(el => el.textContent.trim(), titleElement);
            if (title && title.length > 0) {
              return title;
            }
          }
        } catch (error) {
          // Continue to next selector
        }
      }

      return 'Home Depot Product';
    } catch (error) {
      return 'Home Depot Product';
    }
  }

  async extractAvailability() {
    try {
      // Check for out of stock indicators
      const outOfStockSelectors = [
        '[data-testid="add-to-cart"]',
        '.out-of-stock',
        '.unavailable'
      ];

      for (const selector of outOfStockSelectors) {
        try {
          const element = await this.page.$(selector);
          if (element) {
            const text = await this.page.evaluate(el => el.textContent.toLowerCase(), element);
            if (text.includes('out of stock') || text.includes('unavailable')) {
              return false;
            }
          }
        } catch (error) {
          // Continue checking
        }
      }

      // Check for add to cart button
      const addToCartButton = await this.page.$('.add-to-cart:not(.disabled)');
      return !!addToCartButton;
    } catch (error) {
      return false;
    }
  }
}

module.exports = HomeDepotScraper;