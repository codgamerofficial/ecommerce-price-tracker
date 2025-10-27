const BaseScraper = require('./baseScraper');

class WalmartScraper extends BaseScraper {
  constructor() {
    const { sites } = require('../../config/scraping');
    super(sites.walmart);
  }

  async extractPrice() {
    try {
      await this.page.waitForSelector(this.siteConfig.waitForSelector, { timeout: 15000 });

      const priceSelectors = [
        '.price-characteristic',
        '[data-automation-id="product-price"] .price-characteristic',
        '.price-group .price-characteristic',
        '.price-main',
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

      throw new Error('Price not found on Walmart page');
    } catch (error) {
      throw new Error(`Walmart price extraction failed: ${error.message}`);
    }
  }

  async extractTitle() {
    try {
      const titleSelectors = [
        'h1[itemprop="name"]',
        '[data-automation-id="product-title"]',
        '.prod-ProductTitle',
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

      return 'Walmart Product';
    } catch (error) {
      return 'Walmart Product';
    }
  }

  async extractAvailability() {
    try {
      // Check for out of stock indicators
      const outOfStockSelectors = [
        '.prod-ProductCTA--primary',
        '.out-of-stock',
        '[data-automation-id="product-availability"]'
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
      const addToCartButton = await this.page.$('[data-automation-id="add-to-cart"]');
      return !!addToCartButton;
    } catch (error) {
      return false;
    }
  }
}

module.exports = WalmartScraper;