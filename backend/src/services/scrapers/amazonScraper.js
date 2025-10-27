const BaseScraper = require('./baseScraper');

class AmazonScraper extends BaseScraper {
  constructor() {
    const { sites } = require('../../config/scraping');
    super(sites.amazon);
  }

  async extractPrice() {
    try {
      // Wait for price to load
      await this.page.waitForSelector(this.siteConfig.waitForSelector, { timeout: 15000 });

      // Try multiple price selectors for Amazon
      const priceSelectors = [
        '.a-price .a-offscreen',
        '.a-color-price',
        '#priceblock_ourprice',
        '#priceblock_dealprice',
        '#priceblock_saleprice',
        '.a-price-whole',
        '[data-cy="price-recipe"] .a-price .a-offscreen'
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

      throw new Error('Price not found on Amazon page');
    } catch (error) {
      throw new Error(`Amazon price extraction failed: ${error.message}`);
    }
  }

  async extractTitle() {
    try {
      const titleSelectors = [
        '#productTitle',
        '.product-title-word-break',
        'h1[id*="title"]',
        '[data-cy="title-recipe"] h1'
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

      return 'Amazon Product';
    } catch (error) {
      return 'Amazon Product';
    }
  }

  async extractAvailability() {
    try {
      // Check for out of stock indicators
      const outOfStockSelectors = [
        '#availability .a-color-price',
        '#outOfStock',
        '.a-color-state'
      ];

      for (const selector of outOfStockSelectors) {
        try {
          const element = await this.page.$(selector);
          if (element) {
            const text = await this.page.evaluate(el => el.textContent.toLowerCase(), element);
            if (text.includes('currently unavailable') || text.includes('out of stock')) {
              return false;
            }
          }
        } catch (error) {
          // Continue checking
        }
      }

      // Check for add to cart button
      const addToCartButton = await this.page.$('#add-to-cart-button');
      return !!addToCartButton;
    } catch (error) {
      return false;
    }
  }
}

module.exports = AmazonScraper;