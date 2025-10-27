// Mobile-specific utilities and optimizations

export const isMobile = () => {
  return /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) ||
         (window.innerWidth <= 768 && window.innerHeight <= 1024);
};

export const isIOS = () => {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
};

export const isAndroid = () => {
  return /Android/i.test(navigator.userAgent);
};

// Viewport height fix for mobile browsers
export const setVH = () => {
  const vh = window.innerHeight * 0.01;
  document.documentElement.style.setProperty('--vh', `${vh}px`);
};

// Initialize mobile optimizations
export const initMobileOptimizations = () => {
  // Set viewport height
  setVH();
  window.addEventListener('resize', setVH);
  window.addEventListener('orientationchange', () => {
    setTimeout(setVH, 100);
  });

  // Prevent zoom on input focus for iOS
  if (isIOS()) {
    const viewport = document.querySelector('meta[name=viewport]');
    if (viewport) {
      viewport.setAttribute('content', viewport.getAttribute('content') + ', maximum-scale=5.0');
    }
  }

  // Handle pull-to-refresh on mobile
  let startY = 0;
  document.addEventListener('touchstart', (e) => {
    startY = e.touches[0].clientY;
  }, { passive: true });

  document.addEventListener('touchmove', (e) => {
    const currentY = e.touches[0].clientY;
    const diffY = startY - currentY;

    // Prevent pull-to-refresh when not at top
    if (window.scrollY > 0 && diffY > 0) {
      e.preventDefault();
    }
  }, { passive: false });

  // Improve scrolling performance
  document.body.style.WebkitOverflowScrolling = 'touch';

  // Handle keyboard show/hide on mobile
  let originalViewportHeight = window.innerHeight;
  window.addEventListener('resize', () => {
    const currentViewportHeight = window.innerHeight;
    const heightDiff = originalViewportHeight - currentViewportHeight;

    if (heightDiff > 150) { // Keyboard likely shown
      document.body.classList.add('keyboard-visible');
    } else {
      document.body.classList.remove('keyboard-visible');
      originalViewportHeight = currentViewportHeight;
    }
  });
};

// Gesture handling utilities
export class GestureHandler {
  constructor(element, options = {}) {
    this.element = element;
    this.options = {
      onSwipeLeft: null,
      onSwipeRight: null,
      onSwipeUp: null,
      onSwipeDown: null,
      onTap: null,
      onLongPress: null,
      swipeThreshold: 50,
      longPressDelay: 500,
      ...options
    };

    this.touchStartX = 0;
    this.touchStartY = 0;
    this.touchStartTime = 0;
    this.longPressTimer = null;

    this.bindEvents();
  }

  bindEvents() {
    this.element.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false });
    this.element.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false });
    this.element.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: false });
  }

  handleTouchStart(e) {
    this.touchStartX = e.touches[0].clientX;
    this.touchStartY = e.touches[0].clientY;
    this.touchStartTime = Date.now();

    // Start long press timer
    if (this.options.onLongPress) {
      this.longPressTimer = setTimeout(() => {
        this.options.onLongPress(e);
      }, this.options.longPressDelay);
    }
  }

  handleTouchMove(e) {
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  handleTouchEnd(e) {
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }

    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const touchEndTime = Date.now();

    const deltaX = touchEndX - this.touchStartX;
    const deltaY = touchEndY - this.touchStartY;
    const deltaTime = touchEndTime - this.touchStartTime;

    const absDeltaX = Math.abs(deltaX);
    const absDeltaY = Math.abs(deltaY);

    // Check for swipe gestures
    if (Math.max(absDeltaX, absDeltaY) > this.options.swipeThreshold) {
      if (absDeltaX > absDeltaY) {
        // Horizontal swipe
        if (deltaX > 0 && this.options.onSwipeRight) {
          this.options.onSwipeRight(e);
        } else if (deltaX < 0 && this.options.onSwipeLeft) {
          this.options.onSwipeLeft(e);
        }
      } else {
        // Vertical swipe
        if (deltaY > 0 && this.options.onSwipeDown) {
          this.options.onSwipeDown(e);
        } else if (deltaY < 0 && this.options.onSwipeUp) {
          this.options.onSwipeUp(e);
        }
      }
    } else if (deltaTime < 300 && this.options.onTap) {
      // Tap gesture
      this.options.onTap(e);
    }
  }

  destroy() {
    if (this.longPressTimer) {
      clearTimeout(this.longPressTimer);
    }
    this.element.removeEventListener('touchstart', this.handleTouchStart.bind(this));
    this.element.removeEventListener('touchmove', this.handleTouchMove.bind(this));
    this.element.removeEventListener('touchend', this.handleTouchEnd.bind(this));
  }
}

// Mobile-specific performance optimizations
export const optimizeForMobile = () => {
  // Reduce motion for better performance on low-end devices
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.documentElement.style.setProperty('--animation-duration', '0s');
  }

  // Disable hover effects on touch devices
  if ('ontouchstart' in window) {
    document.documentElement.classList.add('touch-device');
  }

  // Optimize image loading for slow connections
  if ('connection' in navigator) {
    const connection = navigator.connection;
    if (connection.effectiveType === 'slow-2g' || connection.effectiveType === '2g') {
      document.documentElement.classList.add('slow-connection');
    }
  }
};