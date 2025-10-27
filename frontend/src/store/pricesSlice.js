import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import axios from 'axios';

const API_BASE_URL = 'http://localhost:3000/api';

export const fetchPrices = createAsyncThunk(
  'prices/fetchPrices',
  async ({ productId, retailer, dateRange }, { rejectWithValue }) => {
    try {
      const params = new URLSearchParams();
      if (productId) params.append('productId', productId);
      if (retailer) params.append('retailer', retailer);
      if (dateRange) params.append('dateRange', dateRange);

      const response = await axios.get(`${API_BASE_URL}/prices?${params}`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response.data);
    }
  }
);

export const fetchPriceHistory = createAsyncThunk(
  'prices/fetchPriceHistory',
  async ({ productId, days = 30 }, { rejectWithValue }) => {
    try {
      const response = await axios.get(`${API_BASE_URL}/prices/history/${productId}?days=${days}`);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response.data);
    }
  }
);

const initialState = {
  prices: [],
  priceHistory: [],
  isLoading: false,
  error: null,
  filters: {
    retailer: '',
    category: '',
    search: '',
    priceRange: { min: '', max: '' },
    availability: '',
    discountPercentage: '',
    sortBy: 'price-low-to-high',
    sortOrder: 'asc',
  },
  filterPersistence: JSON.parse(localStorage.getItem('priceFilters') || '{}'),
};

const pricesSlice = createSlice({
  name: 'prices',
  initialState,
  reducers: {
    setFilters: (state, action) => {
      state.filters = { ...state.filters, ...action.payload };
      // Persist filters to localStorage
      localStorage.setItem('priceFilters', JSON.stringify(state.filters));
    },
    clearFilters: (state) => {
      state.filters = {
        retailer: '',
        category: '',
        search: '',
        priceRange: { min: '', max: '' },
        availability: '',
        discountPercentage: '',
        sortBy: 'price-low-to-high',
        sortOrder: 'asc',
      };
      localStorage.removeItem('priceFilters');
    },
    clearError: (state) => {
      state.error = null;
    },
    loadPersistedFilters: (state) => {
      const persisted = JSON.parse(localStorage.getItem('priceFilters') || '{}');
      if (Object.keys(persisted).length > 0) {
        state.filters = { ...state.filters, ...persisted };
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchPrices.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchPrices.fulfilled, (state, action) => {
        state.isLoading = false;
        state.prices = action.payload;
      })
      .addCase(fetchPrices.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      .addCase(fetchPriceHistory.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchPriceHistory.fulfilled, (state, action) => {
        state.isLoading = false;
        state.priceHistory = action.payload;
      })
      .addCase(fetchPriceHistory.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      });
  },
});

export const { setFilters, clearFilters, clearError, loadPersistedFilters } = pricesSlice.actions;
export default pricesSlice.reducer;