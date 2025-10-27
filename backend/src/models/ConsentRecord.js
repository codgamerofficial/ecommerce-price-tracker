const mongoose = require('mongoose');

const consentRecordSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  purpose: {
    type: String,
    required: true,
    enum: ['price_tracking', 'marketing_emails', 'data_processing', 'analytics', 'notifications']
  },
  consented: {
    type: Boolean,
    required: true
  },
  consentGivenAt: {
    type: Date,
    required: true
  },
  consentWithdrawnAt: {
    type: Date
  },
  privacyPolicyVersion: {
    type: String,
    required: true
  },
  dataTypes: [{
    type: String,
    enum: ['product_prices', 'product_availability', 'product_names', 'user_profile', 'usage_data', 'device_info']
  }],
  retentionPeriod: {
    type: String,
    enum: ['6_months', '1_year', '2_years', 'indefinite'],
    default: '6_months'
  },
  processingLocations: [{
    type: String,
    enum: ['US', 'EU', 'Global']
  }],
  legalBasis: {
    type: String,
    enum: ['consent', 'legitimate_interest', 'contract', 'legal_obligation', 'vital_interests', 'public_task'],
    required: true
  },
  ipAddress: {
    type: String
  },
  userAgent: {
    type: String
  },
  withdrawalReason: {
    type: String
  },
  metadata: {
    source: String, // 'registration', 'settings', 'gdpr_request'
    campaignId: String,
    consentFormVersion: String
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
consentRecordSchema.index({ userId: 1, purpose: 1 });
consentRecordSchema.index({ userId: 1, consented: 1 });
consentRecordSchema.index({ purpose: 1, consented: 1 });

// Update updatedAt on save
consentRecordSchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

// TTL index to automatically delete withdrawn consents after 7 years (GDPR requirement)
consentRecordSchema.index({ consentWithdrawnAt: 1 }, {
  expireAfterSeconds: 7 * 365 * 24 * 60 * 60,
  partialFilterExpression: { consentWithdrawnAt: { $exists: true } }
});

module.exports = mongoose.model('ConsentRecord', consentRecordSchema);