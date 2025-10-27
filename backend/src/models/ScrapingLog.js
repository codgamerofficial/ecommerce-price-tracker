const mongoose = require('mongoose');

const scrapingLogSchema = new mongoose.Schema({
  site: {
    type: String,
    required: true,
    index: true
  },
  url: {
    type: String,
    required: true
  },
  status: {
    type: String,
    enum: ['success', 'error', 'timeout'],
    required: true,
    index: true
  },
  responseTime: {
    type: Number
  },
  errorMessage: {
    type: String
  },
  timestamp: {
    type: Date,
    required: true,
    index: true,
    default: Date.now
  },
  scrapedData: {
    price: Number,
    productName: String,
    available: Boolean
  }
});

// Index for efficient queries
scrapingLogSchema.index({ timestamp: -1 });
scrapingLogSchema.index({ status: 1, timestamp: -1 });

module.exports = mongoose.model('ScrapingLog', scrapingLogSchema);