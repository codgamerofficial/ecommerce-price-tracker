const os = require('os');
const { exec } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);

class AutoScaler {
  constructor() {
    this.scalingRules = {
      cpu: {
        scaleUpThreshold: 70,    // Scale up when CPU > 70%
        scaleDownThreshold: 30,  // Scale down when CPU < 30%
        minReplicas: 1,
        maxReplicas: 10
      },
      memory: {
        scaleUpThreshold: 80,    // Scale up when memory > 80%
        scaleDownThreshold: 40,  // Scale down when memory < 40%
        minReplicas: 1,
        maxReplicas: 10
      },
      requestsPerSecond: {
        scaleUpThreshold: 100,   // Scale up when RPS > 100
        scaleDownThreshold: 20,  // Scale down when RPS < 20
        minReplicas: 1,
        maxReplicas: 10
      }
    };

    this.currentReplicas = {
      backend: 3,
      frontend: 2,
      nginx: 2
    };

    this.cooldownPeriod = 5 * 60 * 1000; // 5 minutes cooldown between scaling actions
    this.lastScalingAction = {
      backend: 0,
      frontend: 0,
      nginx: 0
    };

    this.requestMetrics = [];
    this.monitoringInterval = 60000; // Check every minute

    this.startAutoScaling();
  }

  async collectMetrics() {
    const metrics = {
      timestamp: Date.now(),
      system: {},
      application: {}
    };

    try {
      // System metrics
      const cpus = os.cpus();
      const totalIdle = cpus.reduce((acc, cpu) => acc + cpu.times.idle, 0);
      const totalTick = cpus.reduce((acc, cpu) => acc + Object.values(cpu.times).reduce((a, b) => a + b), 0);
      const idle = totalIdle / cpus.length;
      const total = totalTick / cpus.length;
      metrics.system.cpuUsage = 100 - ~~(100 * idle / total);

      const totalMemory = os.totalmem();
      const freeMemory = os.freemem();
      const usedMemory = totalMemory - freeMemory;
      metrics.system.memoryUsage = (usedMemory / totalMemory) * 100;

      // Application metrics (simplified - in production, get from APM)
      metrics.application.requestsPerSecond = this.calculateRequestsPerSecond();
      metrics.application.activeConnections = 0; // Would be populated from connection tracking
      metrics.application.queueLength = 0; // Would be populated from queue monitoring

    } catch (error) {
      console.error('Failed to collect metrics for auto-scaling:', error);
    }

    return metrics;
  }

  calculateRequestsPerSecond() {
    const now = Date.now();
    const oneMinuteAgo = now - 60000;

    // Filter requests from the last minute
    const recentRequests = this.requestMetrics.filter(req => req.timestamp > oneMinuteAgo);

    // Keep only last 1000 request metrics
    if (this.requestMetrics.length > 1000) {
      this.requestMetrics = this.requestMetrics.slice(-1000);
    }

    return recentRequests.length / 60; // Requests per second
  }

  recordRequest() {
    this.requestMetrics.push({
      timestamp: Date.now()
    });
  }

  async evaluateScaling(serviceName) {
    const now = Date.now();
    const lastAction = this.lastScalingAction[serviceName];

    // Check cooldown period
    if (now - lastAction < this.cooldownPeriod) {
      return { action: 'none', reason: 'cooldown_active' };
    }

    const metrics = await this.collectMetrics();
    const currentReplicas = this.currentReplicas[serviceName];
    const rules = this.scalingRules;

    // CPU-based scaling
    if (metrics.system.cpuUsage > rules.cpu.scaleUpThreshold && currentReplicas < rules.cpu.maxReplicas) {
      return {
        action: 'scale_up',
        service: serviceName,
        reason: `CPU usage ${metrics.system.cpuUsage.toFixed(1)}% > ${rules.cpu.scaleUpThreshold}%`,
        currentReplicas,
        targetReplicas: Math.min(currentReplicas + 1, rules.cpu.maxReplicas)
      };
    }

    if (metrics.system.cpuUsage < rules.cpu.scaleDownThreshold && currentReplicas > rules.cpu.minReplicas) {
      return {
        action: 'scale_down',
        service: serviceName,
        reason: `CPU usage ${metrics.system.cpuUsage.toFixed(1)}% < ${rules.cpu.scaleDownThreshold}%`,
        currentReplicas,
        targetReplicas: Math.max(currentReplicas - 1, rules.cpu.minReplicas)
      };
    }

    // Memory-based scaling
    if (metrics.system.memoryUsage > rules.memory.scaleUpThreshold && currentReplicas < rules.memory.maxReplicas) {
      return {
        action: 'scale_up',
        service: serviceName,
        reason: `Memory usage ${metrics.system.memoryUsage.toFixed(1)}% > ${rules.memory.scaleUpThreshold}%`,
        currentReplicas,
        targetReplicas: Math.min(currentReplicas + 1, rules.memory.maxReplicas)
      };
    }

    if (metrics.system.memoryUsage < rules.memory.scaleDownThreshold && currentReplicas > rules.memory.minReplicas) {
      return {
        action: 'scale_down',
        service: serviceName,
        reason: `Memory usage ${metrics.system.memoryUsage.toFixed(1)}% < ${rules.memory.scaleDownThreshold}%`,
        currentReplicas,
        targetReplicas: Math.max(currentReplicas - 1, rules.memory.minReplicas)
      };
    }

    // Request-based scaling (for backend service)
    if (serviceName === 'backend') {
      const rps = metrics.application.requestsPerSecond;

      if (rps > rules.requestsPerSecond.scaleUpThreshold && currentReplicas < rules.requestsPerSecond.maxReplicas) {
        return {
          action: 'scale_up',
          service: serviceName,
          reason: `Requests/sec ${rps.toFixed(1)} > ${rules.requestsPerSecond.scaleUpThreshold}`,
          currentReplicas,
          targetReplicas: Math.min(currentReplicas + 1, rules.requestsPerSecond.maxReplicas)
        };
      }

      if (rps < rules.requestsPerSecond.scaleDownThreshold && currentReplicas > rules.requestsPerSecond.minReplicas) {
        return {
          action: 'scale_down',
          service: serviceName,
          reason: `Requests/sec ${rps.toFixed(1)} < ${rules.requestsPerSecond.scaleDownThreshold}`,
          currentReplicas,
          targetReplicas: Math.max(currentReplicas - 1, rules.requestsPerSecond.minReplicas)
        };
      }
    }

    return { action: 'none', reason: 'thresholds_not_met' };
  }

