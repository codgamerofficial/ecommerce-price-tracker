import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './components/layout/App.jsx'
import './index.css'
import './utils/performance.js' // Initialize performance monitoring
import { initMobileOptimizations, optimizeForMobile } from './utils/mobile.js' // Initialize mobile optimizations

// Initialize mobile optimizations
initMobileOptimizations();
optimizeForMobile();

// Register service worker for PWA functionality
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js')
      .then((registration) => {
        console.log('SW registered: ', registration);
      })
      .catch((registrationError) => {
        console.log('SW registration failed: ', registrationError);
      });
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
