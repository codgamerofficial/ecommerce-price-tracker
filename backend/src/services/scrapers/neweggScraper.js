const BaseScraper = require('./baseScraper');

class NeweggScraper extends BaseScraper {
  constructor() {
    const { sites } = require('../../config/scraping');
    super(sites.newegg);
  }

  async extractPrice() {
    try {
      await this.page.waitForSelector(this.siteConfig.waitForSelector, { timeout: 15000 });

      const priceSelectors = [
        '.price-current',
        '.price-current-label',
        '[itemprop="price"]',
        '.price',
        '.price-current strong'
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

      throw new Error('Price not found on Newegg page');
    } catch (error) {
      throw new Error(`Newegg price extraction failed: ${error.message}`);
    }
  }

  async extractTitle() {
    try {
      const titleSelectors = [
        'h1[itemprop="name"]',
        '.product-title',
        '.product-name',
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

      return 'Newegg Product';
    } catch (error) {
      return 'Newegg Product';
    }
  }

  async extractAvailability() {
    try {
      // Check for out of stock indicators
      const outOfStockSelectors = [
        '.product-inventory',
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

module.exports = NeweggScraper;