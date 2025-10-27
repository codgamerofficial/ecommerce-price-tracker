require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/database');
const { scheduleScraping } = require('./services/scrapingService');
const AlertProcessor = require('./services/alertProcessor');
const DataRetentionService = require('./services/dataRetentionService');
const DataQualityMonitor = require('./services/dataQualityMonitor');
const { logger } = require('./utils/logger');

const PORT = process.env.PORT || 5000;

// Connect to database
connectDB();

// Schedule scraping jobs
scheduleScraping();

// Schedule data retention cleanup (daily at 2 AM)
const cron = require('node-cron');
cron.schedule('0 2 * * *', async () => {
  try {
    logger.info('Running scheduled data retention cleanup');
    await DataRetentionService.performDataRetentionCleanup();
  } catch (error) {
    logger.error('Scheduled data retention cleanup failed:', error);
  }
});

// Start server
const server = app.listen(PORT, () => {
  logger.info(`Server running in ${process.env.NODE_ENV} mode on port ${PORT}`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err, promise) => {
  logger.systemEvent('unhandled_rejection', {
    reason: err.message,
    promise: promise.toString()
  });
  // Close server & exit process
  server.close(() => {
    process.exit(1);
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (err) => {
  logger.systemEvent('uncaught_exception', {
    message: err.message,
    stack: err.stack
  });
  process.exit(1);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received. Shutting down gracefully...');
  server.close(() => {
    logger.info('Process terminated');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.info('SIGINT received. Shutting down gracefully...');
  server.close(() => {
    logger.info('Process terminated');
    process.exit(0);
  });
});

module.exports = server;