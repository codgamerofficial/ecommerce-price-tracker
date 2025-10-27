const Alert = require('../models/Alert');
const User = require('../models/User');
const logger = require('../utils/logger');

// @desc    Get user alerts
// @route   GET /api/alerts
// @access  Private
const getAlerts = async (req, res) => {
  try {
    const alerts = await Alert.find({
      userId: req.user._id,
      isActive: true
    }).sort({ createdAt: -1 });

    res.json({
      success: true,
      data: alerts,
      count: alerts.length
    });
  } catch (error) {
    logger.error('Get alerts error:', error);
    throw error;
  }
};

// @desc    Create alert
// @route   POST /api/alerts
// @access  Private
const createAlert = async (req, res) => {
  try {
    const { productId, site, targetPrice, condition, notificationMethod } = req.body;

    // Check if alert already exists
    const existingAlert = await Alert.findOne({
      userId: req.user._id,
      productId,
      site,
      isActive: true
    });

    if (existingAlert) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'ALERT_EXISTS',
          message: 'Alert already exists for this product'
        }
      });
    }

    const alert = await Alert.create({
      userId: req.user._id,
      productId,
      site,
      targetPrice,
      condition,
      notificationMethod: notificationMethod || 'email'
    });

    logger.info(`Alert created: ${alert._id} for user ${req.user._id}`);

    res.status(201).json({
      success: true,
      data: alert,
      message: 'Alert created successfully'
    });
  } catch (error) {
    logger.error('Create alert error:', error);
    throw error;
  }
};

// @desc    Update alert
// @route   PUT /api/alerts/:id
// @access  Private
const updateAlert = async (req, res) => {
  try {
    const alert = await Alert.findOne({
      _id: req.params.id,
      userId: req.user._id
    });

    if (!alert) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'ALERT_NOT_FOUND',
          message: 'Alert not found'
        }
      });
    }

    const { targetPrice, condition, notificationMethod, isActive } = req.body;

    alert.targetPrice = targetPrice || alert.targetPrice;
    alert.condition = condition || alert.condition;
    alert.notificationMethod = notificationMethod || alert.notificationMethod;
    alert.isActive = isActive !== undefined ? isActive : alert.isActive;

    await alert.save();

    logger.info(`Alert updated: ${alert._id}`);

    res.json({
      success: true,
      data: alert,
      message: 'Alert updated successfully'
    });
  } catch (error) {
    logger.error('Update alert error:', error);
    throw error;
  }
};

// @desc    Delete alert
// @route   DELETE /api/alerts/:id
// @access  Private
const deleteAlert = async (req, res) => {
  try {
    const alert = await Alert.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id
    });

    if (!alert) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'ALERT_NOT_FOUND',
          message: 'Alert not found'
        }
      });
    }

    logger.info(`Alert deleted: ${alert._id}`);

    res.json({
      success: true,
      message: 'Alert deleted successfully'
    });
  } catch (error) {
    logger.error('Delete alert error:', error);
    throw error;
  }
};

// @desc    Get alert history
// @route   GET /api/alerts/history
// @access  Private
const getAlertHistory = async (req, res) => {
  try {
    const alerts = await Alert.find({
      userId: req.user._id
    })
    .sort({ createdAt: -1 })
    .limit(50);

    res.json({
      success: true,
      data: alerts,
      count: alerts.length
    });
  } catch (error) {
    logger.error('Get alert history error:', error);
    throw error;
  }
};

module.exports = {
  getAlerts,
  createAlert,
  updateAlert,
  deleteAlert,
  getAlertHistory
};