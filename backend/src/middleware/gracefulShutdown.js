const { logger } = require('../utils/logger');

// Graceful shutdown middleware
class GracefulShutdown {
  constructor() {
    this.isShuttingDown = false;
    this.connections = new Set();
    this.shutdownTimeout = 30000; // 30 seconds
  }

  // Middleware to track active connections
  trackConnection(req, res, next) {
    if (this.isShuttingDown) {
      res.set('Connection', 'close');
      res.status(503).json({
        success: false,
        error: {
          code: 'SERVICE_UNAVAILABLE',
          message: 'Server is shutting down'
        }
      });
      return;
    }

    this.connections.add(res);
    res.on('close', () => {
      this.connections.delete(res);
    });

    next();
  }

  // Initiate graceful shutdown
  async shutdown(signal) {
    if (this.isShuttingDown) return;
    this.isShuttingDown = true;

    logger.systemEvent('shutdown_initiated', { signal });

    // Stop accepting new connections
    this.isShuttingDown = true;

    // Wait for existing connections to complete
    const shutdownPromise = new Promise((resolve) => {
      const checkConnections = () => {
        if (this.connections.size === 0) {
          resolve();
        } else {
          setTimeout(checkConnections, 1000);
        }
      };

      // Force shutdown after timeout
      setTimeout(() => {
        logger.systemEvent('shutdown_forced', {
          remainingConnections: this.connections.size,
          timeout: this.shutdownTimeout
        });
        resolve();
      }, this.shutdownTimeout);

      checkConnections();
    });

    return shutdownPromise;
  }

  // Health check that considers shutdown state
  healthCheck() {
    return {
      status: this.isShuttingDown ? 'shutting_down' : 'healthy',
      uptime: process.uptime(),
      connections: this.connections.size,
      memory: process.memoryUsage(),
      timestamp: new Date().toISOString()
    };
  }
}

const gracefulShutdown = new GracefulShutdown();

// Handle shutdown signals
process.on('SIGTERM', () => {
  logger.systemEvent('received_sigterm');
  gracefulShutdown.shutdown('SIGTERM').then(() => {
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  logger.systemEvent('received_sigint');
  gracefulShutdown.shutdown('SIGINT').then(() => {
    process.exit(0);
  });
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', {
    message: error.message,
    stack: error.stack,
    component: 'system'
  });
  gracefulShutdown.shutdown('uncaughtException').then(() => {
    process.exit(1);
  });
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection:', {
    reason: reason.toString(),
    promise: promise.toString(),
    component: 'system'
  });
  // Don't exit for unhandled rejections, just log them
});

module.exports = gracefulShutdown;