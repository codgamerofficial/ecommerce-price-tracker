const express = require('express');
const router = express.Router();
const {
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
} = require('../controllers/privacyController');

const { authenticateToken } = require('../middleware/auth');
const { userActionLimiter } = require('../middleware/rateLimit');

// Public routes
router.get('/policy', getActivePrivacyPolicy);
router.get('/policy/history', getPrivacyPolicyHistory);

// Cookie consent routes (public)
router.route('/cookies/consent')
  .get(getCookieConsent)
  .post(recordCookieConsent)
  .delete(withdrawCookieConsent);

router.get('/cookies/can-set/:category', canSetCookie);

// Protected routes (require authentication)
router.use(authenticateToken);
router.use(userActionLimiter);

// User consent management
router.route('/consent')
  .get(getUserConsents)
  .post(recordConsent);

router.route('/consent/:purpose')
  .get(checkConsent)
  .delete(withdrawConsent);

// Admin routes (would need additional admin middleware in production)
router.post('/policy', createPrivacyPolicy); // TODO: Add admin middleware
router.get('/consent/stats', getConsentStatistics); // TODO: Add admin middleware
router.get('/cookies/stats', getCookieConsentStatistics); // TODO: Add admin middleware

module.exports = router;