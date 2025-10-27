const express = require('express');
const mongoose = require('mongoose');
const redis = require('redis');
const uptimeMonitor = require('../services/uptimeMonitor');
const apmService = require('../services/apmService');
const router = express.Router();

// Redis client for health checks
let redisClient;
if (process.env.REDIS_URL) {
  redisClient = redis.createClient({ url: process.env.REDIS_URL });
  redisClient.connect().catch(console.error);
}

// Health check endpoint
router.get('/health', async (req, res) => {
  const healthcheck = {
    uptime: process.uptime(),
    message: 'OK',
    timestamp: Date.now(),
    services: {},
    uptime_percentage: calculateUptimePercentage(),
    uptime_stats: uptimeMonitor.getUptimeStats()
  };

  try {
    // Check database connection
    if (mongoose.connection.readyState === 1) {
      healthcheck.services.database = 'OK';
    } else {
      healthcheck.services.database = 'ERROR';
      healthcheck.message = 'Service Unavailable';
      return res.status(503).json(healthcheck);
    }

    // Check Redis connection
    if (redisClient) {
      try {
        await redisClient.ping();
        healthcheck.services.redis = 'OK';
      } catch (redisError) {
        healthcheck.services.redis = 'ERROR';
        console.warn('Redis health check failed:', redisError.message);
      }
    }

    // Check memory usage
    const memUsage = process.memoryUsage();
    const memoryUsagePercent = (memUsage.heapUsed / memUsage.heapTotal) * 100;
    healthcheck.services.memory = {
      rss: `${Math.round(memUsage.rss / 1024 / 1024 * 100) / 100} MB`,
      heapTotal: `${Math.round(memUsage.heapTotal / 1024 / 1024 * 100) / 100} MB`,
      heapUsed: `${Math.round(memUsage.heapUsed / 1024 / 1024 * 100) / 100} MB (${memoryUsagePercent.toFixed(1)}%)`,
      external: `${Math.round(memUsage.external / 1024 / 1024 * 100) / 100} MB`
    };

    // Check if memory usage is too high
    if (memoryUsagePercent > 90) {
      healthcheck.services.memory.status = 'WARNING';
      healthcheck.message = 'High memory usage detected';
    }

    // Check environment
    healthcheck.services.environment = process.env.NODE_ENV || 'development';

    // Check response time
    const startTime = Date.now();
    setImmediate(() => {
      healthcheck.response_time = `${Date.now() - startTime}ms`;
      res.status(200).json(healthcheck);
    });

  } catch (error) {
    healthcheck.message = error.message;
    healthcheck.services.database = 'ERROR';
    return res.status(503).json(healthcheck);
  }
});

// Calculate uptime percentage (simplified - in production, track actual downtime)
function calculateUptimePercentage() {
  const uptime = process.uptime();
  const totalTime = Date.now() / 1000; // Convert to seconds
  return ((uptime / totalTime) * 100).toFixed(2);
}

// Readiness check endpoint
router.get('/ready', async (req, res) => {
  try {
    // Check if database is ready
    if (mongoose.connection.readyState === 1) {
      res.status(200).json({
        status: 'ready',
        timestamp: Date.now()
      });
    } else {
      res.status(503).json({
        status: 'not ready',
        message: 'Database not connected',
        timestamp: Date.now()
      });
    }
  } catch (error) {
    res.status(503).json({
      status: 'error',
      message: error.message,
      timestamp: Date.now()
    });
  }
});

// Uptime monitoring endpoint
router.get('/uptime', async (req, res) => {
  try {
    const uptimeStats = await uptimeMonitor.getDistributedStats();
    const uptimeCheck = await uptimeMonitor.checkUptimeRequirement();

    res.status(200).json({
      ...uptimeStats,
      uptime_requirement_check: uptimeCheck,
      timestamp: Date.now()
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve uptime statistics',
      message: error.message,
      timestamp: Date.now()
    });
  }
});

// APM metrics endpoint
router.get('/apm', async (req, res) => {
  try {
    const apmMetrics = await apmService.getDetailedMetrics();
    res.status(200).json({
      ...apmMetrics,
      timestamp: Date.now()
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve APM metrics',
      message: error.message,
      timestamp: Date.now()
    });
  }
});

// Infrastructure monitoring endpoint
router.get('/infrastructure', async (req, res) => {
  try {
    const infrastructureMonitor = require('../services/infrastructureMonitor');
    const infraMetrics = await infrastructureMonitor.getDetailedMetrics();

    res.status(200).json({
      ...infraMetrics,
      timestamp: Date.now()
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve infrastructure metrics',
      message: error.message,
      timestamp: Date.now()
    });
  }
});

