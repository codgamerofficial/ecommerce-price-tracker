import React from 'react';

const PriceCard = ({ product, onClick }) => {
  const getPriceChange = () => {
    if (!product.previousPrice) return null;
    const change = ((product.currentPrice - product.previousPrice) / product.previousPrice) * 100;
    return {
      value: Math.abs(change).toFixed(2),
      isPositive: change > 0,
      isNegative: change < 0,
    };
  };

  const priceChange = getPriceChange();

  return (
    <div
      className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow cursor-pointer border border-gray-200 dark:border-gray-700"
      onClick={() => onClick && onClick(product)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick && onClick(product);
        }
      }}
      aria-label={`View details for ${product.name}`}
    >
      {/* Product Image */}
      <div className="flex items-center mb-4">
        <img
          src={product.image || '/placeholder-product.png'}
          alt={product.name}
          className="w-16 h-16 object-cover rounded-lg mr-4"
          onError={(e) => {
            e.target.src = '/placeholder-product.png';
          }}
        />
        <div className="flex-1 min-w-0">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white truncate">
            {product.name}
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 truncate">
            {product.retailer}
          </p>
        </div>
      </div>

      {/* Price Information */}
      <div className="space-y-2">
        <div className="flex items-baseline space-x-2">
          <span className="text-2xl font-bold text-gray-900 dark:text-white">
            ${product.currentPrice.toFixed(2)}
          </span>
          {priceChange && (
            <span
              className={`text-sm font-medium ${
                priceChange.isPositive
                  ? 'text-red-600 dark:text-red-400'
                  : priceChange.isNegative
                  ? 'text-green-600 dark:text-green-400'
                  : 'text-gray-600 dark:text-gray-400'
              }`}
            >
              {priceChange.isPositive ? '+' : priceChange.isNegative ? '-' : ''}
              {priceChange.value}%
            </span>
          )}
        </div>

        {product.previousPrice && (
          <p className="text-sm text-gray-600 dark:text-gray-400">
            Previous: ${product.previousPrice.toFixed(2)}
          </p>
        )}

        {/* Trend Indicator */}
        {priceChange && (
          <div className="flex items-center space-x-1">
            {priceChange.isPositive ? (
              <svg className="w-4 h-4 text-red-500" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M5.293 7.707a1 1 0 010-1.414l4-4a1 1 0 011.414 0l4 4a1 1 0 01-1.414 1.414L11 5.414V17a1 1 0 11-2 0V5.414L6.707 7.707a1 1 0 01-1.414 0z" clipRule="evenodd" />
              </svg>
            ) : priceChange.isNegative ? (
              <svg className="w-4 h-4 text-green-500" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M14.707 12.293a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L9 14.586V3a1 1 0 012 0v11.586l2.293-2.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
            ) : (
              <svg className="w-4 h-4 text-gray-500" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4H7a1 1 0 100 2h4a1 1 0 100-2V6z" clipRule="evenodd" />
              </svg>
            )}
            <span className="text-xs text-gray-600 dark:text-gray-400">
              {priceChange.isPositive ? 'Increased' : priceChange.isNegative ? 'Decreased' : 'No change'}
            </span>
          </div>
        )}
      </div>

      {/* Last Updated */}
      <div className="mt-4 pt-4 border-t border-gray-200 dark:border-gray-700">
        <p className="text-xs text-gray-500 dark:text-gray-400">
          Last updated: {new Date(product.lastUpdated).toLocaleDateString()}
        </p>
      </div>
    </div>
  );
};

export default PriceCard;