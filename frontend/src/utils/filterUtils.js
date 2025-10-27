// Utility functions for filtering and sorting products

export const filterProducts = (products, filters) => {
  return products.filter(product => {
    // Search filter with fuzzy matching
    if (filters.search) {
      const searchTerm = filters.search.toLowerCase();
      const productName = (product.name || product.title || '').toLowerCase();
      const category = (product.category || '').toLowerCase();

      if (!fuzzyMatch(searchTerm, productName) && !fuzzyMatch(searchTerm, category)) {
        return false;
      }
    }

    // Price range filter
    if (filters.priceRange.min && product.price < parseFloat(filters.priceRange.min)) {
      return false;
    }
    if (filters.priceRange.max && product.price > parseFloat(filters.priceRange.max)) {
      return false;
    }

    // Retailer filter
    if (filters.retailer && product.site !== filters.retailer) {
      return false;
    }

    // Category filter
    if (filters.category && product.category !== filters.category) {
      return false;
    }

    // Availability filter
    if (filters.availability) {
      const availability = product.availability || 'in-stock';
      if (availability !== filters.availability) {
        return false;
      }
    }

    // Discount percentage filter
    if (filters.discountPercentage) {
      const discountPercent = calculateDiscountPercentage(product);
      if (discountPercent < parseFloat(filters.discountPercentage)) {
        return false;
      }
    }

    return true;
  });
};

export const sortProducts = (products, sortBy) => {
  const sortedProducts = [...products];

  switch (sortBy) {
    case 'price-low-to-high':
      return sortedProducts.sort((a, b) => a.price - b.price);

    case 'price-high-to-low':
      return sortedProducts.sort((a, b) => b.price - a.price);

    case 'newest':
      return sortedProducts.sort((a, b) =>
        new Date(b.createdAt || b.dateAdded || 0) - new Date(a.createdAt || a.dateAdded || 0)
      );

    case 'oldest':
      return sortedProducts.sort((a, b) =>
        new Date(a.createdAt || a.dateAdded || 0) - new Date(b.createdAt || b.dateAdded || 0)
      );

    case 'discount-amount':
      return sortedProducts.sort((a, b) => {
        const discountA = calculateDiscountPercentage(a);
        const discountB = calculateDiscountPercentage(b);
        return discountB - discountA;
      });

    case 'retailer':
      return sortedProducts.sort((a, b) =>
        (a.site || '').localeCompare(b.site || '')
      );

    default:
      return sortedProducts;
  }
};

export const fuzzyMatch = (query, text) => {
  if (!query || !text) return false;

  const queryLower = query.toLowerCase();
  const textLower = text.toLowerCase();
  let queryIndex = 0;
  let textIndex = 0;

  while (queryIndex < queryLower.length && textIndex < textLower.length) {
    if (queryLower[queryIndex] === textLower[textIndex]) {
      queryIndex++;
    }
    textIndex++;
  }

  return queryIndex === queryLower.length;
};

export const calculateDiscountPercentage = (product) => {
  if (!product.originalPrice || product.originalPrice <= product.price) {
    return 0;
  }

  return Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100);
};

export const getSortDirection = (sortBy) => {
  // For most sorts, we want ascending by default
  // But for price and discount, we might want to show the direction
  switch (sortBy) {
    case 'price-low-to-high':
    case 'oldest':
    case 'retailer':
      return 'asc';
    case 'price-high-to-low':
    case 'newest':
    case 'discount-amount':
      return 'desc';
    default:
      return 'asc';
  }
};