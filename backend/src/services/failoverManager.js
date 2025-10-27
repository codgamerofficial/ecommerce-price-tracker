const mongoose = require('mongoose');
const redis = require('redis');
const { exec } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);

class FailoverManager {
  constructor() {
    this.primaryServices = {
      mongodb: 'mongodb:27017',
      redis: 'redis:6379',
      backend: 'backend:3000'
    };

    this.secondaryServices = {
      mongodb: ['mongodb-secondary-1:27017', 'mongodb-secondary-2:27017'],
      redis: ['redis-secondary:6379'],
      backend: ['backend-secondary-1:3000', 'backend-secondary-2:3000']
    };

    this.healthChecks = new Map();
    this.failoverHistory = [];
    this.failoverCooldown = 5 * 60 * 1000; // 5 minutes between failovers
    this.lastFailoverTime = 0;

    this.startFailoverMonitoring();
  }

  async checkServiceHealth(serviceName, endpoint) {
    try {
      const healthStatus = {
        service: serviceName,
        endpoint,
        status: 'unknown',
        timestamp: Date.now(),
        responseTime: 0
      };

      const startTime = Date.now();

      switch (serviceName) {
        case 'mongodb':
          const mongoClient = mongoose.connection;
          healthStatus.status = mongoClient.readyState === 1 ? 'healthy' : 'unhealthy';
          break;

        case 'redis':
          if (this.redisClient) {
            await this.redisClient.ping();
            healthStatus.status = 'healthy';
          } else {
            healthStatus.status = 'unhealthy';
          }
          break;

        case 'backend':
          // Simple HTTP health check simulation
          healthStatus.status = 'healthy'; // In production, make actual HTTP call
          break;

        default:
          healthStatus.status = 'unknown';
      }

      healthStatus.responseTime = Date.now() - startTime;
      return healthStatus;

    } catch (error) {
      return {
        service: serviceName,
        endpoint,
        status: 'unhealthy',
        timestamp: Date.now(),
        responseTime: 0,
        error: error.message
      };
    }
  }

  async performFailover(serviceName) {
    const now = Date.now();

    // Check cooldown period
    if (now - this.lastFailoverTime < this.failoverCooldown) {
      console.log(`Failover for ${serviceName} skipped due to cooldown`);
      return { success: false, reason: 'cooldown_active' };
    }

    const primaryEndpoint = this.primaryServices[serviceName];
    const secondaryEndpoints = this.secondaryServices[serviceName];

    if (!secondaryEndpoints || secondaryEndpoints.length === 0) {
      return { success: false, reason: 'no_secondary_available' };
    }

    // Find a healthy secondary
    let failoverTarget = null;
    for (const endpoint of secondaryEndpoints) {
      const health = await this.checkServiceHealth(serviceName, endpoint);
      if (health.status === 'healthy') {
        failoverTarget = endpoint;
        break;
      }
    }

    if (!failoverTarget) {
      return { success: false, reason: 'no_healthy_secondary' };
    }

    try {
      // Perform failover (in production, this would update load balancers, DNS, etc.)
      console.log(`Performing failover for ${serviceName}: ${primaryEndpoint} -> ${failoverTarget}`);

      // Update primary service endpoint
      this.primaryServices[serviceName] = failoverTarget;

      // Log failover event
      const failoverEvent = {
        timestamp: now,
        service: serviceName,
        from: primaryEndpoint,
        to: failoverTarget,
        reason: 'primary_unhealthy',
        status: 'completed'
      };

      this.failoverHistory.push(failoverEvent);
      this.lastFailoverTime = now;

      // Keep only last 100 failover events
      if (this.failoverHistory.length > 100) {
        this.failoverHistory.shift();
      }

      // Send alert about failover
      const alertService = require('./alertService');
      await alertService.sendAlert(
        'failover_executed',
        'warning',
        `Failover performed for ${serviceName}: ${primaryEndpoint} -> ${failoverTarget}`,
        {
          service: serviceName,
          from: primaryEndpoint,
          to: failoverTarget,
          timestamp: now
        }
      );

      return {
        success: true,
        service: serviceName,
        from: primaryEndpoint,
        to: failoverTarget,
        timestamp: now
      };

    } catch (error) {
      console.error(`Failover failed for ${serviceName}:`, error);

      const failedEvent = {
        timestamp: now,
        service: serviceName,
        from: primaryEndpoint,
        to: failoverTarget,
        reason: 'failover_failed',
        status: 'failed',
        error: error.message
      };

      this.failoverHistory.push(failedEvent);

      return {
        success: false,
        service: serviceName,
        error: error.message
      };
    }
  }

