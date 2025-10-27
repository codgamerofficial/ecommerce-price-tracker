const mongoose = require('mongoose');
const { exec } = require('child_process');
const util = require('util');
const execAsync = util.promisify(exec);
const fs = require('fs').promises;
const path = require('path');

class DisasterRecovery {
  constructor() {
    this.recoveryPlans = {
      mongodb: {
        priority: 'critical',
        estimatedRecoveryTime: '30 minutes',
        steps: [
          'Stop application services',
          'Restore from latest backup',
          'Verify data integrity',
          'Restart services',
          'Run health checks'
        ]
      },
      redis: {
        priority: 'high',
        estimatedRecoveryTime: '15 minutes',
        steps: [
          'Stop Redis service',
          'Restore from backup',
          'Restart Redis',
          'Verify cache functionality'
        ]
      },
      backend: {
        priority: 'critical',
        estimatedRecoveryTime: '10 minutes',
        steps: [
          'Deploy from backup configuration',
          'Restart backend services',
          'Verify API endpoints',
          'Check database connectivity'
        ]
      },
      frontend: {
        priority: 'medium',
        estimatedRecoveryTime: '5 minutes',
        steps: [
          'Deploy from backup',
          'Restart frontend services',
          'Verify static assets loading'
        ]
      }
    };

    this.incidentHistory = [];
    this.recoveryTestingSchedule = '0 6 * * 0'; // Weekly on Sunday at 6 AM
    this.maxIncidentHistory = 50;

    this.startRecoveryTesting();
  }

  async initiateDisasterRecovery(incidentType, affectedServices = []) {
    const incidentId = `incident_${Date.now()}`;
    const incident = {
      id: incidentId,
      type: incidentType,
      affectedServices,
      startTime: new Date().toISOString(),
      status: 'recovery_initiated',
      recoverySteps: [],
      priority: this.determinePriority(affectedServices)
    };

    console.log(`🚨 DISASTER RECOVERY INITIATED: ${incidentId} - ${incidentType}`);

    try {
      // Send critical alert
      const alertService = require('./alertService');
      await alertService.sendAlert(
        'disaster_recovery_initiated',
        'critical',
        `Disaster recovery initiated for ${incidentType}`,
        {
          incidentId,
          affectedServices,
          priority: incident.priority,
          timestamp: incident.startTime
        }
      );

      // Execute recovery plan
      const recoveryResult = await this.executeRecoveryPlan(incident);

      incident.endTime = new Date().toISOString();
      incident.status = recoveryResult.success ? 'recovered' : 'recovery_failed';
      incident.recoveryResult = recoveryResult;

      // Log incident
      this.incidentHistory.push(incident);
      if (this.incidentHistory.length > this.maxIncidentHistory) {
        this.incidentHistory.shift();
      }

      return incident;

    } catch (error) {
      incident.endTime = new Date().toISOString();
      incident.status = 'recovery_error';
      incident.error = error.message;

      this.incidentHistory.push(incident);

      console.error(`Disaster recovery failed for ${incidentId}:`, error);
      return incident;
    }
  }

  determinePriority(affectedServices) {
    if (affectedServices.includes('mongodb') || affectedServices.includes('backend')) {
      return 'critical';
    }
    if (affectedServices.includes('redis')) {
      return 'high';
    }
    return 'medium';
  }

  async executeRecoveryPlan(incident) {
    const results = {
      success: true,
      steps: [],
      errors: []
    };

    for (const service of incident.affectedServices) {
      const plan = this.recoveryPlans[service];
      if (!plan) {
        results.errors.push(`No recovery plan for service: ${service}`);
        continue;
      }

      console.log(`Executing recovery plan for ${service}...`);

      try {
        const serviceResult = await this.recoverService(service, plan);
        results.steps.push({
          service,
          success: serviceResult.success,
          duration: serviceResult.duration,
          details: serviceResult.details
        });

        if (!serviceResult.success) {
          results.success = false;
          results.errors.push(`${service} recovery failed: ${serviceResult.error}`);
        }

      } catch (error) {
        results.success = false;
        results.errors.push(`${service} recovery error: ${error.message}`);
        results.steps.push({
          service,
          success: false,
          error: error.message
        });
      }
    }

    return results;
  }

