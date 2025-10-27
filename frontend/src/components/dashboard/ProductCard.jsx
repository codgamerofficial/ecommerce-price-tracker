import React, { useState, memo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import api from '../../services/api';

const ProductCard = memo(({ product, onAlertCreate }) => {
  const [isFavorite, setIsFavorite] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const dispatch = useDispatch();
  const { user } = useSelector(state => state.auth);

  const handleToggleFavorite = async () => {
    if (!user) return;

    try {
      setIsLoading(true);
      if (isFavorite) {
        await api.delete(`/users/favorites/${product.productId}/${product.site}`);
        setIsFavorite(false);
      } else {
        await api.post('/users/favorites', {
          productId: product.productId,
          site: product.site,
          productName: product.name || product.title
        });
        setIsFavorite(true);
      }
    } catch (error) {
      console.error('Failed to toggle favorite:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateAlert = () => {
    if (onAlertCreate) {
      onAlertCreate(product);
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg shadow-md p-4 sm:p-6 hover:shadow-lg transition-shadow border border-gray-200 dark:border-gray-700 touch-manipulation">
      <div className="flex justify-between items-start mb-4">
        <div className="flex-1">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2 line-clamp-2">
            {product.name || product.title}
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">{product.site}</p>
        </div>
        {user && (
          <button
            onClick={handleToggleFavorite}
            disabled={isLoading}
            className={`p-2 rounded-full transition-colors ${
              isFavorite
                ? 'text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20'
                : 'text-gray-400 dark:text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-700'
            }`}
            title={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
          >
            <svg className="w-5 h-5" fill={isFavorite ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>
        )}
      </div>

      <div className="mb-4">
        <div className="text-2xl font-bold text-green-600 mb-1">
          ${product.price?.toFixed(2)}
        </div>
        {product.originalPrice && product.originalPrice > product.price && (
          <div className="text-sm text-gray-500 dark:text-gray-400 line-through">
            ${product.originalPrice.toFixed(2)}
          </div>
        )}
      </div>

      {product.priceHistory && product.priceHistory.length > 1 && (
        <div className="mb-4">
          <div className="text-sm text-gray-600 dark:text-gray-400">
            Change: {product.priceHistory[product.priceHistory.length - 1].change > 0 ? '+' : ''}
            {product.priceHistory[product.priceHistory.length - 1].change.toFixed(2)}%
          </div>
        </div>
      )}

      <div className="flex space-x-2">
        <a
          href={product.url}
          target="_blank"
          rel="noopener noreferrer"
          className="flex-1 bg-blue-600 text-white px-4 py-2 rounded-md text-center text-sm font-medium hover:bg-blue-700 transition-colors touch-manipulation"
        >
          View Product
        </a>
        {user && (
          <button
            onClick={handleCreateAlert}
            className="px-4 py-2 bg-yellow-500 text-white rounded-md text-sm font-medium hover:bg-yellow-600 transition-colors touch-manipulation"
            title="Create price alert"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-5 5v-5zM4.868 12.683A17.925 17.925 0 0112 21c7.962 0 12-1.21 12-2.683m-12 2.683a17.925 17.925 0 01-7.132-8.317M12 21c4.411 0 8-4.03 8-9s-3.589-9-8-9-8 4.03-8 9a9.06 9.06 0 001.832 5.683L4 21l4.868-8.317z" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
});

ProductCard.displayName = 'ProductCard';

export default ProductCard;