  async checkAndHandleFailover() {
    const services = Object.keys(this.primaryServices);
    const failoverResults = [];

    for (const serviceName of services) {
      try {
        const health = await this.checkServiceHealth(serviceName, this.primaryServices[serviceName]);
        this.healthChecks.set(serviceName, health);

        if (health.status === 'unhealthy') {
          console.warn(`${serviceName} primary service unhealthy, checking failover...`);

          const failoverResult = await this.performFailover(serviceName);
          failoverResults.push({
            service: serviceName,
            health,
            failover: failoverResult
          });
        } else {
          failoverResults.push({
            service: serviceName,
            health,
            failover: { success: true, message: 'no_failover_needed' }
          });
        }
      } catch (error) {
        console.error(`Failover check failed for ${serviceName}:`, error);
        failoverResults.push({
          service: serviceName,
          error: error.message
        });
      }
    }

    return failoverResults;
  }

  startFailoverMonitoring() {
    // Check for failover conditions every 30 seconds
    setInterval(async () => {
      try {
        await this.checkAndHandleFailover();
      } catch (error) {
        console.error('Failover monitoring error:', error);
      }
    }, 30000);
  }

  getFailoverStatus() {
    return {
      timestamp: Date.now(),
      primaryServices: { ...this.primaryServices },
      secondaryServices: { ...this.secondaryServices },
      healthChecks: Object.fromEntries(this.healthChecks),
      failoverHistory: this.failoverHistory.slice(-10), // Last 10 events
      lastFailoverTime: this.lastFailoverTime,
      cooldownPeriod: this.failoverCooldown
    };
  }

  // Manual failover trigger for maintenance
  async manualFailover(serviceName, targetEndpoint) {
    const secondaryEndpoints = this.secondaryServices[serviceName];

    if (!secondaryEndpoints || !secondaryEndpoints.includes(targetEndpoint)) {
      return { success: false, reason: 'invalid_target_endpoint' };
    }

    const originalPrimary = this.primaryServices[serviceName];

    try {
      this.primaryServices[serviceName] = targetEndpoint;

      const manualEvent = {
        timestamp: Date.now(),
        service: serviceName,
        from: originalPrimary,
        to: targetEndpoint,
        reason: 'manual_failover',
        status: 'completed'
      };

      this.failoverHistory.push(manualEvent);

      console.log(`Manual failover completed for ${serviceName}: ${originalPrimary} -> ${targetEndpoint}`);

      return {
        success: true,
        service: serviceName,
        from: originalPrimary,
        to: targetEndpoint,
        timestamp: manualEvent.timestamp
      };

    } catch (error) {
      return {
        success: false,
        service: serviceName,
        error: error.message
      };
    }
  }

  // Check if service can be failed back to primary
  async checkFailbackReadiness(serviceName) {
    const primaryEndpoint = this.primaryServices[serviceName];
    const originalPrimary = Object.keys(this.secondaryServices).find(key =>
      this.secondaryServices[key].includes(primaryEndpoint)
    );

    if (!originalPrimary) {
      return { canFailback: false, reason: 'current_primary_not_secondary' };
    }

    // Check if original primary is healthy
    const health = await this.checkServiceHealth(serviceName, originalPrimary);

    return {
      canFailback: health.status === 'healthy',
      currentPrimary: primaryEndpoint,
      originalPrimary,
      health: health.status
    };
  }

  // Fail back to original primary
  async performFailback(serviceName) {
    const failbackCheck = await this.checkFailbackReadiness(serviceName);

    if (!failbackCheck.canFailback) {
      return { success: false, reason: failbackCheck.reason };
    }

    const currentPrimary = this.primaryServices[serviceName];
    const originalPrimary = failbackCheck.originalPrimary;

    try {
      this.primaryServices[serviceName] = originalPrimary;

      const failbackEvent = {
        timestamp: Date.now(),
        service: serviceName,
        from: currentPrimary,
        to: originalPrimary,
        reason: 'failback_to_primary',
        status: 'completed'
      };

      this.failoverHistory.push(failbackEvent);

      console.log(`Failback completed for ${serviceName}: ${currentPrimary} -> ${originalPrimary}`);

      return {
        success: true,
        service: serviceName,
        from: currentPrimary,
        to: originalPrimary,
        timestamp: failbackEvent.timestamp
      };

    } catch (error) {
      return {
        success: false,
        service: serviceName,
        error: error.message
      };
    }
  }
}

module.exports = new FailoverManager();