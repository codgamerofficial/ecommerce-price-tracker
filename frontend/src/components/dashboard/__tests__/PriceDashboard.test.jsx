import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { Provider } from 'react-redux';
import configureStore from 'redux-mock-store';
import thunk from 'redux-thunk';
import PriceDashboard from '../PriceDashboard';
import { fetchPrices, loadPersistedFilters } from '../../../store/pricesSlice';

// Mock all dependencies
jest.mock('../../../store/pricesSlice', () => ({
  fetchPrices: jest.fn(),
  loadPersistedFilters: jest.fn(),
  setFilters: jest.fn()
}));

jest.mock('../../../utils/filterUtils', () => ({
  filterProducts: jest.fn(),
  sortProducts: jest.fn(),
  getSortDirection: jest.fn()
}));

jest.mock('../PriceGrid', () => () => <div data-testid="price-grid">PriceGrid</div>);
jest.mock('../DashboardStats', () => ({ stats }) => (
  <div data-testid="dashboard-stats">{JSON.stringify(stats)}</div>
));
jest.mock('../LoadingSpinner', () => ({ message }) => (
  <div data-testid="loading-spinner">{message}</div>
));
jest.mock('../alerts/AlertForm', () => ({ onClose, onSuccess }) => (
  <div data-testid="alert-form">
    AlertForm
    <button onClick={onClose} data-testid="close-alert">Close</button>
    <button onClick={onSuccess} data-testid="success-alert">Success</button>
  </div>
));
jest.mock('../ProductCard', () => ({ product, onAlertCreate }) => (
  <div data-testid={`product-card-${product.productId}`}>
    {product.productName}
    <button onClick={() => onAlertCreate(product)} data-testid={`alert-btn-${product.productId}`}>
      Create Alert
    </button>
  </div>
));
jest.mock('../FilterPanel', () => ({ isOpen, onToggle }) => (
  <div data-testid="filter-panel">
    {isOpen ? 'Filter Panel Open' : 'Filter Panel Closed'}
    <button onClick={onToggle} data-testid="toggle-filter">Toggle</button>
  </div>
));
jest.mock('../SearchBar', () => () => <div data-testid="search-bar">SearchBar</div>);
jest.mock('../SortIndicator', () => () => <div data-testid="sort-indicator">SortIndicator</div>);

jest.mock('../../../services/api', () => ({
  get: jest.fn()
}));

const mockStore = configureStore([thunk]);

const mockPrices = [
  {
    productId: 'product1',
    site: 'amazon',
    productName: 'Test Product 1',
    currentPrice: 99.99,
    previousPrice: 109.99,
    changePercent: -9.09
  },
  {
    productId: 'product2',
    site: 'walmart',
    productName: 'Test Product 2',
    currentPrice: 89.99,
    previousPrice: null,
    changePercent: 0
  }
];

const renderWithProviders = (component, initialState = {}) => {
  const store = mockStore({
    prices: {
      prices: mockPrices,
      isLoading: false,
      error: null,
      filters: {
        sortBy: 'price-low-to-high',
        showFavoritesOnly: false
      },
      ...initialState.prices
    },
    auth: {
      user: { id: 'user1', name: 'Test User' },
      ...initialState.auth
    }
  });

  return {
    ...render(
      <Provider store={store}>
        {component}
      </Provider>
    ),
    store
  };
};

