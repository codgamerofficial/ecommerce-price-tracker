const PrivacyPolicy = require('../models/PrivacyPolicy');
const ConsentRecord = require('../models/ConsentRecord');
const GDPRCompliance = require('../services/gdprCompliance');
const logger = require('../utils/logger');

// @desc    Get active privacy policy
// @route   GET /api/privacy/policy
// @access  Public
const getActivePrivacyPolicy = async (req, res) => {
  try {
    const policy = await GDPRCompliance.getActivePrivacyPolicy();

    if (!policy) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'POLICY_NOT_FOUND',
          message: 'No active privacy policy found'
        }
      });
    }

    res.json({
      success: true,
      data: policy
    });
  } catch (error) {
    logger.error('Get active privacy policy error:', error);
    throw error;
  }
};

// @desc    Get privacy policy history
// @route   GET /api/privacy/policy/history
// @access  Public
const getPrivacyPolicyHistory = async (req, res) => {
  try {
    const policies = await GDPRCompliance.getPrivacyPolicyHistory();

    res.json({
      success: true,
      data: policies
    });
  } catch (error) {
    logger.error('Get privacy policy history error:', error);
    throw error;
  }
};

// @desc    Create new privacy policy (Admin only)
// @route   POST /api/privacy/policy
// @access  Private/Admin
const createPrivacyPolicy = async (req, res) => {
  try {
    const { version, title, content, sections } = req.body;

    if (!version || !title || !content) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_REQUIRED_FIELDS',
          message: 'Version, title, and content are required'
        }
      });
    }

    const policy = await GDPRCompliance.createPrivacyPolicy(version, title, content, sections);

    logger.info(`Privacy policy version ${version} created by admin ${req.user._id}`);

    res.status(201).json({
      success: true,
      data: policy,
      message: 'Privacy policy created and activated successfully'
    });
  } catch (error) {
    logger.error('Create privacy policy error:', error);
    throw error;
  }
};

// @desc    Record user consent
// @route   POST /api/privacy/consent
// @access  Private
const recordConsent = async (req, res) => {
  try {
    const { purpose, consented, dataTypes, retentionPeriod, processingLocations, legalBasis } = req.body;

    if (!purpose) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MISSING_PURPOSE',
          message: 'Consent purpose is required'
        }
      });
    }

    const consentRecord = await GDPRCompliance.recordConsent(req.user._id, {
      purpose,
      consented: consented !== false, // Default to true unless explicitly false
      dataTypes: dataTypes || ['product_prices', 'product_availability', 'product_names'],
      retentionPeriod: retentionPeriod || '6_months',
      processingLocations: processingLocations || ['US'],
      legalBasis: legalBasis || 'consent',
      source: 'user_interface'
    }, req);

    res.status(201).json({
      success: true,
      data: consentRecord,
      message: `Consent ${consented ? 'granted' : 'denied'} for ${purpose}`
    });
  } catch (error) {
    logger.error('Record consent error:', error);
    throw error;
  }
};

// @desc    Withdraw user consent
// @route   DELETE /api/privacy/consent/:purpose
// @access  Private
const withdrawConsent = async (req, res) => {
  try {
    const { purpose } = req.params;
    const { reason } = req.body;

    const result = await GDPRCompliance.withdrawConsent(req.user._id, purpose, reason, req);

    logger.info(`Consent withdrawn for user ${req.user._id}: ${purpose}`);

    res.json({
      success: true,
      data: result,
      message: `Consent withdrawn for ${purpose}`
    });
  } catch (error) {
    logger.error('Withdraw consent error:', error);
    throw error;
  }
};

// @desc    Get user consents
// @route   GET /api/privacy/consent
// @access  Private
const getUserConsents = async (req, res) => {
  try {
    const consents = await GDPRCompliance.getUserConsents(req.user._id);

    res.json({
      success: true,
      data: consents
    });
  } catch (error) {
    logger.error('Get user consents error:', error);
    throw error;
  }
};

