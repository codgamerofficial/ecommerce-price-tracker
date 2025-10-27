const express = require('express');
const {
  getPrices,
  getPriceHistory,
  getCurrentPrice,
  getPriceHistoryRange
} = require('../controllers/priceController');
const { authenticateToken } = require('../middleware/auth');
const { priceDataLimiter } = require('../middleware/rateLimit');
const { validatePriceQuery } = require('../utils/validators');

const router = express.Router();

// All routes require authentication
router.use(authenticateToken);
router.use(priceDataLimiter);

// Price routes
router.get('/', validatePriceQuery, getPrices);
router.get('/history', getPriceHistoryRange);
router.get('/:productId', getPriceHistory);
router.get('/:productId/current', getCurrentPrice);

module.exports = router;