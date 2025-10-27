const Price = require('../models/Price');
const logger = require('../utils/logger');
const cacheService = require('../services/cacheService');

// @desc    Get current prices with filtering
// @route   GET /api/prices
// @access  Private
const getPrices = async (req, res) => {
  try {
    const {
      site,
      category,
      minPrice,
      maxPrice,
      sort = '-timestamp',
      limit = 50,
      offset = 0
    } = req.query;

    // Create cache key
    const cacheKey = `prices:${JSON.stringify({ site, category, minPrice, maxPrice, sort, limit, offset })}`;

    // Try to get from cache first
    const cachedResult = await cacheService.get(cacheKey);
    if (cachedResult) {
      return res.json(cachedResult);
    }

    // Build filter object
    const filter = {};

    if (site) filter.site = site;
    if (category) filter['metadata.category'] = category;
    if (minPrice || maxPrice) {
      filter.currentPrice = {};
      if (minPrice) filter.currentPrice.$gte = parseFloat(minPrice);
      if (maxPrice) filter.currentPrice.$lte = parseFloat(maxPrice);
    }

    // Get latest price for each product with optimized aggregation
    const prices = await Price.aggregate([
      { $match: filter },
      { $sort: { timestamp: -1 } },
      {
        $group: {
          _id: { productId: '$productId', site: '$site' },
          doc: { $first: '$$ROOT' }
        }
      },
      { $replaceRoot: { newRoot: '$doc' } },
      { $sort: { [sort.replace('-', '')]: sort.startsWith('-') ? -1 : 1 } },
      { $skip: parseInt(offset) },
      { $limit: parseInt(limit) }
    ]);

    // Get total count with optimized query
    const total = await Price.aggregate([
      { $match: filter },
      { $sort: { timestamp: -1 } },
      {
        $group: {
          _id: { productId: '$productId', site: '$site' }
        }
      },
      { $count: 'total' }
    ]);

    const result = {
      success: true,
      data: prices,
      pagination: {
        page: Math.floor(parseInt(offset) / parseInt(limit)) + 1,
        limit: parseInt(limit),
        total: total[0]?.total || 0,
        offset: parseInt(offset)
      }
    };

    // Cache the result for 5 minutes
    await cacheService.set(cacheKey, result, 300);

    res.json(result);
  } catch (error) {
    logger.error('Get prices error:', error);
    throw error;
  }
};

// @desc    Get price history for a product
// @route   GET /api/prices/:productId
// @access  Private
const getPriceHistory = async (req, res) => {
  try {
    const { productId } = req.params;
    const { startDate, endDate, site } = req.query;

    const filter = { productId };
    if (site) filter.site = site;
    if (startDate || endDate) {
      filter.timestamp = {};
      if (startDate) filter.timestamp.$gte = new Date(startDate);
      if (endDate) filter.timestamp.$lte = new Date(endDate);
    }

    const prices = await Price.find(filter)
      .sort({ timestamp: -1 })
      .limit(1000); // Limit to prevent excessive data

    res.json({
      success: true,
      data: prices
    });
  } catch (error) {
    logger.error('Get price history error:', error);
    throw error;
  }
};

// @desc    Get current price for a product
// @route   GET /api/prices/:productId/current
// @access  Private
const getCurrentPrice = async (req, res) => {
  try {
    const { productId } = req.params;

    const price = await Price.findOne({ productId })
      .sort({ timestamp: -1 });

    if (!price) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'PRICE_NOT_FOUND',
          message: 'No price data found for this product'
        }
      });
    }

    res.json({
      success: true,
      data: price
    });
  } catch (error) {
    logger.error('Get current price error:', error);
    throw error;
  }
};

// @desc    Get price history with date range
// @route   GET /api/prices/history
// @access  Private
const getPriceHistoryRange = async (req, res) => {
  try {
    const { startDate, endDate, productId, site } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_DATES',
          message: 'startDate and endDate are required'
        }
      });
    }

    const filter = {
      timestamp: {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      }
    };

    if (productId) filter.productId = productId;
    if (site) filter.site = site;

    const prices = await Price.find(filter)
      .sort({ timestamp: -1 })
      .limit(5000); // Reasonable limit for historical data

    res.json({
      success: true,
      data: prices
    });
  } catch (error) {
    logger.error('Get price history range error:', error);
    throw error;
  }
};

module.exports = {
  getPrices,
  getPriceHistory,
  getCurrentPrice,
  getPriceHistoryRange
};