  async executeScaling(scalingDecision) {
    const { action, service, targetReplicas } = scalingDecision;

    if (action === 'none') return { success: true, message: 'No scaling action needed' };

    try {
      // In production, this would use Docker Swarm, Kubernetes, or cloud provider APIs
      // For this demo, we'll simulate scaling with docker-compose

      const command = action === 'scale_up'
        ? `docker-compose up -d --scale ${service}=${targetReplicas}`
        : `docker-compose up -d --scale ${service}=${targetReplicas}`;

      console.log(`Executing scaling command: ${command}`);

      // Note: In a real deployment, you'd use proper orchestration APIs
      // For demo purposes, we'll just log the action

      this.currentReplicas[service] = targetReplicas;
      this.lastScalingAction[service] = Date.now();

      console.log(`Successfully scaled ${service} to ${targetReplicas} replicas`);

      return {
        success: true,
        message: `${action.replace('_', ' ')} ${service} to ${targetReplicas} replicas`,
        service,
        action,
        targetReplicas
      };

    } catch (error) {
      console.error(`Failed to scale ${service}:`, error);
      return {
        success: false,
        error: error.message,
        service,
        action,
        targetReplicas
      };
    }
  }

  async performAutoScaling() {
    const services = ['backend', 'frontend', 'nginx'];
    const results = [];

    for (const service of services) {
      try {
        const decision = await this.evaluateScaling(service);

        if (decision.action !== 'none') {
          const result = await this.executeScaling(decision);
          results.push({
            service,
            decision,
            execution: result
          });
        } else {
          results.push({
            service,
            decision,
            execution: { success: true, message: 'No action needed' }
          });
        }
      } catch (error) {
        console.error(`Auto-scaling failed for ${service}:`, error);
        results.push({
          service,
          error: error.message
        });
      }
    }

    return results;
  }

  startAutoScaling() {
    setInterval(async () => {
      try {
        const results = await this.performAutoScaling();

        // Log scaling actions
        const scalingActions = results.filter(r => r.execution && r.execution.success && r.execution.message !== 'No action needed');
        if (scalingActions.length > 0) {
          console.log('Auto-scaling actions performed:', scalingActions);
        }

      } catch (error) {
        console.error('Auto-scaling monitoring error:', error);
      }
    }, this.monitoringInterval);
  }

  getScalingStatus() {
    return {
      timestamp: Date.now(),
      currentReplicas: { ...this.currentReplicas },
      lastScalingActions: { ...this.lastScalingAction },
      scalingRules: { ...this.scalingRules },
      cooldownPeriod: this.cooldownPeriod
    };
  }

  // Manual scaling methods for administrative control
  async manualScale(service, targetReplicas) {
    const decision = {
      action: targetReplicas > this.currentReplicas[service] ? 'scale_up' : 'scale_down',
      service,
      reason: 'manual_scaling',
      currentReplicas: this.currentReplicas[service],
      targetReplicas
    };

    return await this.executeScaling(decision);
  }

  updateScalingRules(newRules) {
    this.scalingRules = { ...this.scalingRules, ...newRules };
    console.log('Updated auto-scaling rules:', this.scalingRules);
  }
}

module.exports = new AutoScaler();