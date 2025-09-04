// Wishlist Management
class WishlistManager {
    constructor() {
        this.wishlistItems = [];
        this.wishlistCount = 0;
        this.init();
    }

    // Initialize wishlist manager
    init() {
        this.loadWishlist();
        this.setupEventListeners();
    }

    // Setup event listeners
    setupEventListeners() {
        // Listen for auth events
        document.addEventListener(EVENTS.USER_LOGGED_IN, () => {
            this.loadWishlist();
        });

        document.addEventListener(EVENTS.USER_LOGGED_OUT, () => {
            this.clearWishlist();
        });
    }

    // Load wishlist from API
    async loadWishlist() {
        if (!authManager.isAuthenticated()) {
            this.clearWishlist();
            return;
        }

        try {
            const response = await WishlistAPI.getWishlist();
            if (response.success) {
                this.wishlistItems = response.data.items || [];
                this.updateWishlistUI();
            }
        } catch (error) {
            console.error('Failed to load wishlist:', error);
        }
    }

    // Load wishlist count only
    async loadWishlistCount() {
        if (!authManager.isAuthenticated()) {
            this.wishlistCount = 0;
            this.updateWishlistCount();
            return;
        }

        try {
            const response = await WishlistAPI.getWishlistCount();
            if (response.success) {
                this.wishlistCount = response.data.total_items || 0;
                this.updateWishlistCount();
            }
        } catch (error) {
            console.error('Failed to load wishlist count:', error);
        }
    }

