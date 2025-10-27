const logger = require('../utils/logger');
const { rateLimitDelay } = require('../config/scraping');

class RateLimiter {
  constructor() {
    this.requests = new Map(); // site -> timestamp[]
    this.globalRequests = []; // global request timestamps
    this.userNotifications = new Map(); // userId -> timestamp[]
  }

  // Check if we can make a request for a specific site
  canMakeRequest(site) {
    const now = Date.now();
    const siteRequests = this.requests.get(site) || [];

    // Clean old requests (older than 1 minute)
    const recentRequests = siteRequests.filter(timestamp => now - timestamp < 60000);

    // Site-specific rate limiting: max 30 requests per minute per site
    if (recentRequests.length >= 30) {
      return false;
    }

    // Global rate limiting: max 100 requests per minute total
    const recentGlobalRequests = this.globalRequests.filter(timestamp => now - timestamp < 60000);
    if (recentGlobalRequests.length >= 100) {
      return false;
    }

    return true;
  }

  // Record a request
  recordRequest(site) {
    const now = Date.now();

    // Record site-specific request
    if (!this.requests.has(site)) {
      this.requests.set(site, []);
    }
    this.requests.get(site).push(now);

    // Record global request
    this.globalRequests.push(now);

    // Clean up old entries periodically
    this.cleanup();
  }

  // Wait for rate limit to allow next request
  async waitForNextRequest(site) {
    while (!this.canMakeRequest(site)) {
      const waitTime = Math.max(rateLimitDelay, 1000); // Minimum 1 second
      logger.debug(`Rate limit reached for ${site}, waiting ${waitTime}ms`);
      await this.delay(waitTime);
    }

    this.recordRequest(site);
  }

  // Clean up old request records
  cleanup() {
    const now = Date.now();
    const oneMinuteAgo = now - 60000;

    // Clean site-specific requests
    for (const [site, timestamps] of this.requests.entries()) {
      const recentTimestamps = timestamps.filter(timestamp => timestamp > oneMinuteAgo);
      if (recentTimestamps.length === 0) {
        this.requests.delete(site);
      } else {
        this.requests.set(site, recentTimestamps);
      }
    }

    // Clean global requests
    this.globalRequests = this.globalRequests.filter(timestamp => timestamp > oneMinuteAgo);
  }

  // Get current rate limit status
  getStatus() {
    const now = Date.now();
    const oneMinuteAgo = now - 60000;

    const siteStats = {};
    for (const [site, timestamps] of this.requests.entries()) {
      const recentRequests = timestamps.filter(timestamp => timestamp > oneMinuteAgo);
      siteStats[site] = recentRequests.length;
    }

    const globalRecentRequests = this.globalRequests.filter(timestamp => timestamp > oneMinuteAgo);

    return {
      globalRequestsLastMinute: globalRecentRequests.length,
      siteRequestsLastMinute: siteStats,
      globalLimit: 100,
      siteLimit: 30
    };
  }

  // Check notification rate limit for a user
  checkNotificationLimit(userId) {
    const now = Date.now();
    const userNotifications = this.userNotifications.get(userId) || [];

    // Clean old notifications (older than 1 hour)
    const recentNotifications = userNotifications.filter(timestamp => now - timestamp < 3600000);

    // Max 10 notifications per hour per user
    if (recentNotifications.length >= 10) {
      return false;
    }

    return true;
  }

  // Record a notification sent to a user
  recordNotification(userId) {
    const now = Date.now();

    if (!this.userNotifications.has(userId)) {
      this.userNotifications.set(userId, []);
    }
    this.userNotifications.get(userId).push(now);

    // Clean up old entries
    this.cleanupNotifications();
  }

  // Clean up old notification records
  cleanupNotifications() {
    const now = Date.now();
    const oneHourAgo = now - 3600000;

    for (const [userId, timestamps] of this.userNotifications.entries()) {
      const recentTimestamps = timestamps.filter(timestamp => timestamp > oneHourAgo);
      if (recentTimestamps.length === 0) {
        this.userNotifications.delete(userId);
      } else {
        this.userNotifications.set(userId, recentTimestamps);
      }
    }
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = RateLimiter;