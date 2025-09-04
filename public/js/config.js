// API Configuration
const API_CONFIG = {
    BASE_URL: 'http://localhost:3000/api',
    ENDPOINTS: {
        // Auth endpoints
        AUTH: {
            LOGIN: '/auth/login',
            REGISTER: '/auth/register',
            LOGOUT: '/auth/logout',
            REFRESH: '/auth/refresh',
            PROFILE: '/auth/profile',
            UPDATE_PROFILE: '/auth/profile',
            CHANGE_PASSWORD: '/auth/change-password',
            FORGOT_PASSWORD: '/auth/forgot-password',
            RESET_PASSWORD: '/auth/reset-password',
            VERIFY_EMAIL: '/auth/verify-email'
        },
        
        // User endpoints
        USERS: {
            BASE: '/users',
            PROFILE: '/users/profile',
            ADDRESSES: '/users/addresses'
        },
        
        // Product endpoints
        PRODUCTS: {
            BASE: '/products',
            SEARCH: '/products/search',
            FEATURED: '/products/featured',
            BY_CATEGORY: '/products/category',
            REVIEWS: '/products/{id}/reviews'
        },
        
        // Category endpoints
        CATEGORIES: {
            BASE: '/categories',
            TREE: '/categories/tree',
            PRODUCTS: '/categories/{id}/products'
        },
        
        // Cart endpoints
        CART: {
            BASE: '/cart',
            ITEMS: '/cart/items',
            VALIDATE: '/cart/validate',
            APPLY_COUPON: '/cart/apply-coupon',
            REMOVE_COUPON: '/cart/remove-coupon',
            SUMMARY: '/cart/summary'
        },
        
        // Order endpoints
        ORDERS: {
            BASE: '/orders',
            USER: '/orders/user',
            CANCEL: '/orders/{id}/cancel'
        },
        
        // Payment endpoints
        PAYMENTS: {
            CREATE_INTENT: '/payments/create-payment-intent',
            CONFIRM: '/payments/confirm-payment',
            REFUND: '/payments/refund',
            METHODS: '/payments/methods',
            HISTORY: '/payments/history'
        },
        
        // Review endpoints
        REVIEWS: {
            BASE: '/reviews',
            PRODUCT: '/reviews/product/{productId}',
            USER: '/reviews/user',
            HELPFUL: '/reviews/{id}/helpful'
        },
        
        // Wishlist endpoints
        WISHLIST: {
            BASE: '/wishlist',
            COUNT: '/wishlist/count',
            CHECK: '/wishlist/check/{productId}',
            MOVE_TO_CART: '/wishlist/move-to-cart',
            RECOMMENDATIONS: '/wishlist/recommendations'
        },
        
        // Admin endpoints
        ADMIN: {
            DASHBOARD: '/admin/dashboard',
            USERS: '/admin/users',
            PRODUCTS: '/admin/products',
            ORDERS: '/admin/orders',
            ANALYTICS: '/admin/analytics',
            EXPORT: '/admin/export/{type}'
        },
        
        // Upload endpoints
        UPLOAD: {
            SINGLE: '/upload/single',
            MULTIPLE: '/upload/multiple',
            FILES: '/upload/files',
            STATS: '/upload/stats'
        }
    }
};

// Application Configuration
const APP_CONFIG = {
    APP_NAME: 'PowerStack',
    VERSION: '1.0.0',
    PAGINATION: {
        DEFAULT_LIMIT: 12,
        MAX_LIMIT: 100
    },
    UPLOAD: {
        MAX_FILE_SIZE: 10 * 1024 * 1024, // 10MB
        ALLOWED_TYPES: ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp']
    },
    CURRENCY: {
        SYMBOL: '$',
        CODE: 'USD'
    },
    DATE_FORMAT: 'YYYY-MM-DD',
    DATETIME_FORMAT: 'YYYY-MM-DD HH:mm:ss'
};

// Local Storage Keys
const STORAGE_KEYS = {
    TOKEN: 'powerstack_token',
    REFRESH_TOKEN: 'powerstack_refresh_token',
    USER: 'powerstack_user',
    CART: 'powerstack_cart',
    WISHLIST: 'powerstack_wishlist',
    THEME: 'powerstack_theme',
    LANGUAGE: 'powerstack_language'
};