describe('PriceDashboard', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    fetchPrices.mockReturnValue({ type: 'prices/fetchPrices/fulfilled' });
    loadPersistedFilters.mockReturnValue({ type: 'prices/loadPersistedFilters/fulfilled' });
  });

  it('renders dashboard correctly', () => {
    renderWithProviders(<PriceDashboard />);

    expect(screen.getByText('Price Dashboard')).toBeInTheDocument();
    expect(screen.getByText('Track and compare product prices across retailers')).toBeInTheDocument();
    expect(screen.getByTestId('dashboard-stats')).toBeInTheDocument();
    expect(screen.getByTestId('search-bar')).toBeInTheDocument();
    expect(screen.getByTestId('filter-panel')).toBeInTheDocument();
  });

  it('displays stats correctly', () => {
    renderWithProviders(<PriceDashboard />);

    const statsElement = screen.getByTestId('dashboard-stats');
    expect(statsElement).toBeInTheDocument();

    // Check if stats contain expected data
    const stats = JSON.parse(statsElement.textContent);
    expect(stats.totalProducts).toBe(2);
    expect(stats.activeAlerts).toBe(5);
    expect(stats.priceChangesToday).toBe(12);
    expect(stats.averageSavings).toBe(25.5);
  });

  it('renders product cards', () => {
    renderWithProviders(<PriceDashboard />);

    expect(screen.getByTestId('product-card-product1')).toBeInTheDocument();
    expect(screen.getByTestId('product-card-product2')).toBeInTheDocument();
    expect(screen.getByText('Test Product 1')).toBeInTheDocument();
    expect(screen.getByText('Test Product 2')).toBeInTheDocument();
  });

  it('shows loading spinner when loading', () => {
    renderWithProviders(<PriceDashboard />, {
      prices: { isLoading: true }
    });

    expect(screen.getByTestId('loading-spinner')).toBeInTheDocument();
    expect(screen.getByText('Loading products...')).toBeInTheDocument();
  });

  it('shows error state when there is an error', () => {
    const errorMessage = 'Failed to load prices';
    renderWithProviders(<PriceDashboard />, {
      prices: { error: { message: errorMessage } }
    });

    expect(screen.getByText('Error loading dashboard')).toBeInTheDocument();
    expect(screen.getByText(errorMessage)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument();
  });

  it('retries loading on error button click', () => {
    renderWithProviders(<PriceDashboard />, {
      prices: { error: { message: 'Error' } }
    });

    const retryButton = screen.getByRole('button', { name: /try again/i });
    fireEvent.click(retryButton);

    expect(fetchPrices).toHaveBeenCalled();
  });

  it('opens alert form when create alert is clicked', () => {
    renderWithProviders(<PriceDashboard />);

    const alertButton = screen.getByTestId('alert-btn-product1');
    fireEvent.click(alertButton);

    expect(screen.getByTestId('alert-form')).toBeInTheDocument();
  });

  it('closes alert form when close button is clicked', () => {
    renderWithProviders(<PriceDashboard />);

    // Open alert form
    const alertButton = screen.getByTestId('alert-btn-product1');
    fireEvent.click(alertButton);

    expect(screen.getByTestId('alert-form')).toBeInTheDocument();

    // Close alert form
    const closeButton = screen.getByTestId('close-alert');
    fireEvent.click(closeButton);

    expect(screen.queryByTestId('alert-form')).not.toBeInTheDocument();
  });

  it('handles alert success', () => {
    renderWithProviders(<PriceDashboard />);

    // Open alert form
    const alertButton = screen.getByTestId('alert-btn-product1');
    fireEvent.click(alertButton);

    expect(screen.getByTestId('alert-form')).toBeInTheDocument();

    // Trigger success
    const successButton = screen.getByTestId('success-alert');
    fireEvent.click(successButton);

    expect(screen.queryByTestId('alert-form')).not.toBeInTheDocument();
  });

  it('toggles filter panel', () => {
    renderWithProviders(<PriceDashboard />);

    const toggleButton = screen.getByTestId('toggle-filter');
    const filterPanel = screen.getByTestId('filter-panel');

    // Initially closed
    expect(filterPanel).toHaveTextContent('Filter Panel Closed');

    // Toggle open
    fireEvent.click(toggleButton);
    expect(filterPanel).toHaveTextContent('Filter Panel Open');

    // Toggle closed again
    fireEvent.click(toggleButton);
    expect(filterPanel).toHaveTextContent('Filter Panel Closed');
  });

  it('dispatches fetchPrices and loadPersistedFilters on mount', () => {
    renderWithProviders(<PriceDashboard />);

    expect(fetchPrices).toHaveBeenCalled();
    expect(loadPersistedFilters).toHaveBeenCalled();
  });

  it('fetches favorites when user is logged in', async () => {
    const mockApi = require('../../../services/api');
    mockApi.get.mockResolvedValue({ data: { data: ['fav1', 'fav2'] } });

    renderWithProviders(<PriceDashboard />);

    await waitFor(() => {
      expect(mockApi.get).toHaveBeenCalledWith('/users/favorites');
    });
  });

  it('handles sort button clicks', () => {
    const { setFilters } = require('../../../store/pricesSlice');

    renderWithProviders(<PriceDashboard />);

    const priceLowHighButton = screen.getByText('Price Low-High');
    fireEvent.click(priceLowHighButton);

    expect(setFilters).toHaveBeenCalledWith({ sortBy: 'price-low-to-high' });

    const priceHighLowButton = screen.getByText('Price High-Low');
    fireEvent.click(priceHighLowButton);

    expect(setFilters).toHaveBeenCalledWith({ sortBy: 'price-high-to-low' });

    const bestDealsButton = screen.getByText('Best Deals');
    fireEvent.click(bestDealsButton);

    expect(setFilters).toHaveBeenCalledWith({ sortBy: 'discount-amount' });
  });

  it('applies correct CSS classes to sort buttons', () => {
    renderWithProviders(<PriceDashboard />, {
      prices: { filters: { sortBy: 'price-low-to-high' } }
    });

    const activeButton = screen.getByText('Price Low-High');
    expect(activeButton).toHaveClass('bg-blue-600', 'text-white');

    const inactiveButton = screen.getByText('Price High-Low');
    expect(inactiveButton).toHaveClass('bg-gray-100', 'dark:bg-gray-700');
  });

  it('calculates retailers from prices', () => {
    renderWithProviders(<PriceDashboard />);

    // The retailers calculation happens internally
    // We can verify the component renders without errors
    expect(screen.getByText('Price Dashboard')).toBeInTheDocument();
  });

  it('handles empty prices array', () => {
    renderWithProviders(<PriceDashboard />, {
      prices: { prices: [] }
    });

    expect(screen.getByText('Price Dashboard')).toBeInTheDocument();
    // Should render without product cards
    expect(screen.queryByTestId(/product-card/)).not.toBeInTheDocument();
  });

  it('handles null prices', () => {
    renderWithProviders(<PriceDashboard />, {
      prices: { prices: null }
    });

    expect(screen.getByText('Price Dashboard')).toBeInTheDocument();
  });

  it('handles favorites fetch error gracefully', async () => {
    const mockApi = require('../../../services/api');
    const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    mockApi.get.mockRejectedValue(new Error('API Error'));

    renderWithProviders(<PriceDashboard />);

    await waitFor(() => {
      expect(consoleSpy).toHaveBeenCalledWith('Failed to fetch favorites:', expect.any(Error));
    });

    consoleSpy.mockRestore();
  });
});