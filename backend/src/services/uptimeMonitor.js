const mongoose = require('mongoose');
const redis = require('redis');
const { logger } = require('../utils/logger');

class UptimeMonitor {
  constructor() {
    this.uptimeHistory = [];
    this.downtimeHistory = [];
    this.lastHealthCheck = Date.now();
    this.consecutiveFailures = 0;
    this.maxConsecutiveFailures = 3;
    this.healthCheckInterval = 30000; // 30 seconds
    this.uptimeThreshold = 99; // 99% uptime requirement

    // Redis client for distributed monitoring
    if (process.env.REDIS_URL) {
      this.redisClient = redis.createClient({ url: process.env.REDIS_URL });
      this.redisClient.connect().catch(console.error);
    }

    this.startMonitoring();
  }

  async performHealthCheck() {
    const timestamp = Date.now();
    const healthStatus = {
      timestamp,
      services: {},
      overall: 'healthy'
    };

    try {
      // Check database connection
      if (mongoose.connection.readyState === 1) {
        healthStatus.services.database = 'healthy';
      } else {
        healthStatus.services.database = 'unhealthy';
        healthStatus.overall = 'unhealthy';
      }

      // Check Redis connection
      if (this.redisClient) {
        try {
          await this.redisClient.ping();
          healthStatus.services.redis = 'healthy';
        } catch (redisError) {
          healthStatus.services.redis = 'unhealthy';
          healthStatus.overall = 'unhealthy';
        }
      }

      // Check memory usage
      const memUsage = process.memoryUsage();
      const memoryUsagePercent = (memUsage.heapUsed / memUsage.heapTotal) * 100;
      healthStatus.services.memory = {
        usage: memoryUsagePercent,
        status: memoryUsagePercent > 90 ? 'critical' : memoryUsagePercent > 80 ? 'warning' : 'healthy'
      };

      if (healthStatus.services.memory.status === 'critical') {
        healthStatus.overall = 'unhealthy';
      }

      // Update consecutive failures
      if (healthStatus.overall === 'healthy') {
        this.consecutiveFailures = 0;
        this.uptimeHistory.push({ timestamp, status: 'up' });

        // Send recovery alert if we just recovered from failures
        if (this.consecutiveFailures > 0) {
          logger.systemEvent('service_recovered', {
            previous_failures: this.consecutiveFailures,
            recovery_time: new Date(timestamp).toISOString()
          });
        }
      } else {
        this.consecutiveFailures++;
        this.downtimeHistory.push({ timestamp, status: 'down', reason: healthStatus.services });

        // Send alert for service down
        if (this.consecutiveFailures >= this.maxConsecutiveFailures) {
          logger.systemEvent('service_down', {
            service: 'Backend API',
            consecutive_failures: this.consecutiveFailures,
            reason: 'Health check failed'
          });
        }
      }

      // Check uptime requirement and alert if below threshold
      const uptimeCheck = await this.checkUptimeRequirement();
      if (!uptimeCheck.meets_requirement) {
        logger.systemEvent('uptime_requirement_not_met', {
          current_uptime: uptimeCheck.current_uptime,
          required_uptime: uptimeCheck.required_uptime,
          recommendation: uptimeCheck.recommendation
        });
      }

      // Check for high resource usage
      if (healthStatus.services.memory && healthStatus.services.memory.status === 'critical') {
        const memUsage = healthStatus.services.memory;
        const memoryPercent = parseFloat(memUsage.split('(')[1]?.replace('%)', '') || '0');
        logger.systemEvent('high_resource_usage', {
          resource: 'Memory',
          usage_percent: memoryPercent,
          threshold: 90
        });
      }

      // Keep only last 1000 entries
      if (this.uptimeHistory.length > 1000) {
        this.uptimeHistory.shift();
      }
      if (this.downtimeHistory.length > 1000) {
        this.downtimeHistory.shift();
      }

      this.lastHealthCheck = timestamp;

      // Store in Redis for distributed monitoring
      if (this.redisClient) {
        await this.redisClient.setEx('health:last_check', 300, JSON.stringify(healthStatus));
        await this.redisClient.setEx('health:consecutive_failures', 300, this.consecutiveFailures.toString());
      }

      return healthStatus;

    } catch (error) {
      console.error('Health check failed:', error);
      this.consecutiveFailures++;
      this.downtimeHistory.push({ timestamp, status: 'down', reason: error.message });

      return {
        timestamp,
        overall: 'error',
        error: error.message
      };
    }
  }

  getUptimeStats() {
    const totalChecks = this.uptimeHistory.length + this.downtimeHistory.length;
    const uptimeCount = this.uptimeHistory.length;
    const uptimePercentage = totalChecks > 0 ? (uptimeCount / totalChecks) * 100 : 100;

    const totalDowntime = this.downtimeHistory.length * (this.healthCheckInterval / 1000); // in seconds
    const totalTime = totalChecks * (this.healthCheckInterval / 1000); // in seconds
    const availability = totalTime > 0 ? ((totalTime - totalDowntime) / totalTime) * 100 : 100;

    return {
      uptime_percentage: uptimePercentage.toFixed(2),
      availability_percentage: availability.toFixed(2),
      total_checks: totalChecks,
      successful_checks: uptimeCount,
      failed_checks: this.downtimeHistory.length,
      consecutive_failures: this.consecutiveFailures,
      last_health_check: this.lastHealthCheck,
      meets_uptime_requirement: availability >= this.uptimeThreshold,
      downtime_events: this.downtimeHistory.slice(-10) // Last 10 downtime events
    };
  }

  async getDistributedStats() {
    if (!this.redisClient) {
      return this.getUptimeStats();
    }

    try {
      const keys = await this.redisClient.keys('health:*');
      const stats = {};

      for (const key of keys) {
        const value = await this.redisClient.get(key);
        if (value) {
          try {
            stats[key] = JSON.parse(value);
          } catch {
            stats[key] = value;
          }
        }
      }

      return {
        ...this.getUptimeStats(),
        distributed: stats
      };
    } catch (error) {
      console.error('Failed to get distributed stats:', error);
      return this.getUptimeStats();
    }
  }

  startMonitoring() {
    setInterval(async () => {
      await this.performHealthCheck();
    }, this.healthCheckInterval);
  }

  async checkUptimeRequirement() {
    const stats = await this.getDistributedStats();
    const meetsRequirement = stats.availability_percentage >= this.uptimeThreshold;

    if (!meetsRequirement) {
      console.warn(`Uptime requirement not met: ${stats.availability_percentage}% (required: ${this.uptimeThreshold}%)`);
    }

    return {
      meets_requirement: meetsRequirement,
      current_uptime: stats.availability_percentage,
      required_uptime: this.uptimeThreshold,
      recommendation: meetsRequirement ? null : 'Consider scaling resources or investigating recent failures'
    };
  }
}

module.exports = new UptimeMonitor();