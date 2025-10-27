import React, { useEffect, Suspense, lazy } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Provider, useDispatch } from 'react-redux';
import { store } from '../../store';
import { setSystemPreference } from '../../store/themeSlice';

// Lazy load components for code splitting
const Header = lazy(() => import('./Header'));
const Sidebar = lazy(() => import('./Sidebar'));
const Footer = lazy(() => import('./Footer'));
const Dashboard = lazy(() => import('../dashboard/PriceDashboard'));
const LoginForm = lazy(() => import('../auth/LoginForm'));
const RegisterForm = lazy(() => import('../auth/RegisterForm'));
const UserProfile = lazy(() => import('../profile/UserProfile'));
const ProtectedRoute = lazy(() => import('../auth/ProtectedRoute'));
const LoadingSpinner = lazy(() => import('../utils/LoadingSpinner'));
const ErrorBoundary = lazy(() => import('../utils/ErrorBoundary'));
const Toast = lazy(() => import('../utils/Toast'));

import './App.css';

const AppContent = () => {
  const dispatch = useDispatch();

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (e) => {
      dispatch(setSystemPreference(e.matches ? 'dark' : 'light'));
    };

    // Set initial system preference
    dispatch(setSystemPreference(mediaQuery.matches ? 'dark' : 'light'));

    // Listen for changes
    mediaQuery.addEventListener('change', handleChange);

    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [dispatch]);

  return (
    <ErrorBoundary>
      <Router>
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors">
          <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600"></div></div>}>
            <Header />
            <div className="flex">
              <Sidebar />
              <main className="flex-1 p-6">
                <Suspense fallback={<LoadingSpinner message="Loading page..." />}>
                  <Routes>
                    <Route path="/" element={<Navigate to="/dashboard" replace />} />
                    <Route path="/dashboard" element={
                      <ProtectedRoute>
                        <Dashboard />
                      </ProtectedRoute>
                    } />
                    <Route path="/profile" element={
                      <ProtectedRoute>
                        <UserProfile />
                      </ProtectedRoute>
                    } />
                    <Route path="/login" element={<LoginForm />} />
                    <Route path="/register" element={<RegisterForm />} />
                  </Routes>
                </Suspense>
              </main>
            </div>
            <Footer />
            <Toast />
          </Suspense>
        </div>
      </Router>
    </ErrorBoundary>
  );
};

function App() {
  return (
    <Provider store={store}>
      <AppContent />
    </Provider>
  );
}

export default App;