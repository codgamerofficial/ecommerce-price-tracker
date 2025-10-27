const crypto = require('crypto');
const fs = require('fs').promises;
const path = require('path');

class SecurityMonitor {
  constructor() {
    this.securityEvents = [];
    this.failedLoginAttempts = new Map();
    this.suspiciousActivities = [];
    this.knownAttackPatterns = [
      /union.*select.*from/i,
      /script.*alert/i,
      /<script/i,
      /\.\./, // Directory traversal
      /eval\(/i,
      /base64/i,
      /javascript:/i,
      /onload=/i,
      /onerror=/i
    ];

    this.maxEventsHistory = 1000;
    this.loginFailureThreshold = 5; // Alert after 5 failed attempts
    this.suspiciousActivityThreshold = 10; // Alert after 10 suspicious activities

    this.startSecurityMonitoring();
  }

  // Log security event
  logSecurityEvent(eventType, severity, details, req = null) {
    const event = {
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      type: eventType,
      severity,
      details,
      ip: req?.ip || 'unknown',
      userAgent: req?.get('User-Agent') || 'unknown',
      userId: req?.user?.id || 'anonymous',
      url: req?.url || 'unknown',
      method: req?.method || 'unknown'
    };

    this.securityEvents.push(event);

    // Keep only recent events
    if (this.securityEvents.length > this.maxEventsHistory) {
      this.securityEvents.shift();
    }

    console.warn(`🔒 SECURITY EVENT [${severity.toUpperCase()}]: ${eventType}`, {
      id: event.id,
      ip: event.ip,
      details: event.details
    });

    // Send alert for high severity events
    if (severity === 'high' || severity === 'critical') {
      const alertService = require('./alertService');
      alertService.sendAlert(
        'security_incident',
        severity,
        `Security incident detected: ${eventType}`,
        {
          eventId: event.id,
          type: eventType,
          ip: event.ip,
          details: event.details,
          timestamp: event.timestamp
        }
      );
    }

    return event;
  }

  // Monitor failed login attempts
  recordFailedLogin(username, ip, userAgent) {
    const key = `${username}:${ip}`;
    const attempts = this.failedLoginAttempts.get(key) || [];

    attempts.push({
      timestamp: Date.now(),
      userAgent,
      ip
    });

    // Keep only last 10 attempts per user/IP
    if (attempts.length > 10) {
      attempts.shift();
    }

    this.failedLoginAttempts.set(key, attempts);

    // Check for brute force attack
    const recentAttempts = attempts.filter(a => Date.now() - a.timestamp < 3600000); // Last hour
    if (recentAttempts.length >= this.loginFailureThreshold) {
      this.logSecurityEvent(
        'brute_force_attempt',
        'high',
        `Multiple failed login attempts for user: ${username}`,
        { ip, userAgent }
      );
    }
  }

  // Monitor suspicious activities
  detectSuspiciousActivity(req, body = '') {
    const suspiciousPatterns = [];
    const combinedText = `${req.url} ${req.method} ${body} ${req.get('User-Agent') || ''}`;

    for (const pattern of this.knownAttackPatterns) {
      if (pattern.test(combinedText)) {
        suspiciousPatterns.push(pattern.toString());
      }
    }

    if (suspiciousPatterns.length > 0) {
      const activity = {
        timestamp: Date.now(),
        ip: req.ip,
        url: req.url,
        method: req.method,
        userAgent: req.get('User-Agent'),
        patterns: suspiciousPatterns,
        severity: suspiciousPatterns.length > 2 ? 'high' : 'medium'
      };

      this.suspiciousActivities.push(activity);

      // Keep only recent activities
      if (this.suspiciousActivities.length > 500) {
        this.suspiciousActivities.shift();
      }

      // Check threshold
      const recentActivities = this.suspiciousActivities.filter(
        a => Date.now() - a.timestamp < 3600000 // Last hour
      );

      if (recentActivities.length >= this.suspiciousActivityThreshold) {
        this.logSecurityEvent(
          'suspicious_activity_spike',
          'high',
          `High volume of suspicious activities detected: ${recentActivities.length} in last hour`,
          req
        );
      }

      return activity;
    }

    return null;
  }

  // Monitor file access attempts
  monitorFileAccess(req, filePath) {
    // Check for directory traversal attempts
    if (filePath.includes('..') || filePath.includes('../') || filePath.includes('..\\')) {
      this.logSecurityEvent(
        'directory_traversal_attempt',
        'critical',
        `Directory traversal attempt: ${filePath}`,
        req
      );
      return false; // Block access
    }

    // Check for sensitive file access
    const sensitiveFiles = [
      'package.json',
      '.env',
      'config.json',
      'secrets',
      'private'
    ];

    const fileName = path.basename(filePath).toLowerCase();
    if (sensitiveFiles.some(sensitive => fileName.includes(sensitive))) {
      this.logSecurityEvent(
        'sensitive_file_access',
        'high',
        `Attempt to access sensitive file: ${fileName}`,
        req
      );
    }

    return true; // Allow access
  }

  // Monitor rate limiting violations
  recordRateLimitViolation(req, limitType) {
    this.logSecurityEvent(
      'rate_limit_violation',
      'medium',
      `Rate limit exceeded for ${limitType}`,
      req
    );
  }

  // Monitor authentication anomalies
  monitorAuthAnomaly(req, anomalyType, details) {
    const severity = anomalyType === 'invalid_token' ? 'medium' :
                    anomalyType === 'expired_token' ? 'low' : 'high';

    this.logSecurityEvent(
      'authentication_anomaly',
      severity,
      `${anomalyType}: ${details}`,
      req
    );
  }

  // Monitor data access patterns
  monitorDataAccess(req, operation, resource) {
    // Track unusual data access patterns
    const accessPattern = {
      timestamp: Date.now(),
      operation,
      resource,
      ip: req.ip,
      userId: req.user?.id || 'anonymous'
    };

    // In production, you might want to analyze patterns for anomalies
    // For now, just log high-volume access from single IP
    const recentAccess = this.securityEvents.filter(
      event => event.type === 'data_access' &&
               event.ip === req.ip &&
               Date.now() - new Date(event.timestamp).getTime() < 3600000 // Last hour
    );

    if (recentAccess.length > 100) { // Arbitrary threshold
      this.logSecurityEvent(
        'high_data_access_volume',
        'medium',
        `High volume of data access from IP: ${req.ip} (${recentAccess.length} requests/hour)`,
        req
      );
    }
  }

  // Generate security report
  generateSecurityReport(timeRange = 24 * 60 * 60 * 1000) { // 24 hours
    const cutoffTime = Date.now() - timeRange;

    const report = {
      timestamp: new Date().toISOString(),
      timeRange: `${timeRange / (1000 * 60 * 60)} hours`,
      summary: {
        totalEvents: this.securityEvents.length,
        criticalEvents: this.securityEvents.filter(e => e.severity === 'critical').length,
        highEvents: this.securityEvents.filter(e => e.severity === 'high').length,
        mediumEvents: this.securityEvents.filter(e => e.severity === 'medium').length,
        lowEvents: this.securityEvents.filter(e => e.severity === 'low').length
      },
      eventsByType: {},
      eventsByIP: {},
      recentEvents: [],
      failedLoginAttempts: {},
      suspiciousActivities: this.suspiciousActivities.filter(a => a.timestamp > cutoffTime).length
    };

    // Group events by type and IP
    this.securityEvents.forEach(event => {
      if (new Date(event.timestamp).getTime() > cutoffTime) {
        // Events by type
        report.eventsByType[event.type] = (report.eventsByType[event.type] || 0) + 1;

        // Events by IP
        report.eventsByIP[event.ip] = (report.eventsByIP[event.ip] || 0) + 1;

        // Recent events (last 10)
        if (report.recentEvents.length < 10) {
          report.recentEvents.push(event);
        }
      }
    });

    // Failed login summary
    for (const [key, attempts] of this.failedLoginAttempts) {
      const recentAttempts = attempts.filter(a => a.timestamp > cutoffTime);
      if (recentAttempts.length > 0) {
        report.failedLoginAttempts[key] = recentAttempts.length;
      }
    }

    return report;
  }

  // Check for intrusion patterns
  detectIntrusionPatterns() {
    const patterns = {
      bruteForce: [],
      sqlInjection: [],
      xss: [],
      directoryTraversal: []
    };

    // Analyze recent events for patterns
    const recentEvents = this.securityEvents.filter(
      event => Date.now() - new Date(event.timestamp).getTime() < 3600000 // Last hour
    );

    recentEvents.forEach(event => {
      switch (event.type) {
        case 'brute_force_attempt':
          patterns.bruteForce.push(event);
          break;
        case 'sql_injection_attempt':
          patterns.sqlInjection.push(event);
          break;
        case 'xss_attempt':
          patterns.xss.push(event);
          break;
        case 'directory_traversal_attempt':
          patterns.directoryTraversal.push(event);
          break;
      }
    });

    // Alert on detected patterns
    Object.entries(patterns).forEach(([pattern, events]) => {
      if (events.length > 3) { // Threshold for pattern detection
        this.logSecurityEvent(
          'intrusion_pattern_detected',
          'critical',
          `Intrusion pattern detected: ${pattern} (${events.length} incidents in last hour)`,
          null
        );
      }
    });

    return patterns;
  }

  startSecurityMonitoring() {
    // Check for intrusion patterns every 15 minutes
    setInterval(() => {
      try {
        this.detectIntrusionPatterns();
      } catch (error) {
        console.error('Intrusion pattern detection failed:', error);
      }
    }, 15 * 60 * 1000);

    // Clean up old data every hour
    setInterval(() => {
      try {
        const cutoffTime = Date.now() - (7 * 24 * 60 * 60 * 1000); // 7 days

        // Clean old security events
        this.securityEvents = this.securityEvents.filter(
          event => new Date(event.timestamp).getTime() > cutoffTime
        );

        // Clean old failed login attempts (older than 24 hours)
        const loginCutoff = Date.now() - (24 * 60 * 60 * 1000);
        for (const [key, attempts] of this.failedLoginAttempts) {
          const recentAttempts = attempts.filter(a => a.timestamp > loginCutoff);
          if (recentAttempts.length === 0) {
            this.failedLoginAttempts.delete(key);
          } else {
            this.failedLoginAttempts.set(key, recentAttempts);
          }
        }

        // Clean old suspicious activities
        this.suspiciousActivities = this.suspiciousActivities.filter(
          activity => activity.timestamp > cutoffTime
        );

      } catch (error) {
        console.error('Security data cleanup failed:', error);
      }
    }, 60 * 60 * 1000);
  }

  // Get security status
  getSecurityStatus() {
    return {
      timestamp: new Date().toISOString(),
      totalEvents: this.securityEvents.length,
      activeFailedLoginAttempts: this.failedLoginAttempts.size,
      suspiciousActivitiesCount: this.suspiciousActivities.length,
      recentSecurityReport: this.generateSecurityReport(60 * 60 * 1000), // Last hour
      intrusionPatterns: this.detectIntrusionPatterns()
    };
  }

  // Middleware for request security monitoring
  securityMiddleware() {
    return (req, res, next) => {
      // Monitor for suspicious activity
      this.detectSuspiciousActivity(req);

      // Monitor data access
      if (req.url.includes('/api/')) {
        this.monitorDataAccess(req, req.method, req.url);
      }

      next();
    };
  }
}

module.exports = new SecurityMonitor();