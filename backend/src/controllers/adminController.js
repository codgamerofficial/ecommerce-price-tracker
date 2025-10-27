const DataRetentionService = require('../services/dataRetentionService');
const GDPRCompliance = require('../services/gdprCompliance');
const logger = require('../utils/logger');

// @desc    Get data retention statistics
// @route   GET /api/admin/retention/stats
// @access  Private/Admin
const getRetentionStatistics = async (req, res) => {
  try {
    const stats = await DataRetentionService.getRetentionStatistics();

    res.json({
      success: true,
      data: stats
    });
  } catch (error) {
    logger.error('Get retention statistics error:', error);
    throw error;
  }
};

// @desc    Check retention compliance
// @route   GET /api/admin/retention/compliance
// @access  Private/Admin
const checkRetentionCompliance = async (req, res) => {
  try {
    const compliance = await DataRetentionService.checkRetentionCompliance();

    res.json({
      success: true,
      data: compliance
    });
  } catch (error) {
    logger.error('Check retention compliance error:', error);
    throw error;
  }
};

// @desc    Perform manual data retention cleanup
// @route   POST /api/admin/retention/cleanup
// @access  Private/Admin
const performRetentionCleanup = async (req, res) => {
  try {
    const results = await DataRetentionService.performDataRetentionCleanup();

    logger.info('Manual data retention cleanup completed', results);

    res.json({
      success: true,
      data: results,
      message: 'Data retention cleanup completed successfully'
    });
  } catch (error) {
    logger.error('Manual retention cleanup error:', error);
    throw error;
  }
};

// @desc    Get GDPR compliance statistics
// @route   GET /api/admin/gdpr/stats
// @access  Private/Admin
const getGDPRStatistics = async (req, res) => {
  try {
    const [consentStats, retentionStats, complianceReport] = await Promise.all([
      GDPRCompliance.getConsentStatistics(),
      DataRetentionService.getRetentionStatistics(),
      GDPRCompliance.getComplianceReport()
    ]);

    res.json({
      success: true,
      data: {
        consent: consentStats,
        retention: retentionStats,
        compliance: complianceReport
      }
    });
  } catch (error) {
    logger.error('Get GDPR statistics error:', error);
    throw error;
  }
};

module.exports = {
  getRetentionStatistics,
  checkRetentionCompliance,
  performRetentionCleanup,
  getGDPRStatistics
};