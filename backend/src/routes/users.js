const express = require('express');
const router = express.Router();
const {
  getProfile,
  updateProfile,
  addFavorite,
  removeFavorite,
  getFavorites,
  exportData,
  deleteAccount,
  getDataAccess,
  rectifyData
} = require('../controllers/userController');

const { authenticateToken: protect } = require('../middleware/auth');
const { userActionLimiter } = require('../middleware/rateLimit');

// All routes require authentication
router.use(protect);
router.use(userActionLimiter);

router.route('/profile')
  .get(getProfile)
  .put(updateProfile);

router.route('/favorites')
  .get(getFavorites)
  .post(addFavorite);

router.route('/favorites/:productId/:site')
  .delete(removeFavorite);

router.route('/export')
  .get(exportData);

router.route('/data-access')
  .get(getDataAccess);

router.route('/rectify')
  .put(rectifyData);

router.route('/account')
  .delete(deleteAccount);

module.exports = router;