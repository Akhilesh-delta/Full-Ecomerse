// Shopping Cart Management
class CartManager {
    constructor() {
        this.cartItems = [];
        this.cartTotal = 0;
        this.cartCount = 0;
        this.couponCode = null;
        this.discount = 0;
        this.init();
    }

    // Initialize cart manager
    init() {
        this.loadCart();
        this.setupEventListeners();
    }

    // Setup event listeners
    setupEventListeners() {
        // Listen for auth events to load/clear cart
        document.addEventListener(EVENTS.USER_LOGGED_IN, () => {
            this.loadCart();
        });

        document.addEventListener(EVENTS.USER_LOGGED_OUT, () => {
            this.clearLocalCart();
        });
    }

    // Load cart from API or localStorage
    async loadCart() {
        if (authManager.isAuthenticated()) {
            try {
                const response = await CartAPI.getCart();
                if (response.success) {
                    this.cartItems = response.data.items || [];
                    this.updateCartUI();
                }
            } catch (error) {
                console.error('Failed to load cart:', error);
                this.loadLocalCart();
            }
        } else {
            this.loadLocalCart();
        }
    }

    // Load cart from localStorage
    loadLocalCart() {
        const savedCart = localStorage.getItem(STORAGE_KEYS.CART);
        if (savedCart) {
            try {
                const cartData = JSON.parse(savedCart);
                this.cartItems = cartData.items || [];
                this.updateCartUI();
            } catch (error) {
                console.error('Failed to parse saved cart:', error);
                this.cartItems = [];
            }
        }
    }

    // Save cart to localStorage
    saveLocalCart() {
        localStorage.setItem(STORAGE_KEYS.CART, JSON.stringify({
            items: this.cartItems,
            updated: new Date().toISOString()
        }));
    }

    // Clear local cart
    clearLocalCart() {
        this.cartItems = [];
        this.cartTotal = 0;
        this.cartCount = 0;
        this.couponCode = null;
        this.discount = 0;
        localStorage.removeItem(STORAGE_KEYS.CART);
        this.updateCartUI();
    }

