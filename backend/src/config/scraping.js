module.exports = {
  interval: parseInt(process.env.SCRAPING_INTERVAL) || 15, // minutes
  maxConcurrentScrapes: parseInt(process.env.MAX_CONCURRENT_SCRAPES) || 5,
  requestTimeout: parseInt(process.env.REQUEST_TIMEOUT) || 30000, // ms
  retryAttempts: parseInt(process.env.RETRY_ATTEMPTS) || 3,
  retryDelay: parseInt(process.env.RETRY_DELAY) || 5000, // ms
  rateLimitDelay: parseInt(process.env.RATE_LIMIT_DELAY) || 2000, // ms between requests
  userAgents: [
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
    'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
  ],
  proxies: process.env.PROXIES ? process.env.PROXIES.split(',') : [],
  sites: {
    amazon: {
      baseUrl: 'https://www.amazon.com',
      selectors: {
        price: ['.a-price .a-offscreen', '.a-color-price', '#priceblock_ourprice', '#priceblock_dealprice'],
        title: ['#productTitle', '.product-title-word-break'],
        availability: ['#availability', '.a-section .a-spacing-none .a-size-medium'],
        image: ['#landingImage', '#imgBlkFront']
      },
      waitForSelector: '.a-price .a-offscreen',
      antiDetectionDelay: 2000
    },
    ebay: {
      baseUrl: 'https://www.ebay.com',
      selectors: {
        price: ['.notranslate', '.u-flL .notranslate', '#prcIsum'],
        title: ['#itemTitle', 'h1[id*="title"]'],
        availability: ['.u-flL .condText', '.u-flL .notranslate'],
        image: ['#icThumbs img', '#icImg']
      },
      waitForSelector: '.notranslate',
      antiDetectionDelay: 1500
    },
    walmart: {
      baseUrl: 'https://www.walmart.com',
      selectors: {
        price: ['.price-characteristic', '[data-automation-id="product-price"] .price-characteristic', '.price-group'],
        title: ['h1[itemprop="name"]', '[data-automation-id="product-title"]'],
        availability: ['[data-automation-id="product-availability"]', '.prod-ProductCTA--primary'],
        image: ['.prod-hero-image-image', '[data-automation-id="product-image"] img']
      },
      waitForSelector: '.price-characteristic',
      antiDetectionDelay: 1800
    },
    bestbuy: {
      baseUrl: 'https://www.bestbuy.com',
      selectors: {
        price: ['.priceView-hero-price span', '.sr-price[data-automation="product-price"]', '.priceView-customer-price span'],
        title: ['h1[itemprop="name"]', '.heading-5.v-fw-regular'],
        availability: ['.fulfillment-add-to-cart-button', '.add-to-cart-button'],
        image: ['.primary-image', '[data-automation="product-image"] img']
      },
      waitForSelector: '.priceView-hero-price span',
      antiDetectionDelay: 2200
    },
    target: {
      baseUrl: 'https://www.target.com',
      selectors: {
        price: ['[data-test="product-price"]', '.h-text-bs .h-text-bs', '[data-test="product-regular-price"]'],
        title: ['h1[data-test="product-title"]', '[data-test="product-title"]'],
        availability: ['[data-test="shipping-info"]', '[data-test="fulfillment-options"]'],
        image: ['[data-test="product-image"] img', '.slideDeckPicture img']
      },
      waitForSelector: '[data-test="product-price"]',
      antiDetectionDelay: 1600
    },
    costco: {
      baseUrl: 'https://www.costco.com',
      selectors: {
        price: ['.price', '.your-price .price', '.member-price .price'],
        title: ['h1[itemprop="name"]', '.product-name-container h1'],
        availability: ['.availability', '.add-to-cart'],
        image: ['.product-image img', '#productImage']
      },
      waitForSelector: '.price',
      antiDetectionDelay: 2500
    },
    homedepot: {
      baseUrl: 'https://www.homedepot.com',
      selectors: {
        price: ['.price-format__large', '[data-testid="price-format-large"]', '.price'],
        title: ['h1[data-automation="product-title"]', '#product-title'],
        availability: ['[data-testid="add-to-cart"]', '.add-to-cart'],
        image: ['.media-gallery__thumbnail img', '#mainImage']
      },
      waitForSelector: '.price-format__large',
      antiDetectionDelay: 2000
    },
    lowes: {
      baseUrl: 'https://www.lowes.com',
      selectors: {
        price: ['.item-price-dollar', '.price-main', '[data-selector="pricing"] .price-main'],
        title: ['h1[itemprop="name"]', '.pdp-header-title'],
        availability: ['.add-to-cart', '[data-selector="add-to-cart-button"]'],
        image: ['.pdp-hero-image img', '#mainImage']
      },
      waitForSelector: '.item-price-dollar',
      antiDetectionDelay: 1900
    },
    newegg: {
      baseUrl: 'https://www.newegg.com',
      selectors: {
        price: ['.price-current', '.price-current-label', '[itemprop="price"]'],
        title: ['h1[itemprop="name"]', '.product-title'],
        availability: ['.product-inventory', '.add-to-cart'],
        image: ['.product-view-img-original', '#mainSlide img']
      },
      waitForSelector: '.price-current',
      antiDetectionDelay: 1700
    },
    aliexpress: {
      baseUrl: 'https://www.aliexpress.com',
      selectors: {
        price: ['.product-price-value', '.uniform-banner-box-price', '[itemprop="price"]'],
        title: ['h1[itemprop="name"]', '.product-title-text'],
        availability: ['.product-action', '.add-to-cart'],
        image: ['.magnifier-image', '.gallery img']
      },
      waitForSelector: '.product-price-value',
      antiDetectionDelay: 3000
    }
  }
};