const mongoose = require('mongoose');
const redis = require('redis');

class APMService {
  constructor() {
    this.errorMetrics = new Map();
    this.performanceMetrics = new Map();
    this.requestMetrics = new Map();
    this.customMetrics = new Map();
    this.metricRetentionPeriod = 24 * 60 * 60 * 1000; // 24 hours

    // Redis client for distributed metrics
    if (process.env.REDIS_URL) {
      this.redisClient = redis.createClient({ url: process.env.REDIS_URL });
      this.redisClient.connect().catch(console.error);
    }

    this.startMetricsCleanup();
  }

  // Error tracking
  trackError(error, context = {}) {
    const errorKey = `${error.name || 'Unknown'}:${error.message || 'No message'}`;
    const timestamp = Date.now();

    const errorData = {
      name: error.name,
      message: error.message,
      stack: error.stack,
      context,
      timestamp,
      url: context.url || 'unknown',
      userAgent: context.userAgent || 'unknown',
      userId: context.userId || 'anonymous'
    };

    // Store in memory
    if (!this.errorMetrics.has(errorKey)) {
      this.errorMetrics.set(errorKey, []);
    }
    this.errorMetrics.get(errorKey).push(errorData);

    // Store in Redis for distributed tracking
    if (this.redisClient) {
      this.redisClient.lPush(`apm:errors:${errorKey}`, JSON.stringify(errorData))
        .then(() => this.redisClient.expire(`apm:errors:${errorKey}`, 86400)) // 24 hours
        .catch(console.error);
    }

    // Keep only last 1000 errors per type
    const errors = this.errorMetrics.get(errorKey);
    if (errors.length > 1000) {
      errors.shift();
    }

    console.error('APM Error tracked:', {
      error: errorKey,
      context,
      timestamp: new Date(timestamp).toISOString()
    });
  }

  // Performance tracking
  trackPerformance(metricName, value, tags = {}) {
    const timestamp = Date.now();
    const metricKey = `${metricName}:${JSON.stringify(tags)}`;

    const metricData = {
      name: metricName,
      value,
      tags,
      timestamp
    };

    if (!this.performanceMetrics.has(metricKey)) {
      this.performanceMetrics.set(metricKey, []);
    }
    this.performanceMetrics.get(metricKey).push(metricData);

    // Keep only last 1000 metrics per type
    const metrics = this.performanceMetrics.get(metricKey);
    if (metrics.length > 1000) {
      metrics.shift();
    }

    // Store in Redis
    if (this.redisClient) {
      this.redisClient.lPush(`apm:perf:${metricKey}`, JSON.stringify(metricData))
        .then(() => this.redisClient.expire(`apm:perf:${metricKey}`, 3600)) // 1 hour
        .catch(console.error);
    }
  }

  // Request tracking middleware
  trackRequest(req, res, next) {
    const startTime = Date.now();
    const originalSend = res.send;

    res.send = function(data) {
      const duration = Date.now() - startTime;
      const statusCode = res.statusCode;

      // Track request metrics
      const requestData = {
        method: req.method,
        url: req.url,
        statusCode,
        duration,
        timestamp: startTime,
        userAgent: req.get('User-Agent') || 'unknown',
        ip: req.ip || req.connection.remoteAddress
      };

      const requestKey = `${req.method}:${req.url}`;
      if (!this.requestMetrics.has(requestKey)) {
        this.requestMetrics.set(requestKey, []);
      }
      this.requestMetrics.get(requestKey).push(requestData);

      // Keep only last 1000 requests per endpoint
      const requests = this.requestMetrics.get(requestKey);
      if (requests.length > 1000) {
        requests.shift();
      }

      // Track performance
      this.trackPerformance('http_request_duration', duration, {
        method: req.method,
        endpoint: req.url,
        status: statusCode
      });

      // Track errors for 5xx responses
      if (statusCode >= 500) {
        this.trackError(new Error(`HTTP ${statusCode} Error`), {
          method: req.method,
          url: req.url,
          statusCode,
          duration
        });
      }

      originalSend.call(this, data);
    }.bind(this);

    next();
  }

  // Custom metrics
  recordMetric(name, value, type = 'gauge', tags = {}) {
    const timestamp = Date.now();
    const metricKey = `${name}:${JSON.stringify(tags)}`;

    const metricData = {
      name,
      value,
      type,
      tags,
      timestamp
    };

    if (!this.customMetrics.has(metricKey)) {
      this.customMetrics.set(metricKey, []);
    }
    this.customMetrics.get(metricKey).push(metricData);

    // Keep only last 1000 metrics
    const metrics = this.customMetrics.get(metricKey);
    if (metrics.length > 1000) {
      metrics.shift();
    }

    // Store in Redis
    if (this.redisClient) {
      this.redisClient.lPush(`apm:custom:${metricKey}`, JSON.stringify(metricData))
        .then(() => this.redisClient.expire(`apm:custom:${metricKey}`, 3600))
        .catch(console.error);
    }
  }

