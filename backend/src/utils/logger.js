const winston = require('winston');
const path = require('path');
const mongoose = require('mongoose');

// Create logs directory if it doesn't exist
const fs = require('fs');
const logDir = path.join(__dirname, '..', 'logs');
if (!fs.existsSync(logDir)) {
  fs.mkdirSync(logDir, { recursive: true });
}

// Database log model for persistent storage
const LogSchema = new mongoose.Schema({
  timestamp: { type: Date, default: Date.now },
  level: { type: String, required: true },
  message: { type: String, required: true },
  meta: { type: mongoose.Schema.Types.Mixed },
  correlationId: { type: String },
  userId: { type: String },
  component: { type: String },
  type: { type: String }
});

const Log = mongoose.model('Log', LogSchema);

// Custom database transport for Winston
class DatabaseTransport extends winston.Transport {
  constructor(opts) {
    super(opts);
  }

  log(info, callback) {
    setImmediate(() => {
      this.emit('logged', info);
    });

    // Only log errors and warnings to database for performance
    if (info.level === 'error' || info.level === 'warn') {
      const logEntry = new Log({
        level: info.level,
        message: info.message,
        meta: info,
        correlationId: info.correlationId,
        userId: info.userId,
        component: info.component,
        type: info.type
      });

      logEntry.save().catch(err => {
        console.error('Failed to save log to database:', err);
      });
    }

    callback();
  }
}

// Define log format with request tracking
const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

// Enhanced error logging with context
const errorLogger = winston.createLogger({
  level: 'error',
  format: logFormat,
  defaultMeta: { service: 'price-tracker-backend', type: 'error' },
  transports: [
    new winston.transports.File({
      filename: path.join(logDir, 'errors.log'),
      maxsize: 10485760, // 10MB
      maxFiles: 10,
    }),
    new DatabaseTransport(),
  ],
});

// Scraping-specific logger
const scrapingLogger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: logFormat,
  defaultMeta: { service: 'price-tracker-backend', component: 'scraping' },
  transports: [
    new winston.transports.File({
      filename: path.join(logDir, 'scraping.log'),
      maxsize: 10485760, // 10MB
      maxFiles: 10,
    }),
  ],
});

// General application logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: logFormat,
  defaultMeta: { service: 'price-tracker-backend' },
  transports: [
    new winston.transports.File({
      filename: path.join(logDir, 'app.log'),
      maxsize: 10485760, // 10MB
      maxFiles: 10,
    }),
    new DatabaseTransport(),
  ],
});

// Console logging for development
if (process.env.NODE_ENV !== 'production') {
  const consoleFormat = winston.format.combine(
    winston.format.colorize(),
    winston.format.timestamp({ format: 'HH:mm:ss' }),
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
      const metaStr = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
      return `${timestamp} ${level}: ${message}${metaStr}`;
    })
  );

  logger.add(new winston.transports.Console({ format: consoleFormat }));
  scrapingLogger.add(new winston.transports.Console({ format: consoleFormat }));
  errorLogger.add(new winston.transports.Console({ format: consoleFormat }));
}

// Enhanced logging methods
logger.scraping = (message, meta = {}) => {
  scrapingLogger.info(message, { ...meta, component: 'scraping' });
};

logger.scrapingError = (message, error, meta = {}) => {
  scrapingLogger.error(message, { error: error.message, stack: error.stack, ...meta, component: 'scraping' });
  errorLogger.error(message, { error: error.message, stack: error.stack, ...meta, component: 'scraping' });
};

logger.performance = (operation, duration, meta = {}) => {
  logger.info(`Performance: ${operation}`, { duration, ...meta, component: 'performance' });
};

logger.security = (message, meta = {}) => {
  logger.warn(`Security: ${message}`, { ...meta, level: 'security', component: 'security' });
};

logger.userAction = (action, userId, meta = {}) => {
  logger.info(`User Action: ${action}`, { userId, action, ...meta, component: 'user' });
};

logger.systemEvent = (event, meta = {}) => {
  logger.info(`System Event: ${event}`, { event, ...meta, component: 'system' });
};

logger.request = (req, res, meta = {}) => {
  const correlationId = req.correlationId || require('crypto').randomUUID();
  logger.info('HTTP Request', {
    method: req.method,
    url: req.url,
    statusCode: res.statusCode,
    responseTime: meta.responseTime,
    userId: req.user ? req.user.id : null,
    ip: req.ip,
    userAgent: req.get('User-Agent'),
    correlationId,
    ...meta,
    component: 'http'
  });
};

module.exports = {
  logger,
  Log,
  DatabaseTransport
};