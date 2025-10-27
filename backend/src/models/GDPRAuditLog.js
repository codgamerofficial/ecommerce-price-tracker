const mongoose = require('mongoose');

const gdprAuditLogSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    index: true
  },
  action: {
    type: String,
    required: true,
    enum: [
      'data_access_request',
      'data_access_granted',
      'data_rectification_request',
      'data_rectification_completed',
      'data_erasure_request',
      'data_erasure_completed',
      'data_portability_request',
      'data_portability_completed',
      'consent_granted',
      'consent_withdrawn',
      'privacy_policy_viewed',
      'retention_cleanup',
      'data_export',
      'data_anonymization'
    ],
    index: true
  },
  details: {
    type: mongoose.Schema.Types.Mixed
  },
  ipAddress: {
    type: String
  },
  userAgent: {
    type: String
  },
  correlationId: {
    type: String,
    index: true
  },
  status: {
    type: String,
    enum: ['initiated', 'completed', 'failed', 'pending'],
    default: 'completed',
    index: true
  },
  errorMessage: {
    type: String
  },
  metadata: {
    requestId: String,
    sessionId: String,
    gdprArticle: String, // e.g., 'Article 15', 'Article 17'
    dataCategories: [String], // e.g., ['personal_data', 'usage_data']
    retentionPeriod: String,
    consentPurposes: [String]
  },
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  }
});

// Compound indexes for efficient queries
gdprAuditLogSchema.index({ userId: 1, createdAt: -1 });
gdprAuditLogSchema.index({ action: 1, createdAt: -1 });
gdprAuditLogSchema.index({ status: 1, createdAt: -1 });

// TTL index to automatically delete audit logs after 7 years (GDPR requirement)
gdprAuditLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 365 * 24 * 60 * 60 });

module.exports = mongoose.model('GDPRAuditLog', gdprAuditLogSchema);