  async recoverService(serviceName, plan) {
    const startTime = Date.now();
    const result = {
      success: false,
      duration: 0,
      details: [],
      error: null
    };

    try {
      switch (serviceName) {
        case 'mongodb':
          result.details = await this.recoverMongoDB();
          break;
        case 'redis':
          result.details = await this.recoverRedis();
          break;
        case 'backend':
          result.details = await this.recoverBackend();
          break;
        case 'frontend':
          result.details = await this.recoverFrontend();
          break;
        default:
          throw new Error(`Unknown service: ${serviceName}`);
      }

      result.success = true;

    } catch (error) {
      result.error = error.message;
      result.details.push(`Recovery failed: ${error.message}`);
    }

    result.duration = Date.now() - startTime;
    return result;
  }

  async recoverMongoDB() {
    const steps = [];

    try {
      // Stop dependent services
      steps.push('Stopping dependent services...');
      await execAsync('docker-compose stop backend frontend');

      // Find latest backup
      const backupManager = require('./backupManager');
      const backupStatus = backupManager.getBackupStatus();
      const latestMongoBackup = backupStatus.history
        .filter(h => h.type === 'mongodb' && h.status === 'completed')
        .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))[0];

      if (!latestMongoBackup) {
        throw new Error('No MongoDB backup found');
      }

      steps.push(`Restoring from backup: ${latestMongoBackup.result.name}`);

      // Restore from backup
      await backupManager.restoreFromBackup('mongodb', latestMongoBackup.result.name);

      // Restart services
      steps.push('Restarting services...');
      await execAsync('docker-compose start backend frontend');

      // Verify recovery
      steps.push('Verifying database connectivity...');
      await this.verifyMongoDBHealth();

