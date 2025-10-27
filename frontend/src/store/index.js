import { configureStore } from '@reduxjs/toolkit';
import themeSlice from './themeSlice';
import authSlice from './authSlice';
import pricesSlice from './pricesSlice';
import alertsSlice from './alertsSlice';
import notificationsSlice from './notificationsSlice';

export const store = configureStore({
  reducer: {
    theme: themeSlice,
    auth: authSlice,
    prices: pricesSlice,
    alerts: alertsSlice,
    notifications: notificationsSlice,
  },
});

export const RootState = () => store.getState();
export const AppDispatch = () => store.dispatch;