// Metrics endpoint for monitoring (Prometheus format)
router.get('/metrics', async (req, res) => {
  try {
    const metrics = [];

    // Uptime metric
    const uptime = process.uptime();
// Auto-scaling status endpoint
router.get('/scaling', async (req, res) => {
  try {
    const autoScaler = require('../services/autoScaler');
    const scalingStatus = autoScaler.getScalingStatus();

    res.status(200).json({
      ...scalingStatus,
      timestamp: Date.now()
    });
// Failover status endpoint
router.get('/failover', async (req, res) => {
  try {
    const failoverManager = require('../services/failoverManager');
    const failoverStatus = failoverManager.getFailoverStatus();

    res.status(200).json({
      ...failoverStatus,
      timestamp: Date.now()
    });
// Backup status endpoint
router.get('/backup', async (req, res) => {
  try {
    const backupManager = require('../services/backupManager');
    const backupStatus = backupManager.getBackupStatus();

    res.status(200).json({
      ...backupStatus,
      timestamp: Date.now()
    });
// Disaster recovery status endpoint
router.get('/disaster-recovery', async (req, res) => {
  try {
    const disasterRecovery = require('../services/disasterRecovery');
    const recoveryStatus = disasterRecovery.getRecoveryStatus();

    res.status(200).json({
      ...recoveryStatus,
      timestamp: Date.now()
    });
// Security monitoring status endpoint
router.get('/security', async (req, res) => {
  try {
    const securityMonitor = require('../services/securityMonitor');
    const securityStatus = securityMonitor.getSecurityStatus();

    res.status(200).json({
      ...securityStatus,
      timestamp: Date.now()
    });
// GDPR compliance status endpoint
router.get('/gdpr', async (req, res) => {
  try {
    const GDPRCompliance = require('../services/gdprCompliance');
    const complianceReport = await GDPRCompliance.getComplianceReport();

    res.status(200).json({
      ...complianceReport,
      timestamp: Date.now()
    });
// Incident response status endpoint
router.get('/incidents', async (req, res) => {
  try {
    const incidentResponse = require('../services/incidentResponse');
    const incidentStatus = incidentResponse.getIncidentStatus();

    res.status(200).json({
      ...incidentStatus,
      timestamp: Date.now()
    });
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve incident response status',
      message: error.message,
      timestamp: Date.now()
    });
  }
});
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve GDPR compliance status',
      message: error.message,
      timestamp: Date.now()
    });
  }
});
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve security status',
      message: error.message,
      timestamp: Date.now()
    });
  }
});
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve disaster recovery status',
      message: error.message,
      timestamp: Date.now()
    });
  }
});
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve backup status',
      message: error.message,
      timestamp: Date.now()
    });
  }
});
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve failover status',
      message: error.message,
      timestamp: Date.now()
    });
  }
});
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve scaling status',
      message: error.message,
      timestamp: Date.now()
    });
  }
});
    metrics.push(`# HELP node_uptime_seconds Time the Node.js process has been running`);
    metrics.push(`# TYPE node_uptime_seconds gauge`);
    metrics.push(`node_uptime_seconds ${uptime}`);

    // Memory metrics
    const memUsage = process.memoryUsage();
    metrics.push(`# HELP node_heap_used_bytes Heap memory used by Node.js`);
    metrics.push(`# TYPE node_heap_used_bytes gauge`);
    metrics.push(`node_heap_used_bytes ${memUsage.heapUsed}`);

    metrics.push(`# HELP node_heap_total_bytes Total heap memory allocated by Node.js`);
    metrics.push(`# TYPE node_heap_total_bytes gauge`);
    metrics.push(`node_heap_total_bytes ${memUsage.heapTotal}`);

    metrics.push(`# HELP node_rss_bytes Resident set size memory used by Node.js`);
    metrics.push(`# TYPE node_rss_bytes gauge`);
    metrics.push(`node_rss_bytes ${memUsage.rss}`);

    // CPU usage
    const cpuUsage = process.cpuUsage();
    metrics.push(`# HELP node_cpu_user_seconds_total CPU time spent in user mode`);
    metrics.push(`# TYPE node_cpu_user_seconds_total counter`);
    metrics.push(`node_cpu_user_seconds_total ${cpuUsage.user / 1000000}`);

    metrics.push(`# HELP node_cpu_system_seconds_total CPU time spent in system mode`);
    metrics.push(`# TYPE node_cpu_system_seconds_total counter`);
    metrics.push(`node_cpu_system_seconds_total ${cpuUsage.system / 1000000}`);

    // Database connection status
    metrics.push(`# HELP mongodb_connection_status MongoDB connection status (1=connected, 0=disconnected)`);
    metrics.push(`# TYPE mongodb_connection_status gauge`);
    metrics.push(`mongodb_connection_status ${mongoose.connection.readyState === 1 ? 1 : 0}`);

    // Redis connection status
    if (redisClient) {
      try {
        await redisClient.ping();
        metrics.push(`# HELP redis_connection_status Redis connection status (1=connected, 0=disconnected)`);
        metrics.push(`# TYPE redis_connection_status gauge`);
        metrics.push(`redis_connection_status 1`);
      } catch (redisError) {
        metrics.push(`redis_connection_status 0`);
      }
    }

    // HTTP request metrics (would be populated by middleware in production)
    metrics.push(`# HELP http_requests_total Total number of HTTP requests`);
    metrics.push(`# TYPE http_requests_total counter`);
    metrics.push(`http_requests_total{method="GET",endpoint="/health"} 1`);

    // Application info
    metrics.push(`# HELP app_info Application information`);
    metrics.push(`# TYPE app_info gauge`);
    metrics.push(`app_info{version="${process.env.npm_package_version || '1.0.0'}",environment="${process.env.NODE_ENV || 'development'}"} 1`);

    res.set('Content-Type', 'text/plain; charset=utf-8');
    res.status(200).send(metrics.join('\n') + '\n');
  } catch (error) {
    res.status(500).json({
      error: 'Failed to retrieve metrics',
      message: error.message,
      timestamp: Date.now()
    });
  }
});

module.exports = router;