# Database Schema Design (MongoDB)

## Collections

### Users Collection
```javascript
{
  _id: ObjectId,
  email: String (unique, required),
  password: String (hashed, required),
  name: String,
  role: String (enum: 'user', 'admin', default: 'user'),
  preferences: {
    theme: String (enum: 'light', 'dark'),
    notifications: Boolean,
    alertThreshold: Number
  },
  createdAt: Date,
  updatedAt: Date,
  lastLogin: Date
}
```

### Prices Collection (Time-Series)
```javascript
{
  _id: ObjectId,
  productId: String (required),
  site: String (required),
  productName: String (required),
  currentPrice: Number (required),
  previousPrice: Number,
  currency: String (default: 'USD'),
  url: String (required),
  timestamp: Date (required),
  changePercent: Number,
  metadata: {
    category: String,
    brand: String,
    imageUrl: String
  }
}
```

### Alerts Collection
```javascript
{
  _id: ObjectId,
  userId: ObjectId (ref: Users),
  productId: String,
  site: String,
  targetPrice: Number (required),
  condition: String (enum: 'below', 'above', 'change'),
  isActive: Boolean (default: true),
  notificationMethod: String (enum: 'email', 'sms', 'push'),
  createdAt: Date,
  triggeredAt: Date,
  lastTriggered: Date
}
```

### ScrapingLogs Collection
```javascript
{
  _id: ObjectId,
  site: String (required),
  url: String (required),
  status: String (enum: 'success', 'error', 'timeout'),
  responseTime: Number,
  errorMessage: String,
  timestamp: Date (required),
  scrapedData: {
    price: Number,
    productName: String,
    available: Boolean
  }
}
```

### Products Collection (Optional - for tracked products)
```javascript
{
  _id: ObjectId,
  name: String (required),
  category: String,
  sites: [{
    site: String,
    url: String,
    lastScraped: Date,
    isActive: Boolean
  }],
  averagePrice: Number,
  priceHistory: [{
    price: Number,
    timestamp: Date,
    site: String
  }],
  createdAt: Date,
  updatedAt: Date
}
```

## Indexes
- Users: email (unique), createdAt
- Prices: productId + timestamp (compound), site + timestamp
- Alerts: userId + isActive, productId
- ScrapingLogs: timestamp, status

## Data Retention
- Prices: 6+ months history (configurable)
- ScrapingLogs: 30 days rolling window

This schema supports flexible querying, time-series data, and efficient aggregation for analytics.