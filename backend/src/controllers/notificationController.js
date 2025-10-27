const NotificationHistory = require('../models/NotificationHistory');
const User = require('../models/User');
const logger = require('../utils/logger');

// @desc    Get user notification history
// @route   GET /api/notifications/history
// @access  Private
const getNotificationHistory = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const skip = (page - 1) * limit;

    const notifications = await NotificationHistory.find({
      userId: req.user._id
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('alertId', 'productId site targetPrice condition');

    const total = await NotificationHistory.countDocuments({ userId: req.user._id });

    res.json({
      success: true,
      data: notifications,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    logger.error('Get notification history error:', error);
    throw error;
  }
};

// @desc    Get notification statistics
// @route   GET /api/notifications/stats
// @access  Private
const getNotificationStats = async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 30;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const stats = await NotificationHistory.aggregate([
      {
        $match: {
          userId: req.user._id,
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            status: '$status',
            type: '$notificationType'
          },
          count: { $sum: 1 }
        }
      }
    ]);

    // Transform stats into a more usable format
    const formattedStats = {
      total: 0,
      byStatus: { sent: 0, failed: 0, pending: 0 },
      byType: { email: 0, push: 0, sms: 0 }
    };

    stats.forEach(stat => {
      formattedStats.total += stat.count;
      formattedStats.byStatus[stat._id.status] = (formattedStats.byStatus[stat._id.status] || 0) + stat.count;
      formattedStats.byType[stat._id.type] = (formattedStats.byType[stat._id.type] || 0) + stat.count;
    });

    res.json({
      success: true,
      data: formattedStats,
      period: `${days} days`
    });
  } catch (error) {
    logger.error('Get notification stats error:', error);
    throw error;
  }
};

// @desc    Update user notification preferences
// @route   PUT /api/notifications/preferences
// @access  Private
const updateNotificationPreferences = async (req, res) => {
  try {
    const { email, push, sms, gdprConsent } = req.body;

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found'
        }
      });
    }

    // Update notification preferences
    if (email !== undefined) user.preferences.notifications.email = email;
    if (push !== undefined) user.preferences.notifications.push = push;
    if (sms !== undefined) user.preferences.notifications.sms = sms;

    // Update GDPR consent if provided
    if (gdprConsent) {
      if (gdprConsent.marketingEmails !== undefined) {
        user.preferences.gdprConsent.marketingEmails = gdprConsent.marketingEmails;
      }
      if (gdprConsent.dataProcessing !== undefined) {
        user.preferences.gdprConsent.dataProcessing = gdprConsent.dataProcessing;
      }
      user.preferences.gdprConsent.consentDate = new Date();
    }

    await user.save();

    logger.info(`Notification preferences updated for user ${req.user._id}`);

    res.json({
      success: true,
      data: {
        notifications: user.preferences.notifications,
        gdprConsent: user.preferences.gdprConsent
      },
      message: 'Notification preferences updated successfully'
    });
  } catch (error) {
    logger.error('Update notification preferences error:', error);
    throw error;
  }
};

// @desc    Get user notification preferences
// @route   GET /api/notifications/preferences
// @access  Private
const getNotificationPreferences = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('preferences.notifications preferences.gdprConsent');

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found'
        }
      });
    }

    res.json({
      success: true,
      data: {
        notifications: user.preferences.notifications,
        gdprConsent: user.preferences.gdprConsent
      }
    });
  } catch (error) {
    logger.error('Get notification preferences error:', error);
    throw error;
  }
};

// @desc    Delete notification history (GDPR compliance)
// @route   DELETE /api/notifications/history
// @access  Private
const deleteNotificationHistory = async (req, res) => {
  try {
    const result = await NotificationHistory.deleteMany({
      userId: req.user._id
    });

    logger.info(`Notification history deleted for user ${req.user._id}: ${result.deletedCount} records`);

    res.json({
      success: true,
      message: 'Notification history deleted successfully',
      deletedCount: result.deletedCount
    });
  } catch (error) {
    logger.error('Delete notification history error:', error);
    throw error;
  }
};

// @desc    Opt out of all notifications (GDPR compliance)
// @route   POST /api/notifications/optout
// @access  Private
const optOutOfNotifications = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: {
          code: 'USER_NOT_FOUND',
          message: 'User not found'
        }
      });
    }

    // Disable all notifications
    user.preferences.notifications = {
      email: false,
      push: false,
      sms: false
    };

    // Update GDPR consent
    user.preferences.gdprConsent = {
      marketingEmails: false,
      dataProcessing: false,
      consentDate: new Date(),
      consentVersion: '1.0'
    };

    await user.save();

    logger.info(`User ${req.user._id} opted out of all notifications`);

    res.json({
      success: true,
      message: 'Successfully opted out of all notifications',
      data: {
        notifications: user.preferences.notifications,
        gdprConsent: user.preferences.gdprConsent
      }
    });
  } catch (error) {
    logger.error('Opt out of notifications error:', error);
    throw error;
  }
};

module.exports = {
  getNotificationHistory,
  getNotificationStats,
  updateNotificationPreferences,
  getNotificationPreferences,
  deleteNotificationHistory,
  optOutOfNotifications
};