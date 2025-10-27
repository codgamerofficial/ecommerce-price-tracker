import React, { useEffect, useState } from 'react';
import { useSelector, useDispatch } from 'react-redux';
import { fetchPrices, loadPersistedFilters } from '../../store/pricesSlice';
import PriceGrid from './PriceGrid';
import DashboardStats from './DashboardStats';
import LoadingSpinner from '../utils/LoadingSpinner';
import AlertForm from '../alerts/AlertForm';
import ProductCard from './ProductCard';
import FilterPanel from './FilterPanel';
import SearchBar from './SearchBar';
import SortIndicator from './SortIndicator';
import { filterProducts, sortProducts, getSortDirection } from '../../utils/filterUtils';

const PriceDashboard = () => {
  const dispatch = useDispatch();
  const { prices, isLoading, error } = useSelector((state) => state.prices);
  const { user } = useSelector((state) => state.auth);
  const [showAlertForm, setShowAlertForm] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [favorites, setFavorites] = useState([]);
  const [showFilterPanel, setShowFilterPanel] = useState(false);

  // Mock stats - in a real app, this would come from an API
  const stats = {
    totalProducts: prices?.length || 0,
    activeAlerts: 5, // Mock data
    priceChangesToday: 12, // Mock data
    averageSavings: 25.50, // Mock data
  };

  useEffect(() => {
    dispatch(fetchPrices());
    dispatch(loadPersistedFilters());
    if (user) {
      fetchFavorites();
    }
  }, [dispatch, user]);

  const fetchFavorites = async () => {
    try {
      const response = await api.get('/users/favorites');
      setFavorites(response.data.data);
    } catch (error) {
      console.error('Failed to fetch favorites:', error);
    }
  };

  const handleProductClick = (product) => {
    // Navigate to product detail view or open modal
    console.log('Product clicked:', product);
  };

  const handleCreateAlert = (product) => {
    setSelectedProduct(product);
    setShowAlertForm(true);
  };

  const handleAlertSuccess = () => {
    setShowAlertForm(false);
    setSelectedProduct(null);
    // Optionally refresh alerts or show success message
  };

  // Apply filtering and sorting using utility functions
  const filteredAndSortedProducts = React.useMemo(() => {
    if (!prices) return [];

    const filtered = filterProducts(prices, filters);
    const sorted = sortProducts(filtered, filters.sortBy);

    // Apply favorites filter if needed (keeping existing logic)
    return sorted.filter(product =>
      !filters.showFavoritesOnly || favorites.some(fav =>
        fav.productId === product.productId && fav.site === product.site
      )
    );
  }, [prices, filters, favorites]);

  const retailers = [...new Set(prices?.map(product => product.site) || [])];

  if (error) {
    return (
      <div className="text-center py-12">
        <div className="text-red-600 dark:text-red-400 mb-4">
          <svg className="mx-auto h-12 w-12" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        </div>
        <h3 className="text-lg font-medium text-gray-900 dark:text-white mb-2">
          Error loading dashboard
        </h3>
        <p className="text-gray-600 dark:text-gray-400 mb-4">
          {error.message || 'Something went wrong while loading the dashboard.'}
        </p>
        <button
          onClick={() => dispatch(fetchPrices())}
          className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-white">
            Price Dashboard
          </h1>
          <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
            Track and compare product prices across retailers
          </p>
        </div>
      </div>

      {/* Stats */}
      <DashboardStats stats={stats} />

      {/* Enhanced Search and Quick Filters */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-4 sm:p-6 border border-gray-200 dark:border-gray-700">
        <div className="flex flex-col lg:flex-row gap-4">
          {/* Enhanced Search */}
          <div className="flex-1">
            <SearchBar />
          </div>

          {/* Quick Sort Options */}
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => dispatch(setFilters({ sortBy: 'price-low-to-high' }))}
              className={`px-3 py-2 rounded-md text-sm font-medium transition-colors touch-manipulation ${
                filters.sortBy === 'price-low-to-high'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              Price Low-High
              <SortIndicator sortBy="price-low-to-high" currentSort={filters.sortBy} direction="asc" />
            </button>
            <button
              onClick={() => dispatch(setFilters({ sortBy: 'price-high-to-low' }))}
              className={`px-3 py-2 rounded-md text-sm font-medium transition-colors touch-manipulation ${
                filters.sortBy === 'price-high-to-low'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              Price High-Low
              <SortIndicator sortBy="price-high-to-low" currentSort={filters.sortBy} direction="desc" />
            </button>
            <button
              onClick={() => dispatch(setFilters({ sortBy: 'discount-amount' }))}
              className={`px-3 py-2 rounded-md text-sm font-medium transition-colors touch-manipulation ${
                filters.sortBy === 'discount-amount'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              Best Deals
              <SortIndicator sortBy="discount-amount" currentSort={filters.sortBy} direction="desc" />
            </button>
          </div>

          {/* Filter Toggle Button */}
          <button
            onClick={() => setShowFilterPanel(!showFilterPanel)}
            className="lg:hidden px-4 py-2 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700 transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 touch-manipulation"
          >
            {showFilterPanel ? 'Hide Filters' : 'Show Filters'}
          </button>
        </div>
      </div>

      {/* Advanced Filter Panel */}
      <FilterPanel isOpen={showFilterPanel} onToggle={() => setShowFilterPanel(!showFilterPanel)} />

      {/* Products Grid */}
      {isLoading ? (
        <LoadingSpinner message="Loading products..." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
          {filteredAndSortedProducts.map(product => (
            <ProductCard
              key={`${product.productId}-${product.site}`}
              product={product}
              onAlertCreate={handleCreateAlert}
            />
          ))}
        </div>
      )}

      {/* Alert Form Modal */}
      {showAlertForm && selectedProduct && (
        <AlertForm
          product={selectedProduct}
          onClose={() => {
            setShowAlertForm(false);
            setSelectedProduct(null);
          }}
          onSuccess={handleAlertSuccess}
        />
      )}
    </div>
  );
};

export default PriceDashboard;