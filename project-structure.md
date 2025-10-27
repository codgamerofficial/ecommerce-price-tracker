# Project Directory Structure

```
price-tracker-app/
├── frontend/
│   ├── public/
│   │   ├── index.html
│   │   ├── favicon.ico
│   │   └── manifest.json
│   ├── src/
│   │   ├── components/
│   │   │   ├── common/
│   │   │   │   ├── Header.js
│   │   │   │   ├── Footer.js
│   │   │   │   ├── LoadingSpinner.js
│   │   │   │   └── ErrorBoundary.js
│   │   │   ├── dashboard/
│   │   │   │   ├── PriceDashboard.js
│   │   │   │   ├── CurrentPrices.js
│   │   │   │   └── PriceCard.js
│   │   │   ├── charts/
│   │   │   │   ├── HistoricalChart.js
│   │   │   │   └── ChartControls.js
│   │   │   ├── tables/
│   │   │   │   ├── ComparisonTable.js
│   │   │   │   ├── FilterControls.js
│   │   │   │   └── SortControls.js
│   │   │   └── alerts/
│   │   │       ├── AlertList.js
│   │   │       └── AlertSettings.js
│   │   ├── hooks/
│   │   │   ├── usePrices.js
│   │   │   ├── useAlerts.js
│   │   │   └── useAuth.js
│   │   ├── contexts/
│   │   │   ├── ThemeContext.js
│   │   │   └── AuthContext.js
│   │   ├── services/
│   │   │   ├── api.js
│   │   │   └── websocket.js
│   │   ├── utils/
│   │   │   ├── formatters.js
│   │   │   └── validators.js
│   │   ├── App.js
│   │   ├── index.js
│   │   └── styles/
│   │       ├── theme.js
│   │       └── global.css
│   ├── package.json
│   ├── .env
│   └── README.md
├── backend/
│   ├── src/
│   │   ├── controllers/
│   │   │   ├── authController.js
│   │   │   ├── priceController.js
│   │   │   ├── alertController.js
│   │   │   └── userController.js
│   │   ├── models/
│   │   │   ├── User.js
│   │   │   ├── Price.js
│   │   │   ├── Alert.js
│   │   │   └── ScrapingLog.js
│   │   ├── routes/
│   │   │   ├── auth.js
│   │   │   ├── prices.js
│   │   │   ├── alerts.js
│   │   │   └── users.js
│   │   ├── services/
│   │   │   ├── scrapingService.js
│   │   │   ├── alertService.js
│   │   │   ├── emailService.js
│   │   │   └── cacheService.js
│   │   ├── middleware/
│   │   │   ├── auth.js
│   │   │   ├── rateLimit.js
│   │   │   ├── errorHandler.js
│   │   │   └── cors.js
│   │   ├── config/
│   │   │   ├── database.js
│   │   │   ├── jwt.js
│   │   │   └── scraping.js
│   │   ├── utils/
│   │   │   ├── logger.js
│   │   │   └── validators.js
│   │   ├── app.js
│   │   └── server.js
│   ├── tests/
│   │   ├── unit/
│   │   ├── integration/
│   │   └── e2e/
│   ├── scripts/
│   │   ├── scrape.js
│   │   └── seed.js
│   ├── package.json
│   ├── .env
│   ├── Dockerfile
│   └── README.md
├── docker/
│   ├── docker-compose.yml
│   ├── Dockerfile.frontend
│   └── Dockerfile.backend
├── docs/
│   ├── API.md
│   ├── database-schema.md
│   └── deployment.md
├── .github/
│   └── workflows/
│       └── ci-cd.yml
├── package.json
├── README.md
└── .gitignore
```

This structure separates frontend and backend concerns, organizes code by feature, and includes necessary configuration files for development and deployment.