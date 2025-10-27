const express = require('express');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');

// Import services
const apmService = require('./services/apmService');

// Import middleware
const corsMiddleware = require('./middleware/cors');
const { errorHandler } = require('./middleware/errorHandler');
const { apiLimiter } = require('./middleware/rateLimit');
const correlationIdMiddleware = require('./middleware/correlationId');
const requestLogger = require('./middleware/requestLogger');
const gracefulShutdown = require('./middleware/gracefulShutdown');

// Import routes
const authRoutes = require('./routes/auth');
const priceRoutes = require('./routes/prices');
const alertRoutes = require('./routes/alerts');
const userRoutes = require('./routes/users');
const notificationRoutes = require('./routes/notifications');
const privacyRoutes = require('./routes/privacy');
const adminRoutes = require('./routes/admin');
const healthRoutes = require('./routes/health');

// Create Express app
const app = express();

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

// Correlation ID middleware (must be early)
app.use(correlationIdMiddleware);

// Request logging middleware
app.use(requestLogger);

// Graceful shutdown tracking
app.use(gracefulShutdown.trackConnection.bind(gracefulShutdown));

// CORS middleware
app.use(corsMiddleware);

// Compression middleware
app.use(compression());

// Logging middleware
if (process.env.NODE_ENV === 'development') {
  app.use(morgan('dev'));
} else {
  app.use(morgan('combined'));
}

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Security monitoring middleware
const securityMonitor = require('./services/securityMonitor');
app.use(securityMonitor.securityMiddleware());

// APM request tracking middleware
app.use(apmService.trackRequest.bind(apmService));

// Auto-scaler request recording
const autoScaler = require('./services/autoScaler');
app.use((req, res, next) => {
  autoScaler.recordRequest();
  next();
});

// Rate limiting
app.use('/api/', apiLimiter);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Server is healthy',
    timestamp: new Date().toISOString(),
    environment: process.env.NODE_ENV
  });
});

// Health and monitoring routes
app.use('/health', healthRoutes);
app.use('/api/health', healthRoutes);

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/prices', priceRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/users', userRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/privacy', privacyRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.originalUrl} not found`
    }
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

module.exports = app;