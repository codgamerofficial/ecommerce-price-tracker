const mongoose = require('mongoose');

const alertSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  productId: {
    type: String,
    required: true,
    index: true
  },
  site: {
    type: String,
    required: true
  },
  targetPrice: {
    type: Number,
    required: true
  },
  condition: {
    type: String,
    enum: ['below', 'above', 'change'],
    required: true
  },
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  notificationMethod: {
    type: String,
    enum: ['email', 'sms', 'push'],
    default: 'email'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  triggeredAt: {
    type: Date
  },
  lastTriggered: {
    type: Date
  }
});

// Compound index for efficient queries
alertSchema.index({ userId: 1, isActive: 1 });
alertSchema.index({ productId: 1, isActive: 1 });

module.exports = mongoose.model('Alert', alertSchema);