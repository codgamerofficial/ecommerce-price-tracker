const { randomUUID } = require('crypto');

// Middleware to add correlation ID to requests
const correlationIdMiddleware = (req, res, next) => {
  // Check for existing correlation ID in headers
  req.correlationId = req.headers['x-correlation-id'] ||
                     req.headers['x-request-id'] ||
                     randomUUID();

  // Add correlation ID to response headers
  res.set('x-correlation-id', req.correlationId);

  next();
};

module.exports = correlationIdMiddleware;