import { onCLS, onFID, onFCP, onLCP, onTTFB } from 'web-vitals';

// Performance monitoring utility
class PerformanceMonitor {
  constructor() {
    this.metrics = {};
    this.init();
  }

  init() {
    // Measure Core Web Vitals
    getCLS(this.handleCLS);
    getFID(this.handleFID);
    getFCP(this.handleFCP);
    getLCP(this.handleLCP);
    getTTFB(this.handleTTFB);

    // Monitor navigation timing
    if (window.performance && window.performance.timing) {
      window.addEventListener('load', () => {
        setTimeout(() => {
          this.measureNavigationTiming();
        }, 0);
      });
    }

    // Monitor resource loading
    this.observeResourceLoading();

    // Monitor user interactions
    this.observeInteractions();
  }

  handleCLS = (metric) => {
    this.metrics.cls = metric.value;
    this.reportMetric('CLS', metric.value, metric.rating);
  };

  handleFID = (metric) => {
    this.metrics.fid = metric.value;
    this.reportMetric('FID', metric.value, metric.rating);
  };

  handleFCP = (metric) => {
    this.metrics.fcp = metric.value;
    this.reportMetric('FCP', metric.value, metric.rating);
  };

  handleLCP = (metric) => {
    this.metrics.lcp = metric.value;
    this.reportMetric('LCP', metric.value, metric.rating);
  };

  handleTTFB = (metric) => {
    this.metrics.ttfb = metric.value;
    this.reportMetric('TTFB', metric.value, metric.rating);
  };

  measureNavigationTiming() {
    const timing = window.performance.timing;
    const navigationStart = timing.navigationStart;

    const loadTime = timing.loadEventEnd - navigationStart;
    const domReady = timing.domContentLoadedEventEnd - navigationStart;
    const firstPaint = this.getFirstPaintTime();
    const firstContentfulPaint = this.getFirstContentfulPaintTime();

    this.metrics.loadTime = loadTime;
    this.metrics.domReady = domReady;
    this.metrics.firstPaint = firstPaint;
    this.metrics.firstContentfulPaint = firstContentfulPaint;

    this.reportMetric('Load Time', loadTime, loadTime < 2000 ? 'good' : 'poor');
    this.reportMetric('DOM Ready', domReady, domReady < 1500 ? 'good' : 'needs-improvement');
    if (firstPaint) this.reportMetric('First Paint', firstPaint, firstPaint < 1000 ? 'good' : 'needs-improvement');
    if (firstContentfulPaint) this.reportMetric('First Contentful Paint', firstContentfulPaint, firstContentfulPaint < 1500 ? 'good' : 'needs-improvement');
  }

  getFirstPaintTime() {
    if (window.performance && window.performance.getEntriesByType) {
      const paintEntries = window.performance.getEntriesByType('paint');
      const fpEntry = paintEntries.find(entry => entry.name === 'first-paint');
      return fpEntry ? fpEntry.startTime : null;
    }
    return null;
  }

  getFirstContentfulPaintTime() {
    if (window.performance && window.performance.getEntriesByType) {
      const paintEntries = window.performance.getEntriesByType('paint');
      const fcpEntry = paintEntries.find(entry => entry.name === 'first-contentful-paint');
      return fcpEntry ? fcpEntry.startTime : null;
    }
    return null;
  }

  observeResourceLoading() {
    if (window.performance && window.performance.getEntriesByType) {
      window.addEventListener('load', () => {
        setTimeout(() => {
          const resources = window.performance.getEntriesByType('resource');
          const slowResources = resources.filter(resource =>
            resource.duration > 1000 && resource.transferSize > 0
          );

          if (slowResources.length > 0) {
            console.warn('Slow resources detected:', slowResources.map(r => ({
              url: r.name,
              duration: r.duration,
              size: r.transferSize
            })));
          }
        }, 1000);
      });
    }
  }

  observeInteractions() {
    let interactionCount = 0;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        interactionCount++;
        if (entry.interactionId && entry.duration > 100) {
          console.warn('Slow interaction detected:', {
            type: entry.name,
            duration: entry.duration,
            target: entry.target?.tagName
          });
        }
      }
    });

    try {
      observer.observe({ entryTypes: ['event'] });
    } catch (e) {
      // Fallback for browsers that don't support event timing
    }

    // Report interaction count periodically
    setInterval(() => {
      if (interactionCount > 0) {
        this.reportMetric('Interactions per minute', interactionCount, 'info');
        interactionCount = 0;
      }
    }, 60000);
  }

  reportMetric(name, value, rating) {
    const metric = {
      name,
      value: typeof value === 'number' ? Math.round(value * 100) / 100 : value,
      rating,
      timestamp: Date.now(),
      url: window.location.href,
      userAgent: navigator.userAgent,
      connection: this.getConnectionInfo()
    };

    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.log(`[Performance] ${name}: ${metric.value} (${rating})`);
    }

    // Store metrics for potential sending to analytics service
    this.storeMetric(metric);

    // Send to analytics service (implement based on your analytics provider)
    this.sendToAnalytics(metric);
  }

  getConnectionInfo() {
    if ('connection' in navigator) {
      const conn = navigator.connection;
      return {
        effectiveType: conn.effectiveType,
        downlink: conn.downlink,
        rtt: conn.rtt
      };
    }
    return null;
  }

  storeMetric(metric) {
    // Store in localStorage for debugging (limit to last 100 metrics)
    try {
      const stored = JSON.parse(localStorage.getItem('performance-metrics') || '[]');
      stored.push(metric);
      if (stored.length > 100) {
        stored.shift();
      }
      localStorage.setItem('performance-metrics', JSON.stringify(stored));
    } catch (e) {
      // Ignore storage errors
    }
  }

  sendToAnalytics(metric) {
    // Implement based on your analytics service
    // Example: Google Analytics, Mixpanel, etc.
    if (window.gtag) {
      window.gtag('event', 'performance_metric', {
        event_category: 'Performance',
        event_label: metric.name,
        value: metric.value,
        custom_map: {
          rating: metric.rating,
          url: metric.url
        }
      });
    }
  }

  getMetrics() {
    return { ...this.metrics };
  }

  clearStoredMetrics() {
    try {
      localStorage.removeItem('performance-metrics');
    } catch (e) {
      // Ignore
    }
  }
}

// Create singleton instance
const performanceMonitor = new PerformanceMonitor();

export default performanceMonitor;