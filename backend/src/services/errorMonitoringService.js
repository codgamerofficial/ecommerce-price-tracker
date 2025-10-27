const logger = require('../utils/logger');
const nodemailer = require('nodemailer');

// Error monitoring and alerting service
class ErrorMonitoringService {
  constructor() {
    this.errorCounts = new Map();
    this.alertThresholds = {
      error: 10, // Alert if more than 10 errors in 5 minutes
      critical: 5, // Alert if more than 5 critical errors in 5 minutes
      scraping: 20 // Alert if more than 20 scraping errors in 5 minutes
    };
    this.alertCooldown = 5 * 60 * 1000; // 5 minutes cooldown between alerts
    this.lastAlertTime = new Map();

    // Email transporter for alerts
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });

    // Clean up old error counts every 5 minutes
    setInterval(() => this.cleanup(), 5 * 60 * 1000);
  }

  // Track error occurrence
  trackError(error, req = null) {
    const errorKey = this.getErrorKey(error);
    const currentCount = this.errorCounts.get(errorKey) || 0;
    this.errorCounts.set(errorKey, currentCount + 1);

    // Check if we should send an alert
    this.checkAlertThreshold(error, errorKey, currentCount + 1, req);
  }

  // Get error key for tracking
  getErrorKey(error) {
    const timestamp = Math.floor(Date.now() / (5 * 60 * 1000)); // 5-minute windows
    const errorType = this.categorizeError(error);
    return `${errorType}_${timestamp}`;
  }

  // Categorize error type
  categorizeError(error) {
    if (error.code === 'SCRAPING_ERROR' || error.name === 'ScrapingError') {
      return 'scraping';
    }
    if (error.code === 'DATABASE_ERROR' || error.name === 'DatabaseError') {
      return 'database';
    }
    if (error.statusCode >= 500 || error.code === 'INTERNAL_SERVER_ERROR') {
      return 'critical';
    }
    return 'error';
  }

  // Check if alert threshold is exceeded
  checkAlertThreshold(error, errorKey, count, req) {
    const errorType = this.categorizeError(error);
    const threshold = this.alertThresholds[errorType];

    if (count >= threshold) {
      const lastAlert = this.lastAlertTime.get(errorType);
      const now = Date.now();

      if (!lastAlert || (now - lastAlert) > this.alertCooldown) {
        this.sendAlert(errorType, count, error, req);
        this.lastAlertTime.set(errorType, now);
      }
    }
  }

  // Send alert notification
  async sendAlert(errorType, count, error, req) {
    const alertData = {
      type: errorType,
      count,
      error: {
        message: error.message,
        code: error.code,
        stack: error.stack
      },
      timestamp: new Date().toISOString(),
      request: req ? {
        method: req.method,
        url: req.url,
        ip: req.ip,
        userId: req.user ? req.user.id : null,
        correlationId: req.correlationId
      } : null
    };

    logger.error(`Alert triggered: ${errorType} errors exceeded threshold`, alertData);

    // Send email alert if configured
    if (process.env.ALERT_EMAIL_RECIPIENTS) {
      try {
        await this.sendEmailAlert(alertData);
      } catch (emailError) {
        logger.error('Failed to send email alert', { emailError: emailError.message });
      }
    }

    // Here you could also integrate with external monitoring services
    // like Sentry, DataDog, or New Relic
  }

  // Send email alert
  async sendEmailAlert(alertData) {
    const recipients = process.env.ALERT_EMAIL_RECIPIENTS.split(',');

    const mailOptions = {
      from: process.env.SMTP_USER,
      to: recipients,
      subject: `🚨 Price Tracker Alert: ${alertData.type.toUpperCase()} Error Threshold Exceeded`,
      html: this.generateAlertEmailHtml(alertData)
    };

    await this.transporter.sendMail(mailOptions);
  }

  // Generate HTML email content
  generateAlertEmailHtml(alertData) {
    return `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #d32f2f;">🚨 Price Tracker Alert</h2>
        <div style="background-color: #fff3e0; padding: 20px; border-radius: 5px; margin: 20px 0;">
          <h3>Error Type: ${alertData.type.toUpperCase()}</h3>
          <p><strong>Count:</strong> ${alertData.count} errors in the last 5 minutes</p>
          <p><strong>Timestamp:</strong> ${alertData.timestamp}</p>
          <p><strong>Error Message:</strong> ${alertData.error.message}</p>
          <p><strong>Error Code:</strong> ${alertData.error.code || 'N/A'}</p>
          ${alertData.request ? `
            <h4>Request Details:</h4>
            <ul>
              <li><strong>Method:</strong> ${alertData.request.method}</li>
              <li><strong>URL:</strong> ${alertData.request.url}</li>
              <li><strong>IP:</strong> ${alertData.request.ip}</li>
              <li><strong>User ID:</strong> ${alertData.request.userId || 'N/A'}</li>
              <li><strong>Correlation ID:</strong> ${alertData.request.correlationId}</li>
            </ul>
          ` : ''}
        </div>
        <p style="color: #666; font-size: 12px;">
          This is an automated alert from the Price Tracker monitoring system.
        </p>
      </div>
    `;
  }

  // Clean up old error counts
  cleanup() {
    const cutoffTime = Math.floor(Date.now() / (5 * 60 * 1000)) - 2; // Keep last 2 windows
    for (const [key] of this.errorCounts) {
      const timestamp = parseInt(key.split('_')[1]);
      if (timestamp < cutoffTime) {
        this.errorCounts.delete(key);
      }
    }
  }

  // Get current error statistics
  getStats() {
    const stats = {};
    for (const [key, count] of this.errorCounts) {
      const [type] = key.split('_');
      stats[type] = (stats[type] || 0) + count;
    }
    return stats;
  }

  // Health check method
  async healthCheck() {
    try {
      // Test email connectivity if configured
      if (process.env.ALERT_EMAIL_RECIPIENTS) {
        await this.transporter.verify();
      }
      return { status: 'healthy', emailConfigured: !!process.env.ALERT_EMAIL_RECIPIENTS };
    } catch (error) {
      return { status: 'unhealthy', error: error.message };
    }
  }
}

module.exports = new ErrorMonitoringService();