  // Increment counter
  incrementCounter(name, tags = {}) {
    const currentValue = this.getCounterValue(name, tags) || 0;
    this.recordMetric(name, currentValue + 1, 'counter', tags);
  }

  // Get counter value
  getCounterValue(name, tags = {}) {
    const metricKey = `${name}:${JSON.stringify(tags)}`;
    const metrics = this.customMetrics.get(metricKey);
    if (!metrics || metrics.length === 0) return 0;

    // For counters, return the latest value
    return metrics[metrics.length - 1].value;
  }

  // Get metrics summary
  getMetricsSummary() {
    const summary = {
      timestamp: Date.now(),
      errors: {
        total: Array.from(this.errorMetrics.values()).reduce((sum, errors) => sum + errors.length, 0),
        by_type: Object.fromEntries(
          Array.from(this.errorMetrics.entries()).map(([key, errors]) => [key, errors.length])
        )
      },
      performance: {
        total_metrics: Array.from(this.performanceMetrics.values()).reduce((sum, metrics) => sum + metrics.length, 0),
        avg_response_time: this.calculateAverageResponseTime()
      },
      requests: {
        total: Array.from(this.requestMetrics.values()).reduce((sum, requests) => sum + requests.length, 0),
        by_endpoint: Object.fromEntries(
          Array.from(this.requestMetrics.entries()).map(([key, requests]) => [key, requests.length])
        ),
        error_rate: this.calculateErrorRate()
      },
      custom_metrics: Array.from(this.customMetrics.keys()).length
    };

    return summary;
  }

  calculateAverageResponseTime() {
    const allRequests = Array.from(this.requestMetrics.values()).flat();
    if (allRequests.length === 0) return 0;

    const totalDuration = allRequests.reduce((sum, req) => sum + req.duration, 0);
    return Math.round(totalDuration / allRequests.length);
  }

  calculateErrorRate() {
    const allRequests = Array.from(this.requestMetrics.values()).flat();
    if (allRequests.length === 0) return 0;

    const errorRequests = allRequests.filter(req => req.statusCode >= 400);
    return Math.round((errorRequests.length / allRequests.length) * 100 * 100) / 100; // percentage with 2 decimals
  }

  // Get detailed metrics for monitoring
  async getDetailedMetrics() {
    const summary = this.getMetricsSummary();

    // Add recent errors (last 10)
    summary.recent_errors = Array.from(this.errorMetrics.values())
      .flat()
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 10);

    // Add performance percentiles
    summary.performance.percentiles = this.calculatePercentiles();

    // Add distributed metrics from Redis
    if (this.redisClient) {
      try {
        const keys = await this.redisClient.keys('apm:*');
        const distributedData = {};

        for (const key of keys) {
          const length = await this.redisClient.lLen(key);
          distributedData[key] = length;
        }

        summary.distributed = distributedData;
      } catch (error) {
        console.error('Failed to get distributed metrics:', error);
      }
    }

    return summary;
  }

  calculatePercentiles() {
    const allRequests = Array.from(this.requestMetrics.values()).flat();
    if (allRequests.length === 0) return {};

    const durations = allRequests.map(req => req.duration).sort((a, b) => a - b);

    return {
      p50: this.getPercentile(durations, 50),
      p95: this.getPercentile(durations, 95),
      p99: this.getPercentile(durations, 99)
    };
  }

  getPercentile(sortedArray, percentile) {
    const index = (percentile / 100) * (sortedArray.length - 1);
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    const weight = index % 1;

    if (upper >= sortedArray.length) return sortedArray[sortedArray.length - 1];
    return sortedArray[lower] * (1 - weight) + sortedArray[upper] * weight;
  }

  // Cleanup old metrics
  startMetricsCleanup() {
    setInterval(() => {
      const cutoffTime = Date.now() - this.metricRetentionPeriod;

      // Cleanup error metrics
      for (const [key, errors] of this.errorMetrics) {
        const filtered = errors.filter(error => error.timestamp > cutoffTime);
        if (filtered.length === 0) {
          this.errorMetrics.delete(key);
        } else {
          this.errorMetrics.set(key, filtered);
        }
      }

      // Cleanup performance metrics
      for (const [key, metrics] of this.performanceMetrics) {
        const filtered = metrics.filter(metric => metric.timestamp > cutoffTime);
        if (filtered.length === 0) {
          this.performanceMetrics.delete(key);
        } else {
          this.performanceMetrics.set(key, filtered);
        }
      }

      // Cleanup request metrics
      for (const [key, requests] of this.requestMetrics) {
        const filtered = requests.filter(request => request.timestamp > cutoffTime);
        if (filtered.length === 0) {
          this.requestMetrics.delete(key);
        } else {
          this.requestMetrics.set(key, filtered);
        }
      }

      // Cleanup custom metrics
      for (const [key, metrics] of this.customMetrics) {
        const filtered = metrics.filter(metric => metric.timestamp > cutoffTime);
        if (filtered.length === 0) {
          this.customMetrics.delete(key);
        } else {
          this.customMetrics.set(key, filtered);
        }
      }

    }, 60 * 60 * 1000); // Run cleanup every hour
  }
}

module.exports = new APMService();