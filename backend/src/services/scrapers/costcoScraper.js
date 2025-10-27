const BaseScraper = require('./baseScraper');

class CostcoScraper extends BaseScraper {
  constructor() {
    const { sites } = require('../../config/scraping');
    super(sites.costco);
  }

  async extractPrice() {
    try {
      await this.page.waitForSelector(this.siteConfig.waitForSelector, { timeout: 15000 });

      const priceSelectors = [
        '.price',
        '.your-price .price',
        '.member-price .price',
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

      throw new Error('Price not found on Costco page');
    } catch (error) {
      throw new Error(`Costco price extraction failed: ${error.message}`);
    }
  }

  async extractTitle() {
    try {
      const titleSelectors = [
        'h1[itemprop="name"]',
        '.product-name-container h1',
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

      return 'Costco Product';
    } catch (error) {
      return 'Costco Product';
    }
  }

  async extractAvailability() {
    try {
      // Check for out of stock indicators
      const outOfStockSelectors = [
        '.availability',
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
      const addToCartButton = await this.page.$('.add-to-cart');
      return !!addToCartButton;
    } catch (error) {
      return false;
    }
  }
}

module.exports = CostcoScraper;