// Event Names
const EVENTS = {
    USER_LOGGED_IN: 'user:logged-in',
    USER_LOGGED_OUT: 'user:logged-out',
    USER_UPDATED: 'user:updated',
    CART_UPDATED: 'cart:updated',
    CART_ITEM_ADDED: 'cart:item-added',
    CART_ITEM_REMOVED: 'cart:item-removed',
    WISHLIST_UPDATED: 'wishlist:updated',
    WISHLIST_ITEM_ADDED: 'wishlist:item-added',
    WISHLIST_ITEM_REMOVED: 'wishlist:item-removed',
    ORDER_CREATED: 'order:created',
    PRODUCT_ADDED: 'product:added',
    PRODUCT_UPDATED: 'product:updated',
    CATEGORY_ADDED: 'category:added'
};

// UI Configuration
const UI_CONFIG = {
    TOAST_DURATION: 5000,
    LOADING_DELAY: 300,
    ANIMATION_DURATION: 300,
    DEBOUNCE_DELAY: 500,
    BREAKPOINTS: {
        MOBILE: 480,
        TABLET: 768,
        DESKTOP: 1024,
        LARGE: 1200
    }
};

// Validation Rules
const VALIDATION_RULES = {
    EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    PHONE: /^\+?[\d\s\-\(\)]+$/,
    PASSWORD: {
        MIN_LENGTH: 8,
        PATTERN: /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/
    },
    NAME: {
        MIN_LENGTH: 2,
        MAX_LENGTH: 50,
        PATTERN: /^[a-zA-Z\s]+$/
    },
    PRICE: {
        MIN: 0.01,
        MAX: 999999.99
    },
    STOCK: {
        MIN: 0,
        MAX: 999999
    }
};

// Error Messages
const ERROR_MESSAGES = {
    NETWORK_ERROR: 'Network error. Please check your connection.',
    UNAUTHORIZED: 'You are not authorized to perform this action.',
    FORBIDDEN: 'Access denied.',
    NOT_FOUND: 'The requested resource was not found.',
    SERVER_ERROR: 'Server error. Please try again later.',
    VALIDATION_ERROR: 'Please check your input and try again.',
    UPLOAD_ERROR: 'File upload failed. Please try again.',
    PAYMENT_ERROR: 'Payment processing failed. Please try again.',
    GENERIC_ERROR: 'Something went wrong. Please try again.'
};

// Success Messages
const SUCCESS_MESSAGES = {
    LOGIN: 'Successfully logged in!',
    LOGOUT: 'Successfully logged out!',
    REGISTER: 'Account created successfully!',
    PROFILE_UPDATED: 'Profile updated successfully!',
    PASSWORD_CHANGED: 'Password changed successfully!',
    PRODUCT_ADDED: 'Product added successfully!',
    PRODUCT_UPDATED: 'Product updated successfully!',
    PRODUCT_DELETED: 'Product deleted successfully!',
    CATEGORY_ADDED: 'Category added successfully!',
    CATEGORY_UPDATED: 'Category updated successfully!',
    CART_ITEM_ADDED: 'Item added to cart!',
    CART_ITEM_REMOVED: 'Item removed from cart!',
    CART_UPDATED: 'Cart updated successfully!',
    WISHLIST_ITEM_ADDED: 'Item added to wishlist!',
    WISHLIST_ITEM_REMOVED: 'Item removed from wishlist!',
    ORDER_CREATED: 'Order placed successfully!',
    ORDER_CANCELLED: 'Order cancelled successfully!',
    REVIEW_ADDED: 'Review added successfully!',
    REVIEW_UPDATED: 'Review updated successfully!',
    FILE_UPLOADED: 'File uploaded successfully!',
    FILE_DELETED: 'File deleted successfully!'
};

// Export configuration objects
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        API_CONFIG,
        APP_CONFIG,
        STORAGE_KEYS,
        EVENTS,
        UI_CONFIG,
        VALIDATION_RULES,
        ERROR_MESSAGES,
        SUCCESS_MESSAGES
    };
}
