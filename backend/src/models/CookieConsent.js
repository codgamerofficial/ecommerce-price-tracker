const mongoose = require('mongoose');

const cookieConsentSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },
  sessionId: {
    type: String,
    index: true
  },
  ipAddress: {
    type: String,
    index: true
  },
  userAgent: {
    type: String
  },
  consentGiven: {
    type: Boolean,
    required: true
  },
  consentCategories: [{
    type: String,
    enum: ['essential', 'analytics', 'marketing', 'functional', 'preferences'],
    required: true
  }],
  consentDetails: {
    essential: { type: Boolean, default: true }, // Always true, cannot be disabled
    analytics: { type: Boolean, default: false },
    marketing: { type: Boolean, default: false },
    functional: { type: Boolean, default: false },
    preferences: { type: Boolean, default: false }
  },
  consentVersion: {
    type: String,
    required: true,
    default: '1.0'
  },
  consentWithdrawnAt: {
    type: Date
  },
  withdrawalReason: {
    type: String
  },
  source: {
    type: String,
    enum: ['banner', 'settings', 'registration'],
    default: 'banner'
  },
  metadata: {
    referrer: String,
    campaignId: String,
    landingPage: String
  },
  expiresAt: {
    type: Date,
    default: function() {
      const date = new Date();
      date.setFullYear(date.getFullYear() + 1); // 1 year expiry
      return date;
    }
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Compound indexes for efficient queries
cookieConsentSchema.index({ userId: 1, createdAt: -1 });
cookieConsentSchema.index({ sessionId: 1, createdAt: -1 });
cookieConsentSchema.index({ consentGiven: 1, expiresAt: 1 });

// TTL index to automatically delete expired consents after expiry
cookieConsentSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Update updatedAt on save
cookieConsentSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('CookieConsent', cookieConsentSchema);