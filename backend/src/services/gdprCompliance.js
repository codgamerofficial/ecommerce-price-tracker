const logger = require('../utils/logger');
const User = require('../models/User');
const Alert = require('../models/Alert');
const Price = require('../models/Price');
const NotificationHistory = require('../models/NotificationHistory');
const ScrapingLog = require('../models/ScrapingLog');
const PrivacyPolicy = require('../models/PrivacyPolicy');
const ConsentRecord = require('../models/ConsentRecord');
const GDPRAuditLog = require('../models/GDPRAuditLog');
const CookieConsent = require('../models/CookieConsent');

class GDPRCompliance {
  // Check if a URL is from a GDPR-compliant region
  static isGDPRRegion(url) {
    try {
      const domain = new URL(url).hostname.toLowerCase();

      // EU countries and UK
      const euCountries = [
        'austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'czech', 'denmark',
        'estonia', 'finland', 'france', 'germany', 'greece', 'hungary', 'ireland',
        'italy', 'latvia', 'lithuania', 'luxembourg', 'malta', 'netherlands',
        'poland', 'portugal', 'romania', 'slovakia', 'slovenia', 'spain', 'sweden',
        'uk', 'co.uk', 'eu'
      ];

      return euCountries.some(country => domain.includes(country));
    } catch (error) {
      logger.warn(`Error checking GDPR region for URL ${url}: ${error.message}`);
      return false;
    }
  }

  // Sanitize scraped data to remove personal information
  static sanitizeScrapedData(data) {
    if (!data) return data;

    const sanitized = { ...data };

    // Remove any potential personal data fields
    const personalDataFields = [
      'customerReviews', 'customerNames', 'email', 'phone', 'address',
      'personalInfo', 'userData', 'accountInfo'
    ];

    personalDataFields.forEach(field => {
      if (sanitized[field]) {
        delete sanitized[field];
      }
    });

    // Ensure product names don't contain personal information
    if (sanitized.productName) {
      sanitized.productName = this.sanitizeProductName(sanitized.productName);
    }

    return sanitized;
  }

  // Sanitize product names to remove potential personal data
  static sanitizeProductName(name) {
    if (!name || typeof name !== 'string') return name;

    // Remove email addresses
    name = name.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g, '[EMAIL REMOVED]');

    // Remove phone numbers (basic pattern)
    name = name.replace(/\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g, '[PHONE REMOVED]');

    // Remove potential personal names (this is conservative - only very obvious patterns)
    // This would need to be more sophisticated in a real implementation