    // Add item to wishlist
    async addToWishlist(productId) {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        try {
            const response = await WishlistAPI.addToWishlist(productId);
            if (response.success) {
                await this.loadWishlist();
                showToast(SUCCESS_MESSAGES.WISHLIST_ITEM_ADDED, 'success');
                
                document.dispatchEvent(new CustomEvent(EVENTS.WISHLIST_ITEM_ADDED, {
                    detail: { productId }
                }));
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Remove item from wishlist
    async removeFromWishlist(productId) {
        if (!authManager.isAuthenticated()) {
            return;
        }

        try {
            const response = await WishlistAPI.removeFromWishlist(productId);
            if (response.success) {
                await this.loadWishlist();
                showToast(SUCCESS_MESSAGES.WISHLIST_ITEM_REMOVED, 'info');
                
                document.dispatchEvent(new CustomEvent(EVENTS.WISHLIST_ITEM_REMOVED, {
                    detail: { productId }
                }));
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Clear wishlist
    clearWishlist() {
        this.wishlistItems = [];
        this.wishlistCount = 0;
        this.updateWishlistUI();
    }

    // Move items to cart
    async moveToCart(productIds) {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        try {
            showLoading();
            const response = await WishlistAPI.moveToCart(productIds);
            
            if (response.success) {
                const { moved_items, failed_items } = response.data;
                
                if (moved_items.length > 0) {
                    showToast(`${moved_items.length} item(s) moved to cart`, 'success');
                    await this.loadWishlist();
                    await cartManager.loadCartCount();
                }
                
                if (failed_items.length > 0) {
                    showToast(`${failed_items.length} item(s) could not be moved`, 'warning');
                }
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Get wishlist recommendations
    async getRecommendations() {
        if (!authManager.isAuthenticated()) {
            return [];
        }

        try {
            const response = await WishlistAPI.getRecommendations();
            if (response.success) {
                return response.data.recommendations || [];
            }
        } catch (error) {
            console.error('Failed to load recommendations:', error);
        }
        
        return [];
    }

    // Update wishlist UI
    updateWishlistUI() {
        this.wishlistCount = this.wishlistItems.length;
        this.updateWishlistCount();
        this.renderWishlistItems();
    }

    // Update wishlist count badge
    updateWishlistCount() {
        const wishlistCountElement = document.getElementById('wishlistCount');
        if (wishlistCountElement) {
            wishlistCountElement.textContent = this.wishlistCount;
            wishlistCountElement.style.display = this.wishlistCount > 0 ? 'flex' : 'none';
        }
    }

    // Render wishlist items
    renderWishlistItems() {
        const container = document.getElementById('wishlistContent');
        if (!container) return;

        if (this.wishlistItems.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-heart"></i>
                    <h3>Your wishlist is empty</h3>
                    <p>Save items you love for later</p>
                    <button class="btn btn-primary" onclick="showSection('products')">Browse Products</button>
                </div>
            `;
            return;
        }

        const itemsHTML = this.wishlistItems.map(item => this.createWishlistItemHTML(item)).join('');
        
        container.innerHTML = `
            <div class="wishlist-actions" style="margin-bottom: 1rem; text-align: center;">
                <button class="btn btn-primary btn-sm" onclick="wishlistManager.moveAllToCart()">
                    Move All to Cart
                </button>
                <button class="btn btn-secondary btn-sm" onclick="wishlistManager.clearAllWishlist()">
                    Clear Wishlist
                </button>
            </div>
            ${itemsHTML}
        `;
    }

    // Create wishlist item HTML
    createWishlistItemHTML(item) {
        const discountPercentage = item.compare_price && item.compare_price > item.price
            ? Math.round(((item.compare_price - item.price) / item.compare_price) * 100)
            : 0;

        return `
            <div class="wishlist-item" data-product-id="${item.product_id}">
                <img src="${item.product_image || 'https://via.placeholder.com/80'}" 
                     alt="${item.name}" 
                     class="wishlist-item-image"
                     onerror="this.src='https://via.placeholder.com/80'">
                <div class="wishlist-item-info">
                    <div class="wishlist-item-name">${item.name}</div>
                    <div class="wishlist-item-category">${item.category_name || 'Uncategorized'}</div>
                    <div class="wishlist-item-price">
                        <span class="current-price">${APP_CONFIG.CURRENCY.SYMBOL}${item.price}</span>
                        ${item.compare_price && item.compare_price > item.price ? 
                            `<span class="original-price">${APP_CONFIG.CURRENCY.SYMBOL}${item.compare_price}</span>` : ''}
                        ${discountPercentage > 0 ? `<span class="discount">${discountPercentage}% OFF</span>` : ''}
                    </div>
                    <div class="wishlist-item-stock">
                        <span style="color: ${item.is_in_stock ? 'var(--success-color)' : 'var(--danger-color)'};">
                            ${item.is_in_stock ? 'In Stock' : 'Out of Stock'}
                        </span>
                    </div>
                    <div class="wishlist-item-actions">
                        <button class="move-to-cart-btn" 
                                onclick="wishlistManager.moveToCart([${item.product_id}])"
                                ${!item.is_in_stock ? 'disabled' : ''}>
                            <i class="fas fa-shopping-cart"></i> Add to Cart
                        </button>
                        <button class="btn btn-sm btn-outline" 
                                onclick="productManager.quickView(${item.product_id})">
                            <i class="fas fa-eye"></i> View
                        </button>
                        <button class="btn btn-sm btn-danger" 
                                onclick="wishlistManager.removeFromWishlist(${item.product_id})">
                            <i class="fas fa-trash"></i> Remove
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    // Toggle wishlist sidebar
    toggleWishlist() {
        const sidebar = document.getElementById('wishlistSidebar');
        if (sidebar) {
            sidebar.classList.toggle('show');
            
            // Load fresh wishlist data when opening
            if (sidebar.classList.contains('show')) {
                this.loadWishlist();
            }
        }
    }

    // Move all items to cart
    async moveAllToCart() {
        const availableItems = this.wishlistItems
            .filter(item => item.is_in_stock)
            .map(item => item.product_id);

        if (availableItems.length === 0) {
            showToast('No available items to move to cart', 'warning');
            return;
        }

        await this.moveToCart(availableItems);
    }

    // Clear all wishlist items
    async clearAllWishlist() {
        if (!authManager.isAuthenticated()) {
            return;
        }

        if (!confirm('Are you sure you want to clear your entire wishlist?')) {
            return;
        }

        try {
            const response = await WishlistAPI.clearWishlist();
            if (response.success) {
                this.clearWishlist();
                showToast('Wishlist cleared', 'info');
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Check if product is in wishlist
    async isInWishlist(productId) {
        if (!authManager.isAuthenticated()) {
            return false;
        }

        try {
            const response = await WishlistAPI.checkWishlistItem(productId);
            return response.success && response.data.is_in_wishlist;
        } catch (error) {
            console.error('Failed to check wishlist item:', error);
            return false;
        }
    }

    // Show wishlist page
    showWishlist() {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        // Create wishlist page content
        const wishlistSection = document.createElement('section');
        wishlistSection.id = 'wishlistPage';
        wishlistSection.className = 'section';
        
        wishlistSection.innerHTML = `
            <div class="section-header">
                <h2>My Wishlist</h2>
                <div class="section-controls">
                    <button class="btn btn-primary" onclick="wishlistManager.showRecommendations()">
                        <i class="fas fa-magic"></i> Recommendations
                    </button>
                </div>
            </div>
            <div class="wishlist-grid" id="wishlistGrid">
                <!-- Wishlist items will be loaded here -->
            </div>
        `;

        // Remove existing wishlist page if it exists
        const existingPage = document.getElementById('wishlistPage');
        if (existingPage) {
            existingPage.remove();
        }

        // Add to main content
        document.querySelector('.main-content').appendChild(wishlistSection);
        
        // Show the section
        showSection('wishlistPage');
        
        // Load and render wishlist
        this.loadWishlistPage();
    }

    // Load wishlist page content
    async loadWishlistPage() {
        try {
            showLoading();
            await this.loadWishlist();
            this.renderWishlistPage();
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Render wishlist page
    renderWishlistPage() {
        const container = document.getElementById('wishlistGrid');
        if (!container) return;

        if (this.wishlistItems.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-heart"></i>
                    <h3>Your wishlist is empty</h3>
                    <p>Save items you love for later</p>
                    <button class="btn btn-primary" onclick="showSection('products')">Browse Products</button>
                </div>
            `;
            return;
        }

        container.innerHTML = `
            <div class="wishlist-actions" style="grid-column: 1 / -1; margin-bottom: 2rem; text-align: center;">
                <button class="btn btn-primary" onclick="wishlistManager.moveAllToCart()">
                    <i class="fas fa-shopping-cart"></i> Move All to Cart
                </button>
                <button class="btn btn-secondary" onclick="wishlistManager.clearAllWishlist()">
                    <i class="fas fa-trash"></i> Clear Wishlist
                </button>
            </div>
            ${this.wishlistItems.map(item => this.createWishlistCardHTML(item)).join('')}
        `;
    }

    // Create wishlist card HTML for page view
    createWishlistCardHTML(item) {
        const discountPercentage = item.compare_price && item.compare_price > item.price
            ? Math.round(((item.compare_price - item.price) / item.compare_price) * 100)
            : 0;

        return `
            <div class="product-card" data-product-id="${item.product_id}">
                <div class="product-image">
                    <img src="${item.product_image || 'https://via.placeholder.com/280x200'}" 
                         alt="${item.name}" 
                         onerror="this.src='https://via.placeholder.com/280x200'">
                    ${discountPercentage > 0 ? `<div class="product-badge sale">${discountPercentage}% OFF</div>` : ''}
                    ${!item.is_in_stock ? '<div class="product-badge">Out of Stock</div>' : ''}
                    <div class="product-actions">
                        <button class="product-action-btn" onclick="wishlistManager.removeFromWishlist(${item.product_id})" 
                                title="Remove from Wishlist">
                            <i class="fas fa-heart-broken"></i>
                        </button>
                        <button class="product-action-btn" onclick="productManager.quickView(${item.product_id})" 
                                title="Quick View">
                            <i class="fas fa-eye"></i>
                        </button>
                    </div>
                </div>
                <div class="product-info">
                    <div class="product-category">${item.category_name || 'Uncategorized'}</div>
                    <h3 class="product-title">${item.name}</h3>
                    <div class="product-rating">
                        <div class="stars">${productManager.generateStars(item.average_rating || 0)}</div>
                        <span class="rating-text">(${item.total_reviews || 0})</span>
                    </div>
                    <div class="product-price">
                        <span class="current-price">${APP_CONFIG.CURRENCY.SYMBOL}${item.price}</span>
                        ${item.compare_price && item.compare_price > item.price ? 
                            `<span class="original-price">${APP_CONFIG.CURRENCY.SYMBOL}${item.compare_price}</span>` : ''}
                        ${discountPercentage > 0 ? `<span class="discount">${discountPercentage}% OFF</span>` : ''}
                    </div>
                </div>
                <div class="product-footer">
                    <button class="add-to-cart-btn" 
                            onclick="wishlistManager.moveToCart([${item.product_id}])"
                            ${!item.is_in_stock ? 'disabled' : ''}>
                        ${!item.is_in_stock ? 'Out of Stock' : 'Add to Cart'}
                    </button>
                </div>
            </div>
        `;
    }

    // Show recommendations
    async showRecommendations() {
        try {
            showLoading();
            const recommendations = await this.getRecommendations();
            
            if (recommendations.length === 0) {
                showToast('No recommendations available. Add more items to your wishlist!', 'info');
                return;
            }

            // Create recommendations modal
            const modal = document.createElement('div');
            modal.className = 'modal';
            modal.id = 'recommendationsModal';
            
            modal.innerHTML = `
                <div class="modal-content modal-large">
                    <div class="modal-header">
                        <h3>Recommended for You</h3>
                        <button class="close-btn" onclick="closeModal('recommendationsModal')">
                            <i class="fas fa-times"></i>
                        </button>
                    </div>
                    <div class="modal-body">
                        <p style="margin-bottom: 2rem; color: var(--gray-600);">
                            Based on your wishlist preferences
                        </p>
                        <div class="products-grid">
                            ${recommendations.map(product => productManager.createProductCard(product)).join('')}
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);
            showModal('recommendationsModal');
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }
}

// Global functions for HTML onclick handlers
function toggleWishlist() {
    wishlistManager.toggleWishlist();
}

function showWishlist() {
    wishlistManager.showWishlist();
}

// Initialize wishlist manager
const wishlistManager = new WishlistManager();
