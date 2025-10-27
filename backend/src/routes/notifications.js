const express = require('express');
const router = express.Router();
const {
  getNotificationHistory,
  getNotificationStats,
  updateNotificationPreferences,
  getNotificationPreferences,
  deleteNotificationHistory,
  optOutOfNotifications
} = require('../controllers/notificationController');

const { authenticateToken: protect } = require('../middleware/auth');
const { userActionLimiter } = require('../middleware/rateLimit');

// All routes require authentication
router.use(protect);
router.use(userActionLimiter);

router.route('/history')
  .get(getNotificationHistory)
  .delete(deleteNotificationHistory);

router.route('/stats')
  .get(getNotificationStats);

router.route('/preferences')
  .get(getNotificationPreferences)
  .put(updateNotificationPreferences);

router.route('/optout')
  .post(optOutOfNotifications);

module.exports = router;