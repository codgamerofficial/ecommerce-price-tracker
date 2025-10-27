const express = require('express');
const router = express.Router();
const {
  getAlerts,
  createAlert,
  updateAlert,
  deleteAlert,
  getAlertHistory
} = require('../controllers/alertController');

const { authenticateToken: protect } = require('../middleware/auth');
const { alertLimiter } = require('../middleware/rateLimit');

// All routes require authentication
router.use(protect);
router.use(alertLimiter);

router.route('/')
  .get(getAlerts)
  .post(createAlert);

router.route('/:id')
  .put(updateAlert)
  .delete(deleteAlert);

router.route('/history')
  .get(getAlertHistory);

module.exports = router;