const User = require('../models/User');
const logger = require('../utils/logger');

// @desc    Get user profile
// @route   GET /api/users/profile
// @access  Private
const getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('-password');

    res.json({
      success: true,
      data: user
    });
  } catch (error) {
    logger.error('Get profile error:', error);
    throw error;
  }
};

// @desc    Update user profile
// @route   PUT /api/users/profile
// @access  Private
const updateProfile = async (req, res) => {
  try {
    const { name, preferences } = req.body;

    const user = await User.findById(req.user._id);

    if (name) user.name = name;
    if (preferences) {
      user.preferences = { ...user.preferences, ...preferences };
    }

    await user.save();

    const userResponse = {
      _id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      preferences: user.preferences,
      favorites: user.favorites,
      createdAt: user.createdAt
    };

    logger.info(`Profile updated: ${user._id}`);

    res.json({
      success: true,
      data: userResponse,
      message: 'Profile updated successfully'
    });
  } catch (error) {
    logger.error('Update profile error:', error);
    throw error;
  }
};

// @desc    Add favorite product
// @route   POST /api/users/favorites
// @access  Private
const addFavorite = async (req, res) => {
  try {
    const { productId, site, productName } = req.body;

    const user = await User.findById(req.user._id);

    // Check if already in favorites
    const existingFavorite = user.favorites.find(
      fav => fav.productId === productId && fav.site === site
    );

    if (existingFavorite) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'FAVORITE_EXISTS',
          message: 'Product already in favorites'
        }
      });
    }

    user.favorites.push({
      productId,
      site,
      productName
    });

    await user.save();

    logger.info(`Favorite added: ${productId} for user ${user._id}`);

    res.status(201).json({
      success: true,
      data: user.favorites,
      message: 'Product added to favorites'
    });
  } catch (error) {
    logger.error('Add favorite error:', error);
    throw error;
  }
};

// @desc    Remove favorite product
// @route   DELETE /api/users/favorites/:productId/:site
// @access  Private
const removeFavorite = async (req, res) => {
  try {
    const { productId, site } = req.params;

    const user = await User.findById(req.user._id);

    user.favorites = user.favorites.filter(
      fav => !(fav.productId === productId && fav.site === site)
    );

    await user.save();

    logger.info(`Favorite removed: ${productId} for user ${user._id}`);

    res.json({
      success: true,
      data: user.favorites,
      message: 'Product removed from favorites'
    });
  } catch (error) {
    logger.error('Remove favorite error:', error);
    throw error;
  }
};

// @desc    Get user favorites
// @route   GET /api/users/favorites
// @access  Private
const getFavorites = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select('favorites');

    res.json({
      success: true,
      data: user.favorites
    });
  } catch (error) {
    logger.error('Get favorites error:', error);
    throw error;
  }
};

// @desc    Export user data (GDPR compliance)
// @route   GET /api/users/export
// @access  Private
const exportData = async (req, res) => {
  try {
    const { format = 'json' } = req.query;
    const GDPRCompliance = require('../services/gdprCompliance');

    const exportData = await GDPRCompliance.exportUserData(req.user._id, format);

    logger.info(`GDPR data export completed for user: ${req.user._id}`);

    // Set appropriate headers for data portability
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="gdpr-export-${req.user._id}-${new Date().toISOString().split('T')[0]}.json"`);
    res.setHeader('Cache-Control', 'no-cache');

    res.json({
      success: true,
      data: exportData,
      message: 'GDPR data export completed successfully'
    });
  } catch (error) {
    logger.error('GDPR export data error:', error);
    throw error;
  }
};

// @desc    Get user data access (GDPR Article 15 - Right of access)
// @route   GET /api/users/data-access
// @access  Private
const getDataAccess = async (req, res) => {
  try {
    const GDPRCompliance = require('../services/gdprCompliance');

    const accessData = await GDPRCompliance.getUserDataAccess(req.user._id);

    logger.info(`GDPR data access provided for user: ${req.user._id}`);

    res.json({
      success: true,
      data: accessData,
      message: 'GDPR data access information provided (Article 15)'
    });
  } catch (error) {
    logger.error('GDPR data access error:', error);
    throw error;
  }
};

// @desc    Rectify user data (GDPR Article 16 - Right to rectification)
// @route   PUT /api/users/rectify
// @access  Private
const rectifyData = async (req, res) => {
  try {
    const { rectificationData } = req.body;
    const GDPRCompliance = require('../services/gdprCompliance');

    const result = await GDPRCompliance.rectifyUserData(req.user._id, rectificationData);

    logger.info(`GDPR data rectification completed for user: ${req.user._id}`);

    res.json({
      success: true,
      data: result,
      message: 'User data rectified successfully (GDPR Article 16)'
    });
  } catch (error) {
    logger.error('GDPR rectification error:', error);
    throw error;
  }
};

// @desc    Delete user account (GDPR Article 17 - Right to erasure)
// @route   DELETE /api/users/account
// @access  Private
const deleteAccount = async (req, res) => {
  try {
    const GDPRCompliance = require('../services/gdprCompliance');

    const deletionResult = await GDPRCompliance.deleteUserData(req.user._id);

    logger.info(`GDPR erasure completed for user: ${req.user._id}`);

    res.json({
      success: true,
      data: deletionResult,
      message: 'Account and all associated data deleted successfully (GDPR Article 17)'
    });
  } catch (error) {
    logger.error('GDPR delete account error:', error);
    throw error;
  }
};

module.exports = {
  getProfile,
  updateProfile,
  addFavorite,
  removeFavorite,
  getFavorites,
  exportData,
  deleteAccount,
  getDataAccess,
  rectifyData
};