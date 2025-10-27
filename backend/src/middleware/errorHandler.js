const logger = require('../utils/logger');
const apmService = require('../services/apmService');
const { MongoError } = require('mongodb');
const errorMonitoringService = require('../services/errorMonitoringService');

// Custom error classes for better categorization
class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.code = 'VALIDATION_ERROR';
    this.statusCode = 400;
  }
}

class AuthenticationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AuthenticationError';
    this.code = 'UNAUTHORIZED';
    this.statusCode = 401;
  }
}

class ScrapingError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ScrapingError';
    this.code = 'SCRAPING_ERROR';
    this.statusCode = 502;
  }
}

class DatabaseError extends Error {
  constructor(message) {
    super(message);
    this.name = 'DatabaseError';
    this.code = 'DATABASE_ERROR';
    this.statusCode = 500;
  }
}

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  // Generate correlation ID if not present
  const correlationId = req.correlationId || require('crypto').randomUUID();

  // Log error with correlation ID
  logger.error('Error occurred:', {
    message: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    correlationId,
    userId: req.user ? req.user.id : null
  });

  // Track error for monitoring and alerting
  errorMonitoringService.trackError(err, req);

  // Track error in APM
  apmService.trackError(err, {
    url: req.url,
    method: req.method,
    userAgent: req.get('User-Agent'),
    ip: req.ip,
    correlationId,
    userId: req.user ? req.user.id : null
  });

  // Validation errors
  if (err instanceof ValidationError || err.name === 'ValidationError') {
    const message = err instanceof ValidationError ? err.message : Object.values(err.errors).map(val => val.message).join(', ');
    error = { message, code: 'VALIDATION_ERROR', statusCode: 400 };
  }

  // Authentication errors
  if (err instanceof AuthenticationError || err.name === 'JsonWebTokenError') {
    const message = err instanceof AuthenticationError ? err.message : 'Invalid token';
    error = { message, code: 'INVALID_TOKEN', statusCode: 401 };
  }

  if (err.name === 'TokenExpiredError') {
    const message = 'Token expired';
    error = { message, code: 'TOKEN_EXPIRED', statusCode: 401 };
  }

  if (err.code === 'UNAUTHORIZED') {
    error = { message: err.message || 'Unauthorized access', code: 'UNAUTHORIZED', statusCode: 401 };
  }

  // Database errors
  if (err instanceof DatabaseError || err.name === 'CastError') {
    const message = err instanceof DatabaseError ? err.message : 'Resource not found';
    error = { message, code: 'NOT_FOUND', statusCode: 404 };
  }

  if (err.code === 11000) {
    const message = 'Duplicate field value entered';
    error = { message, code: 'DUPLICATE_ERROR', statusCode: 409 };
  }

  if (err instanceof MongoError || err.name === 'MongoError' || err.name === 'MongoServerError') {
    const message = err instanceof DatabaseError ? err.message : 'Database operation failed';
    error = { message, code: 'DATABASE_ERROR', statusCode: 500 };
  }

  // Scraping errors
  if (err instanceof ScrapingError || err.code === 'SCRAPING_ERROR') {
    error = { message: err.message || 'Scraping operation failed', code: 'SCRAPING_ERROR', statusCode: 502 };
  }

  if (err.code === 'SCRAPER_NOT_FOUND') {
    error = { message: err.message || 'Scraper not available for this retailer', code: 'SCRAPER_NOT_FOUND', statusCode: 404 };
  }

  // Network errors
  if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
    const message = 'External service unavailable';
    error = { message, code: 'NETWORK_ERROR', statusCode: 503 };
  }

  // Rate limiting errors
  if (err.code === 'RATE_LIMIT_EXCEEDED') {
    error = { message: err.message || 'Rate limit exceeded', code: 'RATE_LIMIT_EXCEEDED', statusCode: 429 };
  }

  // File upload errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    const message = 'File too large';
    error = { message, code: 'FILE_TOO_LARGE', statusCode: 413 };
  }

  // Default server error
  if (!error.statusCode) {
    error.statusCode = 500;
    error.code = error.code || 'INTERNAL_SERVER_ERROR';
  }

  res.status(error.statusCode).json({
    success: false,
    error: {
      code: error.code,
      message: error.message || 'Server Error',
      correlationId,
      ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    }
  });
};

module.exports = {
  errorHandler,
  ValidationError,
  AuthenticationError,
  ScrapingError,
  DatabaseError
};