const express = require('express');
const router = express.Router();
const {
  getRetentionStatistics,
  checkRetentionCompliance,
  performRetentionCleanup,
  getGDPRStatistics
} = require('../controllers/adminController');

const { authenticateToken } = require('../middleware/auth');
const { userActionLimiter } = require('../middleware/rateLimit');

// All admin routes require authentication and admin role
router.use(authenticateToken);
router.use(userActionLimiter);

// TODO: Add admin role middleware
// router.use(require('../middleware/admin'));

router.route('/retention/stats')
  .get(getRetentionStatistics);

router.route('/retention/compliance')
  .get(checkRetentionCompliance);

router.route('/retention/cleanup')
  .post(performRetentionCleanup);

router.route('/gdpr/stats')
  .get(getGDPRStatistics);

module.exports = router;