// @desc    Check specific consent
// @route   GET /api/privacy/consent/:purpose
// @access  Private
const checkConsent = async (req, res) => {
  try {
    const { purpose } = req.params;

    const consentStatus = await GDPRCompliance.checkConsent(req.user._id, purpose);

    res.json({
      success: true,
      data: consentStatus
    });
  } catch (error) {
    logger.error('Check consent error:', error);
    throw error;
  }
};

// @desc    Get consent statistics (Admin only)
// @route   GET /api/privacy/consent/stats
// @access  Private/Admin
const getConsentStatistics = async (req, res) => {
  try {
    const stats = await GDPRCompliance.getConsentStatistics();

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Get consent statistics error:', error);
    throw error;
  }
};

const CookieConsent = require('../models/CookieConsent');

// @desc    Record cookie consent
// @route   POST /api/privacy/cookies/consent
// @access  Public
const recordCookieConsent = async (req, res) => {
  try {
    const { consentCategories, consentDetails, sessionId } = req.body;
    const userId = req.user ? req.user._id : null;

    const consentRecord = await GDPRCompliance.recordCookieConsent({
      userId,
      sessionId: sessionId || GDPRCompliance.generateSessionId(),
      consentCategories: consentCategories || [],
      consentDetails: consentDetails || {},
      source: 'banner'
    }, req);

    res.status(201).json({
      success: true,
      data: consentRecord,
      message: 'Cookie consent recorded successfully'
    });
  } catch (error) {
    logger.error('Record cookie consent error:', error);
    throw error;
  }
};

// @desc    Withdraw cookie consent
// @route   DELETE /api/privacy/cookies/consent
// @access  Public
const withdrawCookieConsent = async (req, res) => {
  try {
    const { sessionId, reason } = req.body;
    const userId = req.user ? req.user._id : null;

    const result = await GDPRCompliance.withdrawCookieConsent(userId, sessionId, reason, req);

    res.json({
      success: true,
      data: result,
      message: 'Cookie consent withdrawn successfully'
    });
  } catch (error) {
    logger.error('Withdraw cookie consent error:', error);
    throw error;
  }
};

// @desc    Get cookie consent status
// @route   GET /api/privacy/cookies/consent
// @access  Public
const getCookieConsent = async (req, res) => {
  try {
    const { sessionId } = req.query;
    const userId = req.user ? req.user._id : null;

    const consent = await GDPRCompliance.getCookieConsent(userId, sessionId);

    res.json({
      success: true,
      data: consent
    });
  } catch (error) {
    logger.error('Get cookie consent error:', error);
    throw error;
  }
};

// @desc    Check if cookies can be set for category
// @route   GET /api/privacy/cookies/can-set/:category
// @access  Public
const canSetCookie = async (req, res) => {
  try {
    const { category } = req.params;
    const { sessionId } = req.query;
    const userId = req.user ? req.user._id : null;

    const canSet = await GDPRCompliance.canSetCookie(category, userId, sessionId);

    res.json({
      success: true,
      data: {
        category,
        canSet,
        allowed: canSet
      }
    });
  } catch (error) {
    logger.error('Check cookie permission error:', error);
    throw error;
  }
};

// @desc    Get cookie consent statistics (Admin only)
// @route   GET /api/privacy/cookies/stats
// @access  Private/Admin
const getCookieConsentStatistics = async (req, res) => {
  try {
    const stats = await GDPRCompliance.getCookieConsentStatistics();

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Get cookie consent statistics error:', error);
    throw error;
  }
};

module.exports = {
  getActivePrivacyPolicy,
  getPrivacyPolicyHistory,
  createPrivacyPolicy,
  recordConsent,
  withdrawConsent,
  getUserConsents,
  checkConsent,
  getConsentStatistics,
  recordCookieConsent,
  withdrawCookieConsent,
  getCookieConsent,
  canSetCookie,
  getCookieConsentStatistics
};