const { body, param, query, validationResult } = require('express-validator');

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid input data',
        details: errors.array()
      }
    });
  }
  next();
};

// User validation rules
const validateUserRegistration = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  body('name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Name must be between 2 and 50 characters'),
  handleValidationErrors
];

const validateUserLogin = [
  body('email')
    .isEmail()
    .normalizeEmail()
    .withMessage('Please provide a valid email'),
  body('password')
    .notEmpty()
    .withMessage('Password is required'),
  handleValidationErrors
];

// Alert validation rules
const validateCreateAlert = [
  body('productId')
    .notEmpty()
    .withMessage('Product ID is required'),
  body('site')
    .notEmpty()
    .withMessage('Site is required'),
  body('targetPrice')
    .isNumeric()
    .withMessage('Target price must be a number'),
  body('condition')
    .isIn(['below', 'above', 'change'])
    .withMessage('Invalid condition'),
  body('notificationMethod')
    .optional()
    .isIn(['email', 'sms', 'push'])
    .withMessage('Invalid notification method'),
  handleValidationErrors
];

// Price query validation
const validatePriceQuery = [
  query('site')
    .optional()
    .isString()
    .withMessage('Site must be a string'),
  query('category')
    .optional()
    .isString()
    .withMessage('Category must be a string'),
  query('minPrice')
    .optional()
    .isNumeric()
    .withMessage('Min price must be a number'),
  query('maxPrice')
    .optional()
    .isNumeric()
    .withMessage('Max price must be a number'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  query('offset')
    .optional()
    .isInt({ min: 0 })
    .withMessage('Offset must be a non-negative integer'),
  handleValidationErrors
];

module.exports = {
  validateUserRegistration,
  validateUserLogin,
  validateCreateAlert,
  validatePriceQuery,
  handleValidationErrors
};