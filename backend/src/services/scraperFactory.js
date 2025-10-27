const AmazonScraper = require('./scrapers/amazonScraper');
const EbayScraper = require('./scrapers/ebayScraper');
const WalmartScraper = require('./scrapers/walmartScraper');
const BestBuyScraper = require('./scrapers/bestbuyScraper');
const TargetScraper = require('./scrapers/targetScraper');
const CostcoScraper = require('./scrapers/costcoScraper');
const HomeDepotScraper = require('./scrapers/homedepotScraper');
const LowesScraper = require('./scrapers/lowesScraper');
const NeweggScraper = require('./scrapers/neweggScraper');
const AliExpressScraper = require('./scrapers/aliexpressScraper');

class ScraperFactory {
  static createScraper(site) {
    const scrapers = {
      amazon: AmazonScraper,
      ebay: EbayScraper,
      walmart: WalmartScraper,
      bestbuy: BestBuyScraper,
      target: TargetScraper,
      costco: CostcoScraper,
      homedepot: HomeDepotScraper,
      lowes: LowesScraper,
      newegg: NeweggScraper,
      aliexpress: AliExpressScraper
    };

    const ScraperClass = scrapers[site.toLowerCase()];
    if (!ScraperClass) {
      throw new Error(`Unsupported site: ${site}`);
    }

    return new ScraperClass();
  }

  static getSupportedSites() {
    return [
      'amazon',
      'ebay',
      'walmart',
      'bestbuy',
      'target',
      'costco',
      'homedepot',
      'lowes',
      'newegg',
      'aliexpress'
    ];
  }
}

module.exports = ScraperFactory;