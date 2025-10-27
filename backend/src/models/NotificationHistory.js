const mongoose = require('mongoose');

const notificationHistorySchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  alertId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Alert',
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
  notificationType: {
    type: String,
    enum: ['email', 'push', 'sms'],
    required: true
  },
  status: {
    type: String,
    enum: ['sent', 'failed', 'pending'],
    default: 'pending'
  },
  priceData: {
    currentPrice: {
      type: Number,
      required: true
    },
    previousPrice: {
      type: Number
    },
    changePercent: {
      type: Number,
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
    }
  },
  productInfo: {
    productName: {
      type: String,
      required: true
    },
    url: {
      type: String,
      required: true
    }
  },
  sentAt: {
    type: Date
  },
  deliveredAt: {
    type: Date
  },
  errorMessage: {
    type: String
  },
  retryCount: {
    type: Number,
    default: 0
  },
  metadata: {
    userAgent: String,
    ipAddress: String,
    emailProvider: String,
    pushSubscriptionId: String
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Compound indexes for efficient queries
notificationHistorySchema.index({ userId: 1, createdAt: -1 });
notificationHistorySchema.index({ alertId: 1, status: 1 });
notificationHistorySchema.index({ notificationType: 1, status: 1 });

// TTL index to automatically delete old notifications after 90 days
notificationHistorySchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

module.exports = mongoose.model('NotificationHistory', notificationHistorySchema);