      steps.push('MongoDB recovery completed successfully');
      return steps;

    } catch (error) {
      steps.push(`MongoDB recovery failed: ${error.message}`);
      throw error;
    }
  }

  async recoverRedis() {
    const steps = [];

    try {
      // Stop Redis
      steps.push('Stopping Redis service...');
      await execAsync('docker-compose stop redis redis-sentinel');

      // Find latest backup
      const backupManager = require('./backupManager');
      const backupStatus = backupManager.getBackupStatus();
      const latestRedisBackup = backupStatus.history
        .filter(h => h.type === 'redis' && h.status === 'completed')
        .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))[0];

      if (latestRedisBackup) {
        steps.push(`Restoring from backup: ${latestRedisBackup.result.name}`);
        await backupManager.restoreFromBackup('redis', latestRedisBackup.result.name);
      } else {
        steps.push('No Redis backup found, starting with empty cache');
      }

      // Restart Redis
      steps.push('Restarting Redis services...');
      await execAsync('docker-compose start redis redis-sentinel');

      // Verify recovery
      steps.push('Verifying Redis connectivity...');
      await this.verifyRedisHealth();

      steps.push('Redis recovery completed successfully');
      return steps;

    } catch (error) {
      steps.push(`Redis recovery failed: ${error.message}`);
      throw error;
    }
  }

  async recoverBackend() {
    const steps = [];

    try {
      // Stop backend
      steps.push('Stopping backend service...');
      await execAsync('docker-compose stop backend');

      // Rebuild and restart
      steps.push('Rebuilding backend service...');
      await execAsync('docker-compose build backend');

      steps.push('Restarting backend service...');
      await execAsync('docker-compose start backend');

      // Wait for health checks
      steps.push('Waiting for backend to become healthy...');
      await this.waitForServiceHealth('backend', 300000); // 5 minutes timeout

      steps.push('Backend recovery completed successfully');
      return steps;

    } catch (error) {
      steps.push(`Backend recovery failed: ${error.message}`);
      throw error;
    }
  }

  async recoverFrontend() {
    const steps = [];

    try {
      // Stop frontend
      steps.push('Stopping frontend service...');
      await execAsync('docker-compose stop frontend');

      // Rebuild and restart
      steps.push('Rebuilding frontend service...');
      await execAsync('docker-compose build frontend');

      steps.push('Restarting frontend service...');
      await execAsync('docker-compose start frontend');

      // Wait for health checks
      steps.push('Waiting for frontend to become healthy...');
      await this.waitForServiceHealth('frontend', 120000); // 2 minutes timeout

      steps.push('Frontend recovery completed successfully');
      return steps;

    } catch (error) {
      steps.push(`Frontend recovery failed: ${error.message}`);
      throw error;
    }
  }

  async verifyMongoDBHealth() {
    // Wait for MongoDB to be ready
    let attempts = 0;
    const maxAttempts = 30;

    while (attempts < maxAttempts) {
      try {
        if (mongoose.connection.readyState === 1) {
          return true;
        }
        await new Promise(resolve => setTimeout(resolve, 2000));
        attempts++;
      } catch (error) {
        attempts++;
        if (attempts >= maxAttempts) {
          throw new Error('MongoDB health check failed');
        }
      }
    }
  }

  async verifyRedisHealth() {
    const redis = require('redis');
    let client;

    try {
      client = redis.createClient({ url: process.env.REDIS_URL });
      await client.connect();
      await client.ping();
      return true;
    } catch (error) {
      throw new Error('Redis health check failed');
    } finally {
      if (client) {
        await client.quit();
      }
    }
  }

  async waitForServiceHealth(serviceName, timeout = 300000) {
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      try {
        // Simple health check - in production, use actual health endpoints
        const { stdout } = await execAsync(`docker-compose ps ${serviceName}`);
        if (stdout.includes('Up')) {
          return true;
        }
      } catch (error) {
        // Continue waiting
      }

      await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
    }

    throw new Error(`${serviceName} failed to become healthy within ${timeout}ms`);
  }

  startRecoveryTesting() {
    // Run recovery tests weekly
    setInterval(async () => {
      try {
        const now = new Date();
        const currentDay = now.getDay(); // 0 = Sunday
        const currentHour = now.getHours();

        // Parse schedule (0 6 * * 0)
        if (currentDay === 0 && currentHour === 6) {
          console.log('Running scheduled disaster recovery test...');
          await this.runRecoveryTest();
        }
      } catch (error) {
        console.error('Recovery testing failed:', error);
      }
    }, 3600000); // Check every hour
  }

  async runRecoveryTest() {
    const testId = `recovery_test_${Date.now()}`;

    console.log(`Starting disaster recovery test: ${testId}`);

    try {
      // Test backup restoration (without affecting production)
      const backupManager = require('./backupManager');

      // Test MongoDB backup integrity
      const mongoTest = await this.testBackupIntegrity('mongodb');
      // Test Redis backup integrity
      const redisTest = await this.testBackupIntegrity('redis');

      const testResult = {
        id: testId,
        timestamp: new Date().toISOString(),
        tests: {
          mongodb: mongoTest,
          redis: redisTest
        },
        overallSuccess: mongoTest.success && redisTest.success
      };

      console.log(`Recovery test ${testId} completed:`, testResult.overallSuccess ? 'PASSED' : 'FAILED');

      return testResult;

    } catch (error) {
      console.error(`Recovery test ${testId} failed:`, error);
      return {
        id: testId,
        timestamp: new Date().toISOString(),
        error: error.message,
        overallSuccess: false
      };
    }
  }

  async testBackupIntegrity(backupType) {
    try {
      const backupManager = require('./backupManager');
      const status = backupManager.getBackupStatus();

      const latestBackup = status.history
        .filter(h => h.type === backupType && h.status === 'completed')
        .sort((a, b) => new Date(b.startTime) - new Date(a.startTime))[0];

      if (!latestBackup) {
        return { success: false, error: 'No backup found' };
      }

      // Check if backup files exist and are readable
      const backupPath = latestBackup.result.path;
      await fs.access(backupPath);

      // For MongoDB, check if dump directory exists
      if (backupType === 'mongodb') {
        const dumpPath = path.join(backupPath, 'price_tracker');
        await fs.access(dumpPath);
      }

      // For Redis, check if dump file exists
      if (backupType === 'redis') {
        const dumpPath = path.join(backupPath, 'dump.rdb');
        await fs.access(dumpPath);
      }

      return { success: true, backupName: latestBackup.result.name };

    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  getRecoveryStatus() {
    return {
      timestamp: new Date().toISOString(),
      recoveryPlans: this.recoveryPlans,
      incidentHistory: this.incidentHistory.slice(-10), // Last 10 incidents
      nextTestSchedule: this.recoveryTestingSchedule,
      activeIncidents: this.incidentHistory.filter(i => i.status === 'recovery_initiated')
    };
  }

  // Emergency stop - halt all services in case of critical failure
  async emergencyStop(reason) {
    console.log(`🚨 EMERGENCY STOP INITIATED: ${reason}`);

    try {
      await execAsync('docker-compose stop');

      const alertService = require('./alertService');
      await alertService.sendAlert(
        'emergency_stop',
        'critical',
        `Emergency stop executed: ${reason}`,
        {
          reason,
          timestamp: new Date().toISOString(),
          action: 'all_services_stopped'
        }
      );

      return { success: true, message: 'All services stopped' };

    } catch (error) {
      console.error('Emergency stop failed:', error);
      return { success: false, error: error.message };
    }
  }
}

module.exports = new DisasterRecovery();