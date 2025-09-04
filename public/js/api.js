// API Helper Functions
class ApiClient {
    constructor() {
        this.baseURL = API_CONFIG.BASE_URL;
        this.token = localStorage.getItem(STORAGE_KEYS.TOKEN);
        this.refreshToken = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
    }

    // Set authentication token
    setToken(token) {
        this.token = token;
        localStorage.setItem(STORAGE_KEYS.TOKEN, token);
    }

    // Set refresh token
    setRefreshToken(refreshToken) {
        this.refreshToken = refreshToken;
        localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
    }

    // Clear tokens
    clearTokens() {
        this.token = null;
        this.refreshToken = null;
        localStorage.removeItem(STORAGE_KEYS.TOKEN);
        localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    }

    // Get headers for API requests
    getHeaders(contentType = 'application/json') {
        const headers = {
            'Content-Type': contentType
        };

        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }

        return headers;
    }

    // Handle API response
    async handleResponse(response) {
        const contentType = response.headers.get('content-type');
        
        if (contentType && contentType.includes('application/json')) {
            const data = await response.json();
            
            if (!response.ok) {
                // Handle specific error cases
                if (response.status === 401) {
                    // Try to refresh token
                    const refreshed = await this.refreshAccessToken();
                    if (!refreshed) {
                        this.handleUnauthorized();
                        throw new Error(ERROR_MESSAGES.UNAUTHORIZED);
                    }
                    // Retry the original request would go here
                    throw new Error(data.message || ERROR_MESSAGES.UNAUTHORIZED);
                } else if (response.status === 403) {
                    throw new Error(data.message || ERROR_MESSAGES.FORBIDDEN);
                } else if (response.status === 404) {
                    throw new Error(data.message || ERROR_MESSAGES.NOT_FOUND);
                } else if (response.status >= 500) {
                    throw new Error(data.message || ERROR_MESSAGES.SERVER_ERROR);
                } else {
                    throw new Error(data.message || ERROR_MESSAGES.GENERIC_ERROR);
                }
            }
            
            return data;
        } else {
            // Handle non-JSON responses (like file downloads)
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response;
        }
    }

    // Refresh access token
    async refreshAccessToken() {
        if (!this.refreshToken) {
            return false;
        }

        try {
            const response = await fetch(`${this.baseURL}${API_CONFIG.ENDPOINTS.AUTH.REFRESH}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    refresh_token: this.refreshToken
                })
            });

            if (response.ok) {
                const data = await response.json();
                this.setToken(data.data.access_token);
                if (data.data.refresh_token) {
                    this.setRefreshToken(data.data.refresh_token);
                }
                return true;
            }
        } catch (error) {
            console.error('Token refresh failed:', error);
        }

        return false;
    }

    // Handle unauthorized access
    handleUnauthorized() {
        this.clearTokens();
        localStorage.removeItem(STORAGE_KEYS.USER);
        
        // Dispatch logout event
        document.dispatchEvent(new CustomEvent(EVENTS.USER_LOGGED_OUT));
        
        // Redirect to login if not already there
        if (!window.location.pathname.includes('login')) {
            showToast('Session expired. Please login again.', 'warning');
        }
    }

    // Generic GET request
    async get(endpoint, params = {}) {
        const url = new URL(`${this.baseURL}${endpoint}`);
        Object.keys(params).forEach(key => {
            if (params[key] !== null && params[key] !== undefined && params[key] !== '') {
                url.searchParams.append(key, params[key]);
            }
        });

        const response = await fetch(url, {
            method: 'GET',
            headers: this.getHeaders()
        });

        return this.handleResponse(response);
    }

    // Generic POST request
    async post(endpoint, data = {}) {
        const response = await fetch(`${this.baseURL}${endpoint}`, {
            method: 'POST',
            headers: this.getHeaders(),
            body: JSON.stringify(data)
        });

        return this.handleResponse(response);
    }

    // Generic PUT request
    async put(endpoint, data = {}) {
        const response = await fetch(`${this.baseURL}${endpoint}`, {
            method: 'PUT',
            headers: this.getHeaders(),
            body: JSON.stringify(data)
        });

        return this.handleResponse(response);
    }

    // Generic DELETE request
    async delete(endpoint) {
        const response = await fetch(`${this.baseURL}${endpoint}`, {
            method: 'DELETE',
            headers: this.getHeaders()
        });

        return this.handleResponse(response);
    }

    // Upload file(s)
    async upload(endpoint, formData) {
        const headers = {};
        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }

        const response = await fetch(`${this.baseURL}${endpoint}`, {
            method: 'POST',
            headers: headers,
            body: formData
        });

        return this.handleResponse(response);
    }

    // Download file
    async download(endpoint, filename) {
        const response = await fetch(`${this.baseURL}${endpoint}`, {
            method: 'GET',
            headers: this.getHeaders()
        });

        if (!response.ok) {
            throw new Error(`Download failed: ${response.statusText}`);
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename || 'download';
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    }
}

// Create global API client instance
const api = new ApiClient();

// Utility functions for common API operations
const ApiUtils = {
    // Replace path parameters in endpoint URLs
    replacePath(endpoint, params) {
        let url = endpoint;
        Object.keys(params).forEach(key => {
            url = url.replace(`{${key}}`, params[key]);
        });
        return url;
    },

    // Build query string from object
    buildQueryString(params) {
        const searchParams = new URLSearchParams();
        Object.keys(params).forEach(key => {
            if (params[key] !== null && params[key] !== undefined && params[key] !== '') {
                searchParams.append(key, params[key]);
            }
        });
        return searchParams.toString();
    },

    // Format error message for display
    formatError(error) {
        if (typeof error === 'string') {
            return error;
        }
        
        if (error.message) {
            return error.message;
        }
        
        if (error.errors && Array.isArray(error.errors)) {
            return error.errors.map(err => err.msg || err.message).join(', ');
        }
        
        return ERROR_MESSAGES.GENERIC_ERROR;
    },

    // Validate response data
    validateResponse(response, requiredFields = []) {
        if (!response || !response.success) {
            throw new Error(response?.message || ERROR_MESSAGES.GENERIC_ERROR);
        }

        if (requiredFields.length > 0 && response.data) {
            const missingFields = requiredFields.filter(field => 
                !response.data.hasOwnProperty(field)
            );
            
            if (missingFields.length > 0) {
                throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
            }
        }

        return response;
    },

    // Retry API call with exponential backoff
    async retry(apiCall, maxRetries = 3, baseDelay = 1000) {
        let lastError;
        
        for (let attempt = 0; attempt < maxRetries; attempt++) {
            try {
                return await apiCall();
            } catch (error) {
                lastError = error;
                
                // Don't retry on client errors (4xx)
                if (error.message.includes('401') || 
                    error.message.includes('403') || 
                    error.message.includes('404')) {
                    throw error;
                }
                
                if (attempt < maxRetries - 1) {
                    const delay = baseDelay * Math.pow(2, attempt);
                    await new Promise(resolve => setTimeout(resolve, delay));
                }
            }
        }
        
        throw lastError;
    },

    // Debounce function for search/filter operations
    debounce(func, delay = UI_CONFIG.DEBOUNCE_DELAY) {
        let timeoutId;
        return function (...args) {
            clearTimeout(timeoutId);
            timeoutId = setTimeout(() => func.apply(this, args), delay);
        };
    }
};

// Specific API service functions
const AuthAPI = {
    async login(email, password) {
        const response = await api.post(API_CONFIG.ENDPOINTS.AUTH.LOGIN, {
            email,
            password
        });
        
        if (response.success && response.data.access_token) {
            api.setToken(response.data.access_token);
            if (response.data.refresh_token) {
                api.setRefreshToken(response.data.refresh_token);
            }
            localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(response.data.user));
        }
        
        return response;
    },

    async register(userData) {
        return await api.post(API_CONFIG.ENDPOINTS.AUTH.REGISTER, userData);
    },

    async logout() {
        try {
            await api.post(API_CONFIG.ENDPOINTS.AUTH.LOGOUT);
        } catch (error) {
            console.error('Logout API call failed:', error);
        } finally {
            api.clearTokens();
            localStorage.removeItem(STORAGE_KEYS.USER);
        }
    },

    async getProfile() {
        return await api.get(API_CONFIG.ENDPOINTS.AUTH.PROFILE);
    },

    async updateProfile(profileData) {
        return await api.put(API_CONFIG.ENDPOINTS.AUTH.UPDATE_PROFILE, profileData);
    },

    async changePassword(currentPassword, newPassword) {
        return await api.put(API_CONFIG.ENDPOINTS.AUTH.CHANGE_PASSWORD, {
            current_password: currentPassword,
            new_password: newPassword
        });
    },

    async forgotPassword(email) {
        return await api.post(API_CONFIG.ENDPOINTS.AUTH.FORGOT_PASSWORD, { email });
    },

    async resetPassword(token, password) {
        return await api.post(API_CONFIG.ENDPOINTS.AUTH.RESET_PASSWORD, {
            token,
            password
        });
    }
};

const ProductAPI = {
    async getProducts(params = {}) {
        return await api.get(API_CONFIG.ENDPOINTS.PRODUCTS.BASE, params);
    },

    async getProduct(id) {
        return await api.get(`${API_CONFIG.ENDPOINTS.PRODUCTS.BASE}/${id}`);
    },

    async searchProducts(query, params = {}) {
        return await api.get(API_CONFIG.ENDPOINTS.PRODUCTS.SEARCH, {
            q: query,
            ...params
        });
    },

    async getFeaturedProducts() {
        return await api.get(API_CONFIG.ENDPOINTS.PRODUCTS.FEATURED);
    },

    async getProductsByCategory(categoryId, params = {}) {
        const endpoint = ApiUtils.replacePath(API_CONFIG.ENDPOINTS.PRODUCTS.BY_CATEGORY, {
            categoryId
        });
        return await api.get(`${endpoint}/${categoryId}/products`, params);
    },

    async createProduct(productData) {
        return await api.post(API_CONFIG.ENDPOINTS.PRODUCTS.BASE, productData);
    },

    async updateProduct(id, productData) {
        return await api.put(`${API_CONFIG.ENDPOINTS.PRODUCTS.BASE}/${id}`, productData);
    },

    async deleteProduct(id) {
        return await api.delete(`${API_CONFIG.ENDPOINTS.PRODUCTS.BASE}/${id}`);
    },

    async uploadProductImages(productId, formData) {
        return await api.upload(`${API_CONFIG.ENDPOINTS.PRODUCTS.BASE}/${productId}/images`, formData);
    }
};

const CategoryAPI = {
    async getCategories() {
        return await api.get(API_CONFIG.ENDPOINTS.CATEGORIES.BASE);
    },

    async getCategoryTree() {
        return await api.get(API_CONFIG.ENDPOINTS.CATEGORIES.TREE);
    },

    async getCategory(id) {
        return await api.get(`${API_CONFIG.ENDPOINTS.CATEGORIES.BASE}/${id}`);
    },

    async createCategory(categoryData) {
        return await api.post(API_CONFIG.ENDPOINTS.CATEGORIES.BASE, categoryData);
    },

    async updateCategory(id, categoryData) {
        return await api.put(`${API_CONFIG.ENDPOINTS.CATEGORIES.BASE}/${id}`, categoryData);
    },

    async deleteCategory(id) {
        return await api.delete(`${API_CONFIG.ENDPOINTS.CATEGORIES.BASE}/${id}`);
    }
};

const CartAPI = {
    async getCart() {
        return await api.get(API_CONFIG.ENDPOINTS.CART.BASE);
    },

    async addToCart(productId, quantity = 1) {
        return await api.post(API_CONFIG.ENDPOINTS.CART.BASE, {
            product_id: productId,
            quantity
        });
    },

    async updateCartItem(productId, quantity) {
        return await api.put(`${API_CONFIG.ENDPOINTS.CART.BASE}/${productId}`, {
            quantity
        });
    },

    async removeFromCart(productId) {
        return await api.delete(`${API_CONFIG.ENDPOINTS.CART.BASE}/${productId}`);
    },

    async clearCart() {
        return await api.delete(API_CONFIG.ENDPOINTS.CART.BASE);
    },

    async validateCart() {
        return await api.get(API_CONFIG.ENDPOINTS.CART.VALIDATE);
    },

    async applyCoupon(couponCode) {
        return await api.post(API_CONFIG.ENDPOINTS.CART.APPLY_COUPON, {
            coupon_code: couponCode
        });
    },

    async removeCoupon() {
        return await api.delete(API_CONFIG.ENDPOINTS.CART.REMOVE_COUPON);
    },

    async getCartSummary() {
        return await api.get(API_CONFIG.ENDPOINTS.CART.SUMMARY);
    }
};

const WishlistAPI = {
    async getWishlist() {
        return await api.get(API_CONFIG.ENDPOINTS.WISHLIST.BASE);
    },

    async addToWishlist(productId) {
        return await api.post(API_CONFIG.ENDPOINTS.WISHLIST.BASE, {
            product_id: productId
        });
    },

    async removeFromWishlist(productId) {
        return await api.delete(`${API_CONFIG.ENDPOINTS.WISHLIST.BASE}/${productId}`);
    },

    async clearWishlist() {
        return await api.delete(API_CONFIG.ENDPOINTS.WISHLIST.BASE);
    },

    async getWishlistCount() {
        return await api.get(API_CONFIG.ENDPOINTS.WISHLIST.COUNT);
    },

    async checkWishlistItem(productId) {
        const endpoint = ApiUtils.replacePath(API_CONFIG.ENDPOINTS.WISHLIST.CHECK, {
            productId
        });
        return await api.get(endpoint);
    },

    async moveToCart(productIds) {
        return await api.post(API_CONFIG.ENDPOINTS.WISHLIST.MOVE_TO_CART, {
            product_ids: productIds
        });
    },

    async getRecommendations() {
        return await api.get(API_CONFIG.ENDPOINTS.WISHLIST.RECOMMENDATIONS);
    }
};

const OrderAPI = {
    async createOrder(orderData) {
        return await api.post(API_CONFIG.ENDPOINTS.ORDERS.BASE, orderData);
    },

    async getOrders(params = {}) {
        return await api.get(API_CONFIG.ENDPOINTS.ORDERS.USER, params);
    },

    async getOrder(id) {
        return await api.get(`${API_CONFIG.ENDPOINTS.ORDERS.BASE}/${id}`);
    },

    async cancelOrder(id) {
        const endpoint = ApiUtils.replacePath(API_CONFIG.ENDPOINTS.ORDERS.CANCEL, { id });
        return await api.put(endpoint);
    }
};

const ReviewAPI = {
    async createReview(reviewData) {
        return await api.post(API_CONFIG.ENDPOINTS.REVIEWS.BASE, reviewData);
    },

    async getProductReviews(productId, params = {}) {
        const endpoint = ApiUtils.replacePath(API_CONFIG.ENDPOINTS.REVIEWS.PRODUCT, {
            productId
        });
        return await api.get(endpoint, params);
    },

    async getUserReviews(params = {}) {
        return await api.get(API_CONFIG.ENDPOINTS.REVIEWS.USER, params);
    },

    async updateReview(id, reviewData) {
        return await api.put(`${API_CONFIG.ENDPOINTS.REVIEWS.BASE}/${id}`, reviewData);
    },

    async deleteReview(id) {
        return await api.delete(`${API_CONFIG.ENDPOINTS.REVIEWS.BASE}/${id}`);
    },

    async markReviewHelpful(id) {
        const endpoint = ApiUtils.replacePath(API_CONFIG.ENDPOINTS.REVIEWS.HELPFUL, { id });
        return await api.post(endpoint);
    }
};

const AdminAPI = {
    async getDashboardStats() {
        return await api.get(API_CONFIG.ENDPOINTS.ADMIN.DASHBOARD);
    },

    async getUsers(params = {}) {
        return await api.get(API_CONFIG.ENDPOINTS.ADMIN.USERS, params);
    },

    async updateUserStatus(userId, isActive) {
        return await api.put(`${API_CONFIG.ENDPOINTS.ADMIN.USERS}/${userId}/status`, {
            is_active: isActive
        });
    },

    async getAdminProducts(params = {}) {
        return await api.get(API_CONFIG.ENDPOINTS.ADMIN.PRODUCTS, params);
    },

    async updateProductStatus(productId, isActive) {
        return await api.put(`${API_CONFIG.ENDPOINTS.ADMIN.PRODUCTS}/${productId}/status`, {
            is_active: isActive
        });
    },

    async getAdminOrders(params = {}) {
        return await api.get(API_CONFIG.ENDPOINTS.ADMIN.ORDERS, params);
    },

    async updateOrderStatus(orderId, status) {
        return await api.put(`${API_CONFIG.ENDPOINTS.ADMIN.ORDERS}/${orderId}/status`, {
            status
        });
    },

    async getAnalytics(period = '30d') {
        return await api.get(API_CONFIG.ENDPOINTS.ADMIN.ANALYTICS, { period });
    },

    async exportData(type, format = 'csv') {
        const endpoint = ApiUtils.replacePath(API_CONFIG.ENDPOINTS.ADMIN.EXPORT, { type });
        return await api.download(endpoint, `${type}_export.${format}`);
    }
};

const UploadAPI = {
    async uploadSingle(file, folder = 'general') {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('folder', folder);
        
        return await api.upload(API_CONFIG.ENDPOINTS.UPLOAD.SINGLE, formData);
    },

    async uploadMultiple(files, folder = 'general') {
        const formData = new FormData();
        files.forEach(file => {
            formData.append('files', file);
        });
        formData.append('folder', folder);
        
        return await api.upload(API_CONFIG.ENDPOINTS.UPLOAD.MULTIPLE, formData);
    },

    async getFiles(params = {}) {
        return await api.get(API_CONFIG.ENDPOINTS.UPLOAD.FILES, params);
    },

    async getFile(id) {
        return await api.get(`${API_CONFIG.ENDPOINTS.UPLOAD.FILES}/${id}`);
    },

    async updateFile(id, metadata) {
        return await api.put(`${API_CONFIG.ENDPOINTS.UPLOAD.FILES}/${id}`, metadata);
    },

    async deleteFile(id) {
        return await api.delete(`${API_CONFIG.ENDPOINTS.UPLOAD.FILES}/${id}`);
    },

    async getStats() {
        return await api.get(API_CONFIG.ENDPOINTS.UPLOAD.STATS);
    }
};