    // Add item to cart
    async addToCart(productId, quantity = 1) {
        try {
            if (authManager.isAuthenticated()) {
                const response = await CartAPI.addToCart(productId, quantity);
                if (response.success) {
                    await this.loadCart();
                    showToast(SUCCESS_MESSAGES.CART_ITEM_ADDED, 'success');
                    
                    document.dispatchEvent(new CustomEvent(EVENTS.CART_ITEM_ADDED, {
                        detail: { productId, quantity }
                    }));
                }
            } else {
                // Handle local cart for guest users
                await this.addToLocalCart(productId, quantity);
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Add to local cart (for guest users)
    async addToLocalCart(productId, quantity = 1) {
        try {
            // Get product details
            const response = await ProductAPI.getProduct(productId);
            if (!response.success) {
                throw new Error('Product not found');
            }

            const product = response.data;
            
            // Check if item already exists
            const existingItem = this.cartItems.find(item => item.product_id === productId);
            
            if (existingItem) {
                existingItem.quantity += quantity;
            } else {
                this.cartItems.push({
                    product_id: productId,
                    product_name: product.name,
                    product_image: product.primary_image,
                    price: product.price,
                    quantity: quantity,
                    subtotal: product.price * quantity
                });
            }

            this.saveLocalCart();
            this.updateCartUI();
            showToast(SUCCESS_MESSAGES.CART_ITEM_ADDED, 'success');
            
            document.dispatchEvent(new CustomEvent(EVENTS.CART_ITEM_ADDED, {
                detail: { productId, quantity }
            }));
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Update cart item quantity
    async updateCartItem(productId, quantity) {
        if (quantity <= 0) {
            return this.removeFromCart(productId);
        }

        try {
            if (authManager.isAuthenticated()) {
                const response = await CartAPI.updateCartItem(productId, quantity);
                if (response.success) {
                    await this.loadCart();
                    showToast(SUCCESS_MESSAGES.CART_UPDATED, 'success');
                }
            } else {
                // Update local cart
                const item = this.cartItems.find(item => item.product_id === productId);
                if (item) {
                    item.quantity = quantity;
                    item.subtotal = item.price * quantity;
                    this.saveLocalCart();
                    this.updateCartUI();
                    showToast(SUCCESS_MESSAGES.CART_UPDATED, 'success');
                }
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Remove item from cart
    async removeFromCart(productId) {
        try {
            if (authManager.isAuthenticated()) {
                const response = await CartAPI.removeFromCart(productId);
                if (response.success) {
                    await this.loadCart();
                    showToast(SUCCESS_MESSAGES.CART_ITEM_REMOVED, 'info');
                    
                    document.dispatchEvent(new CustomEvent(EVENTS.CART_ITEM_REMOVED, {
                        detail: { productId }
                    }));
                }
            } else {
                // Remove from local cart
                this.cartItems = this.cartItems.filter(item => item.product_id !== productId);
                this.saveLocalCart();
                this.updateCartUI();
                showToast(SUCCESS_MESSAGES.CART_ITEM_REMOVED, 'info');
                
                document.dispatchEvent(new CustomEvent(EVENTS.CART_ITEM_REMOVED, {
                    detail: { productId }
                }));
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Clear entire cart
    async clearCart() {
        try {
            if (authManager.isAuthenticated()) {
                const response = await CartAPI.clearCart();
                if (response.success) {
                    this.cartItems = [];
                    this.updateCartUI();
                    showToast('Cart cleared', 'info');
                }
            } else {
                this.clearLocalCart();
                showToast('Cart cleared', 'info');
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Apply coupon code
    async applyCoupon(couponCode) {
        if (!authManager.isAuthenticated()) {
            showToast('Please login to apply coupons', 'warning');
            return;
        }

        try {
            const response = await CartAPI.applyCoupon(couponCode);
            if (response.success) {
                this.couponCode = couponCode;
                this.discount = response.data.discount || 0;
                await this.loadCart();
                showToast('Coupon applied successfully', 'success');
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Remove coupon
    async removeCoupon() {
        if (!authManager.isAuthenticated()) {
            return;
        }

        try {
            const response = await CartAPI.removeCoupon();
            if (response.success) {
                this.couponCode = null;
                this.discount = 0;
                await this.loadCart();
                showToast('Coupon removed', 'info');
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Load cart count only
    async loadCartCount() {
        if (authManager.isAuthenticated()) {
            try {
                const response = await CartAPI.getCart();
                if (response.success) {
                    this.cartCount = response.data.items?.reduce((sum, item) => sum + item.quantity, 0) || 0;
                    this.updateCartCount();
                }
            } catch (error) {
                console.error('Failed to load cart count:', error);
            }
        } else {
            this.cartCount = this.cartItems.reduce((sum, item) => sum + item.quantity, 0);
            this.updateCartCount();
        }
    }

    // Update cart UI
    updateCartUI() {
        this.calculateTotals();
        this.updateCartCount();
        this.renderCartItems();
        this.updateCartTotal();
    }

    // Calculate cart totals
    calculateTotals() {
        this.cartCount = this.cartItems.reduce((sum, item) => sum + item.quantity, 0);
        this.cartTotal = this.cartItems.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    }

    // Update cart count badge
    updateCartCount() {
        const cartCountElement = document.getElementById('cartCount');
        if (cartCountElement) {
            cartCountElement.textContent = this.cartCount;
            cartCountElement.style.display = this.cartCount > 0 ? 'flex' : 'none';
        }
    }

    // Render cart items
    renderCartItems() {
        const container = document.getElementById('cartContent');
        if (!container) return;

        if (this.cartItems.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-shopping-cart"></i>
                    <h3>Your cart is empty</h3>
                    <p>Add some products to get started</p>
                </div>
            `;
            return;
        }

        container.innerHTML = this.cartItems.map(item => this.createCartItemHTML(item)).join('');
    }

    // Create cart item HTML
    createCartItemHTML(item) {
        return `
            <div class="cart-item" data-product-id="${item.product_id}">
                <img src="${item.product_image || 'https://via.placeholder.com/60'}" 
                     alt="${item.product_name}" 
                     class="cart-item-image"
                     onerror="this.src='https://via.placeholder.com/60'">
                <div class="cart-item-info">
                    <div class="cart-item-name">${item.product_name}</div>
                    <div class="cart-item-price">${APP_CONFIG.CURRENCY.SYMBOL}${item.price}</div>
                    <div class="cart-item-controls">
                        <button class="quantity-btn" onclick="cartManager.updateCartItem(${item.product_id}, ${item.quantity - 1})">
                            <i class="fas fa-minus"></i>
                        </button>
                        <input type="number" class="quantity-input" value="${item.quantity}" min="1" 
                               onchange="cartManager.updateCartItem(${item.product_id}, parseInt(this.value))">
                        <button class="quantity-btn" onclick="cartManager.updateCartItem(${item.product_id}, ${item.quantity + 1})">
                            <i class="fas fa-plus"></i>
                        </button>
                        <button class="remove-item-btn" onclick="cartManager.removeFromCart(${item.product_id})" title="Remove item">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    }

    // Update cart total display
    updateCartTotal() {
        const cartTotalElement = document.getElementById('cartTotal');
        if (cartTotalElement) {
            let totalText = `Total: ${APP_CONFIG.CURRENCY.SYMBOL}${this.cartTotal.toFixed(2)}`;
            
            if (this.discount > 0) {
                const discountedTotal = this.cartTotal - this.discount;
                totalText = `
                    <div>Subtotal: ${APP_CONFIG.CURRENCY.SYMBOL}${this.cartTotal.toFixed(2)}</div>
                    <div>Discount: -${APP_CONFIG.CURRENCY.SYMBOL}${this.discount.toFixed(2)}</div>
                    <div><strong>Total: ${APP_CONFIG.CURRENCY.SYMBOL}${discountedTotal.toFixed(2)}</strong></div>
                `;
            }
            
            cartTotalElement.innerHTML = totalText;
        }
    }

    // Toggle cart sidebar
    toggleCart() {
        const sidebar = document.getElementById('cartSidebar');
        if (sidebar) {
            sidebar.classList.toggle('show');
            
            // Load fresh cart data when opening
            if (sidebar.classList.contains('show')) {
                this.loadCart();
            }
        }
    }

    // Validate cart before checkout
    async validateCart() {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return false;
        }

        if (this.cartItems.length === 0) {
            showToast('Your cart is empty', 'warning');
            return false;
        }

        try {
            const response = await CartAPI.validateCart();
            if (response.success) {
                return true;
            } else {
                showToast('Some items in your cart are no longer available', 'warning');
                await this.loadCart(); // Refresh cart
                return false;
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
            return false;
        }
    }

    // Proceed to checkout
    async checkout() {
        const isValid = await this.validateCart();
        if (!isValid) return;

        try {
            showLoading();
            
            // Get cart summary
            const summaryResponse = await CartAPI.getCartSummary();
            if (!summaryResponse.success) {
                throw new Error('Failed to get cart summary');
            }

            // Create checkout modal
            this.showCheckoutModal(summaryResponse.data);
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Show checkout modal
    showCheckoutModal(cartSummary) {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'checkoutModal';
        
        modal.innerHTML = `
            <div class="modal-content modal-large">
                <div class="modal-header">
                    <h3>Checkout</h3>
                    <button class="close-btn" onclick="closeModal('checkoutModal')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem;">
                        <div>
                            <h4>Order Summary</h4>
                            <div class="order-items">
                                ${cartSummary.items.map(item => `
                                    <div class="order-item">
                                        <img src="${item.product_image || 'https://via.placeholder.com/60'}" 
                                             alt="${item.product_name}" class="order-item-image">
                                        <div class="order-item-info">
                                            <div class="order-item-name">${item.product_name}</div>
                                            <div class="order-item-details">Qty: ${item.quantity}</div>
                                        </div>
                                        <div class="order-item-price">
                                            ${APP_CONFIG.CURRENCY.SYMBOL}${(item.price * item.quantity).toFixed(2)}
                                        </div>
                                    </div>
                                `).join('')}
                            </div>
                            <div style="border-top: 1px solid var(--gray-300); padding-top: 1rem; margin-top: 1rem;">
                                <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                                    <span>Subtotal:</span>
                                    <span>${APP_CONFIG.CURRENCY.SYMBOL}${cartSummary.subtotal.toFixed(2)}</span>
                                </div>
                                ${cartSummary.discount > 0 ? `
                                    <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem; color: var(--success-color);">
                                        <span>Discount:</span>
                                        <span>-${APP_CONFIG.CURRENCY.SYMBOL}${cartSummary.discount.toFixed(2)}</span>
                                    </div>
                                ` : ''}
                                <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                                    <span>Tax:</span>
                                    <span>${APP_CONFIG.CURRENCY.SYMBOL}${cartSummary.tax.toFixed(2)}</span>
                                </div>
                                <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                                    <span>Shipping:</span>
                                    <span>${cartSummary.shipping > 0 ? APP_CONFIG.CURRENCY.SYMBOL + cartSummary.shipping.toFixed(2) : 'Free'}</span>
                                </div>
                                <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 1.2rem; border-top: 1px solid var(--gray-300); padding-top: 0.5rem;">
                                    <span>Total:</span>
                                    <span>${APP_CONFIG.CURRENCY.SYMBOL}${cartSummary.total.toFixed(2)}</span>
                                </div>
                            </div>
                        </div>
                        <div>
                            <h4>Shipping Address</h4>
                            <form id="checkoutForm">
                                <div class="form-row">
                                    <div class="form-group">
                                        <label>First Name</label>
                                        <input type="text" name="first_name" required>
                                    </div>
                                    <div class="form-group">
                                        <label>Last Name</label>
                                        <input type="text" name="last_name" required>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label>Address Line 1</label>
                                    <input type="text" name="address_line_1" required>
                                </div>
                                <div class="form-group">
                                    <label>Address Line 2</label>
                                    <input type="text" name="address_line_2">
                                </div>
                                <div class="form-row">
                                    <div class="form-group">
                                        <label>City</label>
                                        <input type="text" name="city" required>
                                    </div>
                                    <div class="form-group">
                                        <label>State</label>
                                        <input type="text" name="state" required>
                                    </div>
                                </div>
                                <div class="form-row">
                                    <div class="form-group">
                                        <label>Postal Code</label>
                                        <input type="text" name="postal_code" required>
                                    </div>
                                    <div class="form-group">
                                        <label>Country</label>
                                        <input type="text" name="country" required>
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label>Phone</label>
                                    <input type="tel" name="phone" required>
                                </div>
                                <button type="submit" class="btn btn-primary btn-full">
                                    Place Order - ${APP_CONFIG.CURRENCY.SYMBOL}${cartSummary.total.toFixed(2)}
                                </button>
                            </form>
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        showModal('checkoutModal');

        // Setup form handler
        document.getElementById('checkoutForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            await this.processOrder(e.target, cartSummary);
        });
    }

    // Process order
    async processOrder(form, cartSummary) {
        try {
            showLoading();
            
            const formData = new FormData(form);
            const orderData = {
                shipping_address: {
                    first_name: formData.get('first_name'),
                    last_name: formData.get('last_name'),
                    address_line_1: formData.get('address_line_1'),
                    address_line_2: formData.get('address_line_2'),
                    city: formData.get('city'),
                    state: formData.get('state'),
                    postal_code: formData.get('postal_code'),
                    country: formData.get('country'),
                    phone: formData.get('phone')
                },
                payment_method: 'card' // Default to card payment
            };

            const response = await OrderAPI.createOrder(orderData);
            
            if (response.success) {
                showToast(SUCCESS_MESSAGES.ORDER_CREATED, 'success');
                closeModal('checkoutModal');
                this.toggleCart(); // Close cart
                
                // Clear cart
                this.cartItems = [];
                this.updateCartUI();
                
                // Redirect to orders page or show success
                showSection('orders');
                
                document.dispatchEvent(new CustomEvent(EVENTS.ORDER_CREATED, {
                    detail: response.data
                }));
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }
}

// Global functions for HTML onclick handlers
function toggleCart() {
    cartManager.toggleCart();
}

function checkout() {
    cartManager.checkout();
}

// Initialize cart manager
const cartManager = new CartManager();
