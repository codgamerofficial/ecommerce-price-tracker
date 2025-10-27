const rateLimit = require('express-rate-limit');
const logger = require('../utils/logger');

// Rate limit handler with logging
const createRateLimitHandler = (type) => (req, res) => {
  logger.security(`Rate limit exceeded for ${type}`, {
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    url: req.url,
    method: req.method,
    userId: req.user ? req.user.id : null,
    correlationId: req.correlationId
  });

  res.status(429).json({
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: `Too many ${type} requests, please try again later.`,
      retryAfter: Math.ceil(res.get('Retry-After') / 1000) || 60
    }
  });
};

// General API rate limiter (100 requests per 15 minutes)
const apiLimiter = rateLimit({
  windowMs: (process.env.RATE_LIMIT_WINDOW || 15) * 60 * 1000,
  max: process.env.RATE_LIMIT_MAX || 100,
  handler: createRateLimitHandler('API'),
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.user && req.user.role === 'admin' // Skip for admins
});

// Authentication endpoints limiter (5 requests per 15 minutes)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  handler: createRateLimitHandler('authentication'),
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true, // Don't count successful logins
  skip: (req) => req.user // Skip if already authenticated
});

// Scraping endpoints limiter (30 requests per minute)
const scrapingLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  handler: createRateLimitHandler('scraping'),
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => !req.user || req.user.role !== 'admin' // Only apply to admin users
});

// User action limiter (50 requests per minute for user actions)
const userActionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 50,
  handler: createRateLimitHandler('user action'),
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => !req.user // Skip for unauthenticated users
});

// Price data endpoints limiter (300 requests per 15 minutes for better UX)
const priceDataLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  handler: createRateLimitHandler('price data'),
  standardHeaders: true,
  legacyHeaders: false
});

// Alert endpoints limiter (20 requests per minute)
const alertLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  handler: createRateLimitHandler('alert'),
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => !req.user // Skip for unauthenticated users
});

module.exports = {
  apiLimiter,
  authLimiter,
  scrapingLimiter,
  userActionLimiter,
  priceDataLimiter,
  alertLimiter
};