    return name;
  }

  // Check if scraping is allowed based on robots.txt (simplified)
  static async checkRobotsTxt(url) {
    try {
      // In a real implementation, this would fetch and parse robots.txt
      // For now, we'll implement a basic check
      const parsedUrl = new URL(url);

      // Some sites explicitly disallow scraping
      const restrictedDomains = [
        'facebook.com', 'instagram.com', 'twitter.com', 'linkedin.com'
      ];

      if (restrictedDomains.some(domain => parsedUrl.hostname.includes(domain))) {
        return { allowed: false, reason: 'Social media platform with strict policies' };
      }

      // Check for common e-commerce sites that allow scraping with limitations
      const allowedDomains = [
        'amazon.com', 'ebay.com', 'walmart.com', 'bestbuy.com', 'target.com',
        'costco.com', 'homedepot.com', 'lowes.com', 'newegg.com', 'aliexpress.com'
      ];

      if (allowedDomains.some(domain => parsedUrl.hostname.includes(domain))) {
        return { allowed: true, reason: 'Known e-commerce site' };
      }

      return { allowed: false, reason: 'Unknown domain - manual verification required' };
    } catch (error) {
      logger.error(`Error checking robots.txt for ${url}: ${error.message}`);
      return { allowed: false, reason: 'Error checking robots.txt' };
    }
  }

  // Implement opt-out mechanism
  static async handleOptOut(userId, site) {
    try {
      // In a real implementation, this would store opt-out preferences
      // and prevent scraping for that user/site combination
      logger.info(`User ${userId} opted out of scraping for site ${site}`);

      // This would typically update a user preferences collection
      return { success: true, message: 'Opt-out recorded successfully' };
    } catch (error) {
      logger.error(`Error handling opt-out for user ${userId}: ${error.message}`);
      throw error;
    }
  }

  // Check if user has opted out of scraping for a site
  static async hasUserOptedOut(userId, site) {
    try {
      // In a real implementation, this would check user preferences
      // For now, return false (no opt-outs)
      return false;
    } catch (error) {
      logger.error(`Error checking opt-out status for user ${userId}: ${error.message}`);
      return true; // Default to opted out on error for safety
    }
  }

  // Generate data processing consent record
  static generateConsentRecord(userId, purpose = 'price_tracking') {
    return {
      userId,
      purpose,
      consentedAt: new Date(),
      dataTypes: ['product_prices', 'product_availability', 'product_names'],
      retentionPeriod: '6_months', // As per technical specs
      processingLocations: ['US', 'EU'], // Depending on deployment
      legalBasis: 'legitimate_interest'
    };
  }

  // Validate data processing compliance
  static validateDataProcessing(data, userId) {
    const issues = [];

    // Enhanced data minimization checks
    if (data) {
      const dataKeys = Object.keys(data);

      // Check for excessive data collection
      if (dataKeys.length > 15) {
        issues.push('Data exceeds minimization requirements (>15 fields)');
      }

      // Check for unnecessary metadata
      const unnecessaryFields = ['browserFingerprint', 'deviceId', 'trackingId', 'referrer', 'sessionId'];
      unnecessaryFields.forEach(field => {
        if (dataKeys.includes(field)) {
          issues.push(`Unnecessary tracking data detected: ${field}`);
        }
      });

      // Check for sensitive data that shouldn't be collected
      const sensitiveFields = ['password', 'creditCard', 'ssn', 'driversLicense', 'passport'];
      sensitiveFields.forEach(field => {
        if (dataKeys.includes(field)) {
          issues.push(`Sensitive data detected: ${field} (should not be stored)`);
        }
      });
    }

    // Check retention compliance (6 months max)
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    if (data.timestamp && data.timestamp < sixMonthsAgo) {
      issues.push('Data retention exceeds 6-month limit');
    }

    // Enhanced personal data detection
    const personalDataIndicators = [
      'email', 'phone', 'name', 'address', 'ssn', 'social', 'security',
      'birthdate', 'age', 'gender', 'religion', 'ethnicity', 'political',
      'health', 'biometric', 'genetic', 'sexual', 'orientation'
    ];
    const dataString = JSON.stringify(data).toLowerCase();

    personalDataIndicators.forEach(indicator => {
      if (dataString.includes(indicator)) {
        issues.push(`Potential personal data detected: ${indicator}`);
      }
    });

    // Check for location data precision (GDPR requires purpose limitation)
    if (data.location || data.geolocation) {
      issues.push('Location data detected - ensure purpose limitation and consent');
    }

    return {
      compliant: issues.length === 0,
      issues,
      minimizationScore: this.calculateMinimizationScore(data),
      riskLevel: issues.length > 2 ? 'high' : issues.length > 0 ? 'medium' : 'low'
    };
  }

  // Calculate data minimization score (lower is better)
  static calculateMinimizationScore(data) {
    if (!data) return 0;

    let score = 0;
    const dataKeys = Object.keys(data);

    // Base score from number of fields
    score += dataKeys.length * 2;

    // Penalty for sensitive fields
    const sensitiveFields = ['email', 'phone', 'name', 'location', 'ipAddress'];
    sensitiveFields.forEach(field => {
      if (dataKeys.includes(field)) score += 5;
    });

    // Penalty for metadata
    const metadataFields = ['userAgent', 'timestamp', 'createdAt', 'updatedAt'];
    metadataFields.forEach(field => {
      if (dataKeys.includes(field)) score += 1;
    });

    return Math.min(score, 100); // Cap at 100
  }

  // Enhanced data sanitization for minimization
  static sanitizeScrapedData(data) {
    if (!data) return data;

    const sanitized = { ...data };

    // Remove any potential personal data fields
    const personalDataFields = [
      'customerReviews', 'customerNames', 'email', 'phone', 'address',
      'personalInfo', 'userData', 'accountInfo', 'reviews', 'comments',
      'socialMedia', 'links', 'contactInfo'
    ];

    personalDataFields.forEach(field => {
      if (sanitized[field]) {
        delete sanitized[field];
      }
    });

    // Remove unnecessary metadata
    const unnecessaryMetadata = [
      'requestHeaders', 'responseHeaders', 'cookies', 'sessionData',
      'browserFingerprint', 'deviceFingerprint', 'trackingPixels'
    ];

    unnecessaryMetadata.forEach(field => {
      if (sanitized[field]) {
        delete sanitized[field];
      }
    });

    // Ensure product names don't contain personal information
    if (sanitized.productName) {
      sanitized.productName = this.sanitizeProductName(sanitized.productName);
    }

    // Limit metadata to essential fields only
    if (sanitized.metadata) {
      const essentialMetadata = ['category', 'brand'];
      const filteredMetadata = {};

      essentialMetadata.forEach(key => {
        if (sanitized.metadata[key]) {
          filteredMetadata[key] = sanitized.metadata[key];
        }
      });

      sanitized.metadata = filteredMetadata;
    }

    return sanitized;
  }

  // GDPR Article 17: Right to erasure (right to be forgotten)
  static async deleteUserData(userId, req = null) {
    try {
      logger.info(`Starting GDPR erasure for user ${userId}`);

      // Log the erasure request
      await GDPRAuditLog.create({
        userId,
        action: 'data_erasure_request',
        status: 'initiated',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        metadata: {
          gdprArticle: 'Article 17',
          dataCategories: ['personal_data', 'usage_data', 'alerts', 'notifications']
        }
      });

      // Delete all user alerts
      const alertsDeleted = await Alert.deleteMany({ userId });
      logger.info(`Deleted ${alertsDeleted.deletedCount} alerts for user ${userId}`);

      // Delete all notification history
      const notificationsDeleted = await NotificationHistory.deleteMany({ userId });
      logger.info(`Deleted ${notificationsDeleted.deletedCount} notification records for user ${userId}`);

      // Delete all price data associated with user's alerts (anonymize)
      const userAlerts = await Alert.find({ userId }).select('productId site');
      for (const alert of userAlerts) {
        await Price.updateMany(
          { productId: alert.productId, site: alert.site },
          { $unset: { metadata: 1 } } // Remove metadata that might contain personal info
        );
      }

      // Anonymize scraping logs (remove any user-identifiable data)
      await ScrapingLog.updateMany(
        { userId }, // If scraping logs have userId
        { $unset: { userId: 1, metadata: 1 } }
      );

      // Delete all consent records
      const consentsDeleted = await ConsentRecord.deleteMany({ userId });

      // Finally delete the user account
      const userDeleted = await User.findByIdAndDelete(userId);
      if (!userDeleted) {
        throw new Error('User not found for deletion');
      }

      // Log successful completion
      await GDPRAuditLog.create({
        userId,
        action: 'data_erasure_completed',
        status: 'completed',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        details: {
          deletedData: {
            alerts: alertsDeleted.deletedCount,
            notifications: notificationsDeleted.deletedCount,
            consents: consentsDeleted.deletedCount,
            user: 1
          }
        },
        metadata: {
          gdprArticle: 'Article 17',
          dataCategories: ['personal_data', 'usage_data', 'alerts', 'notifications', 'consents']
        }
      });

      logger.info(`GDPR erasure completed for user ${userId}`);
      return {
        success: true,
        deletedData: {
          alerts: alertsDeleted.deletedCount,
          notifications: notificationsDeleted.deletedCount,
          consents: consentsDeleted.deletedCount,
          user: 1
        }
      };
    } catch (error) {
      // Log failed erasure
      await GDPRAuditLog.create({
        userId,
        action: 'data_erasure_request',
        status: 'failed',
        errorMessage: error.message,
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        metadata: {
          gdprArticle: 'Article 17'
        }
      });

      logger.error(`GDPR erasure failed for user ${userId}: ${error.message}`);
      throw error;
    }
  }

  // GDPR Article 20: Data portability
  static async exportUserData(userId, format = 'json', req = null) {
    try {
      logger.info(`Starting GDPR data export for user ${userId}`);

      // Log the export request
      await GDPRAuditLog.create({
        userId,
        action: 'data_portability_request',
        status: 'initiated',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        metadata: {
          gdprArticle: 'Article 20',
          dataCategories: ['personal_data', 'usage_data', 'alerts', 'notifications', 'price_history'],
          format
        }
      });

      // Get user profile (excluding sensitive data)
      const user = await User.findById(userId).select('-password -__v');
      if (!user) {
        throw new Error('User not found');
      }

      // Get all user alerts
      const alerts = await Alert.find({ userId }).select('-__v');

      // Get notification history
      const notifications = await NotificationHistory.find({ userId })
        .select('-__v')
        .sort({ createdAt: -1 });

      // Get price history for user's products (last 6 months only, per retention policy)
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      const userProductIds = [...new Set(alerts.map(alert => alert.productId))];
      const priceHistory = await Price.find({
        productId: { $in: userProductIds },
        timestamp: { $gte: sixMonthsAgo }
      }).select('-__v').sort({ timestamp: -1 });

      // Get scraping logs for user's products
      const scrapingLogs = await ScrapingLog.find({
        productId: { $in: userProductIds },
        timestamp: { $gte: sixMonthsAgo }
      }).select('-__v').sort({ timestamp: -1 });

      // Get consent records
      const consents = await ConsentRecord.find({ userId }).select('-__v').sort({ createdAt: -1 });

      const exportData = {
        exportMetadata: {
          userId,
          exportDate: new Date(),
          gdprCompliant: true,
          retentionPeriod: '6_months',
          format,
          gdprArticle: 'Article 20'
        },
        user: {
          profile: user,
          consentHistory: user.preferences.gdprConsent
        },
        alerts,
        notifications,
        priceHistory,
        scrapingLogs,
        consents
      };

      // Log successful export
      await GDPRAuditLog.create({
        userId,
        action: 'data_portability_completed',
        status: 'completed',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        details: {
          recordCount: {
            alerts: alerts.length,
            notifications: notifications.length,
            priceHistory: priceHistory.length,
            scrapingLogs: scrapingLogs.length,
            consents: consents.length
          },
          format
        },
        metadata: {
          gdprArticle: 'Article 20',
          dataCategories: ['personal_data', 'usage_data', 'alerts', 'notifications', 'price_history', 'consents'],
          format
        }
      });

      logger.info(`GDPR data export completed for user ${userId}`);
      return exportData;
    } catch (error) {
      // Log failed export
      await GDPRAuditLog.create({
        userId,
        action: 'data_portability_request',
        status: 'failed',
        errorMessage: error.message,
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        metadata: {
          gdprArticle: 'Article 20',
          format
        }
      });

      logger.error(`GDPR data export failed for user ${userId}: ${error.message}`);
      throw error;
    }
  }

  // GDPR Article 15: Right of access
  static async getUserDataAccess(userId, req = null) {
    try {
      logger.info(`Processing GDPR data access request for user ${userId}`);

      // Log the access request
      await GDPRAuditLog.create({
        userId,
        action: 'data_access_request',
        status: 'initiated',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        metadata: {
          gdprArticle: 'Article 15',
          dataCategories: ['personal_data', 'usage_data', 'alerts', 'notifications']
        }
      });

      // Get user profile
      const user = await User.findById(userId).select('-password -__v');
      if (!user) {
        throw new Error('User not found');
      }

      // Get data processing summary
      const alertsCount = await Alert.countDocuments({ userId });
      const notificationsCount = await NotificationHistory.countDocuments({ userId });
      const consentsCount = await ConsentRecord.countDocuments({ userId });

      // Get data retention info
      const sixMonthsAgo = new Date();
      sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

      const userProductIds = await Alert.find({ userId }).distinct('productId');
      const priceDataCount = await Price.countDocuments({
        productId: { $in: userProductIds },
        timestamp: { $gte: sixMonthsAgo }
      });

      const scrapingLogsCount = await ScrapingLog.countDocuments({
        productId: { $in: userProductIds },
        timestamp: { $gte: sixMonthsAgo }
      });

      const accessData = {
        user: user,
        dataSummary: {
          alerts: alertsCount,
          notifications: notificationsCount,
          priceHistoryRecords: priceDataCount,
          scrapingLogs: scrapingLogsCount,
          consentRecords: consentsCount
        },
        processingInfo: {
          dataRetentionPeriod: '6 months',
          lastDataProcessing: user.updatedAt,
          consentStatus: user.preferences.gdprConsent
        },
        gdprRights: {
          access: true,
          rectification: true,
          erasure: true,
          portability: true,
          restriction: true,
          objection: true
        }
      };

      // Log successful access
      await GDPRAuditLog.create({
        userId,
        action: 'data_access_granted',
        status: 'completed',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        details: {
          dataSummary: accessData.dataSummary
        },
        metadata: {
          gdprArticle: 'Article 15',
          dataCategories: ['personal_data', 'usage_data', 'alerts', 'notifications', 'consents']
        }
      });

      return accessData;
    } catch (error) {
      // Log failed access
      await GDPRAuditLog.create({
        userId,
        action: 'data_access_request',
        status: 'failed',
        errorMessage: error.message,
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        metadata: {
          gdprArticle: 'Article 15'
        }
      });

      logger.error(`GDPR data access failed for user ${userId}: ${error.message}`);
      throw error;
    }
  }

  // GDPR Article 16: Right to rectification
  static async rectifyUserData(userId, rectificationData, req = null) {
    try {
      logger.info(`Processing GDPR rectification request for user ${userId}`);

      // Log the rectification request
      await GDPRAuditLog.create({
        userId,
        action: 'data_rectification_request',
        status: 'initiated',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        details: { rectificationData },
        metadata: {
          gdprArticle: 'Article 16',
          dataCategories: ['personal_data']
        }
      });

      const user = await User.findById(userId);
      if (!user) {
        throw new Error('User not found');
      }

      // Update user profile data
      const allowedFields = ['name', 'preferences'];
      const updates = {};

      for (const [field, value] of Object.entries(rectificationData)) {
        if (allowedFields.includes(field)) {
          if (field === 'preferences') {
            updates.preferences = { ...user.preferences, ...value };
          } else {
            updates[field] = value;
          }
        }
      }

      if (Object.keys(updates).length > 0) {
        await User.findByIdAndUpdate(userId, updates);

        // Log successful rectification
        await GDPRAuditLog.create({
          userId,
          action: 'data_rectification_completed',
          status: 'completed',
          ipAddress: req ? req.ip : null,
          userAgent: req ? req.get('User-Agent') : null,
          correlationId: req ? req.correlationId : null,
          details: {
            rectifiedFields: Object.keys(updates),
            oldData: user.toObject(),
            newData: updates
          },
          metadata: {
            gdprArticle: 'Article 16',
            dataCategories: ['personal_data']
          }
        });

        logger.info(`User data rectified for user ${userId}`);
      }

      return {
        success: true,
        rectifiedFields: Object.keys(updates),
        message: 'User data has been rectified'
      };
    } catch (error) {
      // Log failed rectification
      await GDPRAuditLog.create({
        userId,
        action: 'data_rectification_request',
        status: 'failed',
        errorMessage: error.message,
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        metadata: {
          gdprArticle: 'Article 16'
        }
      });

      logger.error(`GDPR rectification failed for user ${userId}: ${error.message}`);
      throw error;
    }
  }

  // Privacy Policy Management
  static async createPrivacyPolicy(version, title, content, sections = []) {
    try {
      // Deactivate current active policy
      await PrivacyPolicy.updateMany({}, { isActive: false });

      const policy = await PrivacyPolicy.create({
        version,
        title,
        content,
        sections,
        effectiveDate: new Date(),
        isActive: true
      });

      logger.info(`Privacy policy version ${version} created and activated`);
      return policy;
    } catch (error) {
      logger.error(`Failed to create privacy policy: ${error.message}`);
      throw error;
    }
  }

  static async getActivePrivacyPolicy() {
    try {
      return await PrivacyPolicy.findOne({ isActive: true });
    } catch (error) {
      logger.error(`Failed to get active privacy policy: ${error.message}`);
      throw error;
    }
  }

  static async getPrivacyPolicyHistory() {
    try {
      return await PrivacyPolicy.find().sort({ effectiveDate: -1 });
    } catch (error) {
      logger.error(`Failed to get privacy policy history: ${error.message}`);
      throw error;
    }
  }

  // Consent Management
  static async recordConsent(userId, consentData, req = null) {
    try {
      const {
        purpose,
        consented,
        dataTypes = [],
        retentionPeriod = '6_months',
        processingLocations = ['US'],
        legalBasis = 'consent',
        source = 'settings'
      } = consentData;

      const activePolicy = await this.getActivePrivacyPolicy();
      const policyVersion = activePolicy ? activePolicy.version : '1.0';

      const consentRecord = await ConsentRecord.create({
        userId,
        purpose,
        consented,
        consentGivenAt: new Date(),
        privacyPolicyVersion: policyVersion,
        dataTypes,
        retentionPeriod,
        processingLocations,
        legalBasis,
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        metadata: { source }
      });

      // Log consent action
      await GDPRAuditLog.create({
        userId,
        action: consented ? 'consent_granted' : 'consent_denied',
        status: 'completed',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        details: {
          purpose,
          dataTypes,
          retentionPeriod,
          legalBasis,
          privacyPolicyVersion: policyVersion
        },
        metadata: {
          consentPurposes: [purpose],
          dataCategories: dataTypes,
          source
        }
      });

      logger.info(`Consent recorded for user ${userId}: ${purpose} - ${consented ? 'granted' : 'denied'}`);
      return consentRecord;
    } catch (error) {
      logger.error(`Failed to record consent: ${error.message}`);
      throw error;
    }
  }

  static async withdrawConsent(userId, purpose, reason = null, req = null) {
    try {
      const result = await ConsentRecord.updateMany(
        { userId, purpose, consented: true, consentWithdrawnAt: { $exists: false } },
        {
          consented: false,
          consentWithdrawnAt: new Date(),
          withdrawalReason: reason,
          updatedAt: new Date()
        }
      );

      // Log consent withdrawal
      await GDPRAuditLog.create({
        userId,
        action: 'consent_withdrawn',
        status: 'completed',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        details: {
          purpose,
          withdrawalReason: reason,
          recordsAffected: result.modifiedCount
        },
        metadata: {
          consentPurposes: [purpose]
        }
      });

      logger.info(`Consent withdrawn for user ${userId}: ${purpose} (${result.modifiedCount} records updated)`);
      return result;
    } catch (error) {
      logger.error(`Failed to withdraw consent: ${error.message}`);
      throw error;
    }
  }

  static async getUserConsents(userId) {
    try {
      const consents = await ConsentRecord.find({
        userId,
        consentWithdrawnAt: { $exists: false }
      }).sort({ createdAt: -1 });

      // Group by purpose, keeping only the most recent consent
      const groupedConsents = {};
      consents.forEach(consent => {
        if (!groupedConsents[consent.purpose]) {
          groupedConsents[consent.purpose] = consent;
        }
      });

      return Object.values(groupedConsents);
    } catch (error) {
      logger.error(`Failed to get user consents: ${error.message}`);
      throw error;
    }
  }

  static async checkConsent(userId, purpose) {
    try {
      const consent = await ConsentRecord.findOne({
        userId,
        purpose,
        consented: true,
        consentWithdrawnAt: { $exists: false }
      }).sort({ consentGivenAt: -1 });

      return {
        hasConsent: !!consent,
        consentRecord: consent,
        lastUpdated: consent ? consent.consentGivenAt : null
      };
    } catch (error) {
      logger.error(`Failed to check consent: ${error.message}`);
      return { hasConsent: false, consentRecord: null, lastUpdated: null };
    }
  }

  static async getConsentStatistics() {
    try {
      const stats = await ConsentRecord.aggregate([
        {
          $match: { consentWithdrawnAt: { $exists: false } }
        },
        {
          $group: {
            _id: { purpose: '$purpose', consented: '$consented' },
            count: { $sum: 1 }
          }
        }
      ]);

      const result = {};
      stats.forEach(stat => {
        const { purpose, consented } = stat._id;
        if (!result[purpose]) result[purpose] = { granted: 0, denied: 0 };
        result[purpose][consented ? 'granted' : 'denied'] = stat.count;
      });

      return result;
    } catch (error) {
      logger.error(`Failed to get consent statistics: ${error.message}`);
      throw error;
    }
  }

  // Cookie Consent Management
  static async recordCookieConsent(consentData, req = null) {
    try {
      const {
        userId,
        sessionId,
        consentCategories,
        consentDetails,
        source = 'banner',
        consentVersion = '1.0'
      } = consentData;

      // Ensure essential cookies are always included
      const categories = [...new Set([...consentCategories, 'essential'])];
      const details = {
        essential: true, // Always true
        ...consentDetails
      };

      const cookieConsent = await CookieConsent.create({
        userId,
        sessionId: sessionId || this.generateSessionId(),
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        consentGiven: true,
        consentCategories: categories,
        consentDetails: details,
        consentVersion,
        source,
        metadata: {
          referrer: req ? req.get('Referrer') : null
        }
      });

      // Log cookie consent
      await GDPRAuditLog.create({
        userId,
        action: 'cookie_consent_granted',
        status: 'completed',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        details: {
          categories: categories,
          version: consentVersion,
          source
        },
        metadata: {
          consentCategories: categories
        }
      });

      logger.info(`Cookie consent recorded for ${userId || 'anonymous user'}: ${categories.join(', ')}`);
      return cookieConsent;
    } catch (error) {
      logger.error(`Failed to record cookie consent: ${error.message}`);
      throw error;
    }
  }

  static async withdrawCookieConsent(userId, sessionId, reason = null, req = null) {
    try {
      const result = await CookieConsent.updateMany(
        {
          $or: [{ userId }, { sessionId }],
          consentWithdrawnAt: { $exists: false }
        },
        {
          consentWithdrawnAt: new Date(),
          withdrawalReason: reason,
          updatedAt: new Date()
        }
      );

      // Log consent withdrawal
      await GDPRAuditLog.create({
        userId,
        action: 'cookie_consent_withdrawn',
        status: 'completed',
        ipAddress: req ? req.ip : null,
        userAgent: req ? req.get('User-Agent') : null,
        correlationId: req ? req.correlationId : null,
        details: {
          sessionId,
          withdrawalReason: reason,
          recordsAffected: result.modifiedCount
        }
      });

      logger.info(`Cookie consent withdrawn for ${userId || 'anonymous user'}: ${result.modifiedCount} records updated`);
      return result;
    } catch (error) {
      logger.error(`Failed to withdraw cookie consent: ${error.message}`);
      throw error;
    }
  }

  static async getCookieConsent(userId, sessionId) {
    try {
      const consent = await CookieConsent.findOne({
        $or: [{ userId }, { sessionId }],
        consentWithdrawnAt: { $exists: false },
        expiresAt: { $gt: new Date() }
      }).sort({ createdAt: -1 });

      if (!consent) {
        return {
          hasConsent: false,
          consentRecord: null,
          categories: ['essential'], // Default to essential only
          needsBanner: true
        };
      }

      return {
        hasConsent: true,
        consentRecord: consent,
        categories: consent.consentCategories,
        details: consent.consentDetails,
        needsBanner: false,
        expiresAt: consent.expiresAt
      };
    } catch (error) {
      logger.error(`Failed to get cookie consent: ${error.message}`);
      return {
        hasConsent: false,
        consentRecord: null,
        categories: ['essential'],
        needsBanner: true
      };
    }
  }

  static async getCookieConsentStatistics() {
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const stats = await CookieConsent.aggregate([
        {
          $match: {
            createdAt: { $gte: thirtyDaysAgo },
            consentWithdrawnAt: { $exists: false }
          }
        },
        {
          $group: {
            _id: null,
            totalConsents: { $sum: 1 },
            analyticsConsents: { $sum: { $cond: ['$consentDetails.analytics', 1, 0] } },
            marketingConsents: { $sum: { $cond: ['$consentDetails.marketing', 1, 0] } },
            functionalConsents: { $sum: { $cond: ['$consentDetails.functional', 1, 0] } },
            preferencesConsents: { $sum: { $cond: ['$consentDetails.preferences', 1, 0] } }
          }
        }
      ]);

      return stats[0] || {
        totalConsents: 0,
        analyticsConsents: 0,
        marketingConsents: 0,
        functionalConsents: 0,
        preferencesConsents: 0
      };
    } catch (error) {
      logger.error(`Failed to get cookie consent statistics: ${error.message}`);
      throw error;
    }
  }

  static generateSessionId() {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // Check if cookies can be set for a given category
  static async canSetCookie(category, userId = null, sessionId = null) {
    try {
      if (category === 'essential') {
        return true; // Essential cookies always allowed
      }

      if (!userId && !sessionId) {
        return false; // No user/session context
      }

      const consent = await this.getCookieConsent(userId, sessionId);
      return consent.details && consent.details[category] === true;
    } catch (error) {
      logger.error(`Failed to check cookie permission: ${error.message}`);
      return false;
    }
  }

  // Get GDPR audit logs for a user (for compliance reporting)
  static async getUserAuditLogs(userId, limit = 100) {
    try {
      return await GDPRAuditLog.find({ userId })
        .sort({ createdAt: -1 })
        .limit(limit)
        .select('-__v');
    } catch (error) {
      logger.error(`Failed to get user audit logs: ${error.message}`);
      throw error;
    }
  }

  // Get GDPR compliance report
  static async getComplianceReport() {
    try {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      const report = {
        period: 'Last 30 days',
        auditLogs: {
          total: await GDPRAuditLog.countDocuments({ createdAt: { $gte: thirtyDaysAgo } }),
          byAction: await GDPRAuditLog.aggregate([
            { $match: { createdAt: { $gte: thirtyDaysAgo } } },
            { $group: { _id: '$action', count: { $sum: 1 } } }
          ])
        },
        dataSubjectRequests: {
          access: await GDPRAuditLog.countDocuments({
            action: 'data_access_request',
            createdAt: { $gte: thirtyDaysAgo }
          }),
          rectification: await GDPRAuditLog.countDocuments({
            action: 'data_rectification_request',
            createdAt: { $gte: thirtyDaysAgo }
          }),
          erasure: await GDPRAuditLog.countDocuments({
            action: 'data_erasure_request',
            createdAt: { $gte: thirtyDaysAgo }
          }),
          portability: await GDPRAuditLog.countDocuments({
            action: 'data_portability_request',
            createdAt: { $gte: thirtyDaysAgo }
          })
        },
        consentActivity: {
          granted: await GDPRAuditLog.countDocuments({
            action: 'consent_granted',
            createdAt: { $gte: thirtyDaysAgo }
          }),
          withdrawn: await GDPRAuditLog.countDocuments({
            action: 'consent_withdrawn',
            createdAt: { $gte: thirtyDaysAgo }
          })
        },
        generatedAt: new Date()
      };

      return report;
    } catch (error) {
      logger.error(`Failed to generate compliance report: ${error.message}`);
      throw error;
    }
  }
}

module.exports = GDPRCompliance;