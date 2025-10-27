const express = require('express');
const {
  register,
  login,
  refreshToken,
  logout
} = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const {
  validateUserRegistration,
  validateUserLogin
} = require('../utils/validators');

const router = express.Router();

// Public routes with rate limiting
router.post('/register', authLimiter, validateUserRegistration, register);
router.post('/login', authLimiter, validateUserLogin, login);
router.post('/refresh', refreshToken);

// Protected routes
router.post('/logout', authenticateToken, logout);

module.exports = router;