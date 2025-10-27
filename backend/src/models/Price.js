const mongoose = require('mongoose');

const priceSchema = new mongoose.Schema({
  productId: {
    type: String,
    required: true,
    index: true
  },
  site: {
    type: String,
    required: true,
    index: true
  },
  productName: {
    type: String,
    required: true
  },
  currentPrice: {
    type: Number,
    required: true
  },
  previousPrice: {
    type: Number
  },
  currency: {
    type: String,
    default: 'USD'
  },
  url: {
    type: String,
    required: true
  },
  timestamp: {
    type: Date,
    required: true,
    index: true
  },
  changePercent: {
    type: Number
  },
  metadata: {
    category: String,
    brand: String,
    imageUrl: String
  }
});

// Compound indexes for efficient queries
priceSchema.index({ productId: 1, timestamp: -1 });
priceSchema.index({ site: 1, timestamp: -1 });
priceSchema.index({ 'metadata.category': 1, timestamp: -1 });
priceSchema.index({ currentPrice: 1, timestamp: -1 });
priceSchema.index({ productId: 1, site: 1, timestamp: -1 });

// Calculate change percent before saving
priceSchema.pre('save', function(next) {
  if (this.previousPrice && this.previousPrice !== 0) {
    this.changePercent = ((this.currentPrice - this.previousPrice) / this.previousPrice) * 100;
  }
  next();
});

module.exports = mongoose.model('Price', priceSchema);