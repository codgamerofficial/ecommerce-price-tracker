import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import api from '../services/api';

export const fetchNotificationHistory = createAsyncThunk(
  'notifications/fetchHistory',
  async ({ page = 1, limit = 20 } = {}, { rejectWithValue }) => {
    try {
      const response = await api.get('/notifications/history', {
        params: { page, limit }
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response.data);
    }
  }
);

export const fetchNotificationStats = createAsyncThunk(
  'notifications/fetchStats',
  async ({ days = 30 } = {}, { rejectWithValue }) => {
    try {
      const response = await api.get('/notifications/stats', {
        params: { days }
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response.data);
    }
  }
);

export const updateNotificationPreferences = createAsyncThunk(
  'notifications/updatePreferences',
  async (preferences, { rejectWithValue }) => {
    try {
      const response = await api.put('/notifications/preferences', preferences);
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response.data);
    }
  }
);

export const fetchNotificationPreferences = createAsyncThunk(
  'notifications/fetchPreferences',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.get('/notifications/preferences');
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response.data);
    }
  }
);

export const deleteNotificationHistory = createAsyncThunk(
  'notifications/deleteHistory',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.delete('/notifications/history');
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response.data);
    }
  }
);

export const optOutOfNotifications = createAsyncThunk(
  'notifications/optOut',
  async (_, { rejectWithValue }) => {
    try {
      const response = await api.post('/notifications/optout');
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response.data);
    }
  }
);

const initialState = {
  history: [],
  stats: null,
  preferences: {
    notifications: {
      email: true,
      push: false,
      sms: false
    },
    gdprConsent: {
      marketingEmails: false,
      dataProcessing: true,
      consentDate: null,
      consentVersion: '1.0'
    }
  },
  pagination: {
    page: 1,
    limit: 20,
    total: 0,
    pages: 0
  },
  isLoading: false,
  error: null,
};

const notificationsSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    clearHistory: (state) => {
      state.history = [];
      state.pagination = initialState.pagination;
    },
  },
  extraReducers: (builder) => {
    builder
      // Fetch history
      .addCase(fetchNotificationHistory.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchNotificationHistory.fulfilled, (state, action) => {
        state.isLoading = false;
        state.history = action.payload.data;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchNotificationHistory.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })

      // Fetch stats
      .addCase(fetchNotificationStats.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchNotificationStats.fulfilled, (state, action) => {
        state.isLoading = false;
        state.stats = action.payload.data;
      })
      .addCase(fetchNotificationStats.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })

      // Update preferences
      .addCase(updateNotificationPreferences.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(updateNotificationPreferences.fulfilled, (state, action) => {
        state.isLoading = false;
        state.preferences = action.payload.data;
      })
      .addCase(updateNotificationPreferences.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })

      // Fetch preferences
      .addCase(fetchNotificationPreferences.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchNotificationPreferences.fulfilled, (state, action) => {
        state.isLoading = false;
        state.preferences = action.payload.data;
      })
      .addCase(fetchNotificationPreferences.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })

      // Delete history
      .addCase(deleteNotificationHistory.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(deleteNotificationHistory.fulfilled, (state, action) => {
        state.isLoading = false;
        state.history = [];
        state.pagination = initialState.pagination;
      })
      .addCase(deleteNotificationHistory.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })

      // Opt out
      .addCase(optOutOfNotifications.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(optOutOfNotifications.fulfilled, (state, action) => {
        state.isLoading = false;
        state.preferences = action.payload.data;
      })
      .addCase(optOutOfNotifications.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      });
  },
});

export const { clearError, clearHistory } = notificationsSlice.actions;
export default notificationsSlice.reducer;