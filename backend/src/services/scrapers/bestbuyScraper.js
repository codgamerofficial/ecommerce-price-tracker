const BaseScraper = require('./baseScraper');

class BestBuyScraper extends BaseScraper {
  constructor() {
    const { sites } = require('../../config/scraping');
    super(sites.bestbuy);
  }

  async extractPrice() {
    try {
      await this.page.waitForSelector(this.siteConfig.waitForSelector, { timeout: 15000 });

      const priceSelectors = [
        '.priceView-hero-price span',
        '.sr-price[data-automation="product-price"]',
        '.priceView-customer-price span',
        '[data-automation="product-price"]',
        '.priceView-price span:first-child'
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

      throw new Error('Price not found on Best Buy page');
    } catch (error) {
      throw new Error(`Best Buy price extraction failed: ${error.message}`);
    }
  }

  async extractTitle() {
    try {
      const titleSelectors = [
        'h1[itemprop="name"]',
        '.heading-5.v-fw-regular',
        '[data-automation="product-title"]',
        '.sku-title'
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

      return 'Best Buy Product';
    } catch (error) {
      return 'Best Buy Product';
    }
  }

  async extractAvailability() {
    try {
      // Check for out of stock indicators
      const outOfStockSelectors = [
        '.fulfillment-add-to-cart-button',
        '.sold-out',
        '[data-automation="add-to-cart-unavailable"]'
      ];

      for (const selector of outOfStockSelectors) {
        try {
          const element = await this.page.$(selector);
          if (element) {
            const text = await this.page.evaluate(el => el.textContent.toLowerCase(), element);
            if (text.includes('sold out') || text.includes('unavailable')) {
              return false;
            }
          }
        } catch (error) {
          // Continue checking
        }
      }

      // Check for add to cart button
      const addToCartButton = await this.page.$('.add-to-cart-button:not(.sold-out)');
      return !!addToCartButton;
    } catch (error) {
      return false;
    }
  }
}

module.exports = BestBuyScraper;