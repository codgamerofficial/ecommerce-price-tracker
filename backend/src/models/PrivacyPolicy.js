const mongoose = require('mongoose');

const privacyPolicySchema = new mongoose.Schema({
  version: {
    type: String,
    required: true,
    unique: true
  },
  title: {
    type: String,
    required: true
  },
  content: {
    type: String,
    required: true
  },
  effectiveDate: {
    type: Date,
    required: true
  },
  sections: [{
    title: String,
    content: String,
    order: Number
  }],
  isActive: {
    type: Boolean,
    default: false
  },
  requiresConsent: {
    type: Boolean,
    default: true
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  updatedAt: {
    type: Date,
    default: Date.now
  }
});

// Update updatedAt on save
privacyPolicySchema.pre('save', function(next) {
  this.updatedAt = Date.now();
  next();
});

module.exports = mongoose.model('PrivacyPolicy', privacyPolicySchema);