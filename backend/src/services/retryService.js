const logger = require('../utils/logger');

// Retry service for handling transient failures
class RetryService {
  constructor(options = {}) {
    this.maxRetries = options.maxRetries || 3;
    this.baseDelay = options.baseDelay || 1000; // 1 second
    this.maxDelay = options.maxDelay || 30000; // 30 seconds
    this.backoffFactor = options.backoffFactor || 2;
    this.retryableErrors = options.retryableErrors || [
      'ECONNREFUSED',
      'ENOTFOUND',
      'ETIMEDOUT',
      'ECONNRESET',
      'EPIPE',
      'MongoNetworkError',
      'MongoTimeoutError'
    ];
  }

  // Execute function with retry logic
  async executeWithRetry(operation, context = {}) {
    let lastError;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        const result = await operation();
        if (attempt > 0) {
          logger.info('Operation succeeded after retry', {
            attempt,
            maxRetries: this.maxRetries,
            ...context
          });
        }
        return result;
      } catch (error) {
        lastError = error;

        if (!this.isRetryableError(error) || attempt === this.maxRetries) {
          logger.error('Operation failed permanently', {
            attempt,
            maxRetries: this.maxRetries,
            error: error.message,
            ...context
          });
          throw error;
        }

        const delay = this.calculateDelay(attempt);
        logger.warn('Operation failed, retrying', {
          attempt,
          maxRetries: this.maxRetries,
          delay,
          error: error.message,
          ...context
        });

        await this.sleep(delay);
      }
    }

    throw lastError;
  }

  // Check if error is retryable
  isRetryableError(error) {
    const errorCode = error.code || error.name;
    return this.retryableErrors.some(retryableError =>
      errorCode.includes(retryableError) ||
      error.message.includes(retryableError)
    );
  }

  // Calculate delay with exponential backoff and jitter
  calculateDelay(attempt) {
    const exponentialDelay = this.baseDelay * Math.pow(this.backoffFactor, attempt);
    const delay = Math.min(exponentialDelay, this.maxDelay);
    // Add jitter to prevent thundering herd
    const jitter = Math.random() * 0.1 * delay;
    return Math.floor(delay + jitter);
  }

  // Sleep utility
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  // Specialized retry for database operations
  async executeDatabaseOperation(operation, context = {}) {
    return this.executeWithRetry(operation, {
      operation: 'database',
      ...context
    });
  }

  // Specialized retry for scraping operations
  async executeScrapingOperation(operation, context = {}) {
    return this.executeWithRetry(operation, {
      operation: 'scraping',
      ...context
    });
  }

  // Specialized retry for external API calls
  async executeApiCall(operation, context = {}) {
    return this.executeWithRetry(operation, {
      operation: 'api_call',
      ...context
    });
  }

  // Circuit breaker pattern for repeated failures
  async executeWithCircuitBreaker(operation, circuitKey, context = {}) {
    const failureKey = `circuit_${circuitKey}`;
    const failureCount = parseInt(await this.getCache(failureKey)) || 0;
    const threshold = 5; // Open circuit after 5 failures
    const timeout = 60000; // 1 minute timeout

    if (failureCount >= threshold) {
      const lastFailureTime = parseInt(await this.getCache(`${failureKey}_time`)) || 0;
      if (Date.now() - lastFailureTime < timeout) {
        throw new Error(`Circuit breaker open for ${circuitKey}`);
      } else {
        // Reset circuit breaker
        await this.setCache(failureKey, '0');
      }
    }

    try {
      const result = await operation();
      // Reset failure count on success
      await this.setCache(failureKey, '0');
      return result;
    } catch (error) {
      await this.setCache(failureKey, (failureCount + 1).toString());
      await this.setCache(`${failureKey}_time`, Date.now().toString());
      throw error;
    }
  }

  // Simple in-memory cache for circuit breaker (in production, use Redis)
  async getCache(key) {
    // In production, replace with Redis or similar
    return this.cache ? this.cache[key] : null;
  }

  async setCache(key, value) {
    if (!this.cache) this.cache = {};
    this.cache[key] = value;
  }
}

module.exports = new RetryService();