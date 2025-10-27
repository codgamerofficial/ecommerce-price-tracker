# API Design and Endpoints

## Base URL
`https://api.price-tracker.com/v1`

## Authentication
All endpoints except `/auth/*` require JWT token in Authorization header:
`Authorization: Bearer <jwt_token>`

## Endpoints

### Authentication
- `POST /auth/register` - User registration
- `POST /auth/login` - User login
- `POST /auth/refresh` - Refresh JWT token
- `POST /auth/logout` - Logout user

### Users
- `GET /users/profile` - Get user profile
- `PUT /users/profile` - Update user profile
- `DELETE /users/profile` - Delete user account

### Prices
- `GET /prices` - Get current prices (with filtering/pagination)
  - Query params: site, category, minPrice, maxPrice, sort, limit, offset
- `GET /prices/:productId` - Get specific product price history
- `GET /prices/:productId/current` - Get current price for product
- `GET /prices/history` - Get price history with date range
  - Query params: startDate, endDate, productId, site

### Alerts
- `GET /alerts` - Get user alerts
- `POST /alerts` - Create new alert
- `PUT /alerts/:alertId` - Update alert
- `DELETE /alerts/:alertId` - Delete alert
- `GET /alerts/triggered` - Get triggered alerts

### Products
- `GET /products` - Get tracked products
- `POST /products` - Add product to track
- `PUT /products/:productId` - Update product tracking
- `DELETE /products/:productId` - Stop tracking product

### Analytics
- `GET /analytics/price-changes` - Get price change statistics
- `GET /analytics/top-movers` - Get products with biggest price changes
- `GET /analytics/averages` - Get average prices by category/site

### Admin (Admin role required)
- `GET /admin/scraping-logs` - Get scraping logs
- `POST /admin/scrape` - Trigger manual scraping
- `GET /admin/stats` - Get system statistics
- `PUT /admin/sites` - Update scraping configurations

## Response Format
```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message",
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100
  }
}
```

## Error Response Format
```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid input data",
    "details": { ... }
  }
}
```

## Rate Limiting
- 100 requests per minute for authenticated users
- 10 requests per minute for unauthenticated users
- Burst limit: 20 requests

## Caching
- GET endpoints cached for 5 minutes
- Price history cached for 1 hour
- Analytics data cached for 30 minutes

This API design provides comprehensive functionality with proper authentication, rate limiting, and caching for optimal performance.