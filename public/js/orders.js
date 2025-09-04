// Order Management
class OrderManager {
    constructor() {
        this.orders = [];
        this.currentPage = 1;
        this.totalPages = 1;
        this.filters = {
            status: '',
            search: ''
        };
        this.init();
    }

    // Initialize order manager
    init() {
        this.setupEventListeners();
    }

    // Setup event listeners
    setupEventListeners() {
        // Listen for order events
        document.addEventListener(EVENTS.ORDER_CREATED, () => {
            this.loadOrders();
        });

        document.addEventListener(EVENTS.USER_LOGGED_IN, () => {
            this.loadOrders();
        });

        document.addEventListener(EVENTS.USER_LOGGED_OUT, () => {
            this.clearOrders();
        });
    }

    // Load orders from API
    async loadOrders() {
        if (!authManager.isAuthenticated()) {
            this.clearOrders();
            return;
        }

        try {
            showLoading();
            
            const params = {
                page: this.currentPage,
                limit: APP_CONFIG.PAGINATION.DEFAULT_LIMIT,
                ...this.filters
            };

            // Remove empty filters
            Object.keys(params).forEach(key => {
                if (params[key] === '' || params[key] === null || params[key] === undefined) {
                    delete params[key];
                }
            });

            const response = await OrderAPI.getOrders(params);
            
            if (response.success) {
                this.orders = response.data.orders || [];
                this.totalPages = response.data.pagination?.total_pages || 1;
                this.renderOrders();
                this.renderPagination();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Clear orders
    clearOrders() {
        this.orders = [];
        this.renderOrders();
    }

    // Filter orders by status
    filterOrders() {
        const statusFilter = document.getElementById('orderStatusFilter');
        this.filters.status = statusFilter ? statusFilter.value : '';
        this.currentPage = 1;
        this.loadOrders();
    }

    // Render orders list
    renderOrders() {
        const container = document.getElementById('ordersList');
        if (!container) return;

        if (this.orders.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-shopping-bag"></i>
                    <h3>No orders found</h3>
                    <p>You haven't placed any orders yet</p>
                    <button class="btn btn-primary" onclick="showSection('products')">Start Shopping</button>
                </div>
            `;
            return;
        }

        container.innerHTML = this.orders.map(order => this.createOrderCardHTML(order)).join('');
    }

    // Create order card HTML
    createOrderCardHTML(order) {
        const orderDate = new Date(order.created_at).toLocaleDateString();
        const statusClass = this.getStatusClass(order.status);

        return `
            <div class="order-card" data-order-id="${order.id}">
                <div class="order-header">
                    <div>
                        <div class="order-number">Order #${order.order_number}</div>
                        <div class="order-date">Placed on ${orderDate}</div>
                    </div>
                    <div>
                        <span class="order-status ${statusClass}">${order.status}</span>
                        <div class="order-total">${APP_CONFIG.CURRENCY.SYMBOL}${order.total_amount}</div>
                    </div>
                </div>
                <div class="order-body">
                    <div class="order-items" id="orderItems${order.id}">
                        <!-- Order items will be loaded here -->
                    </div>
                    <div class="order-actions">
                        <button class="btn btn-outline btn-sm" onclick="orderManager.viewOrderDetails(${order.id})">
                            <i class="fas fa-eye"></i> View Details
                        </button>
                        ${order.status === 'pending' || order.status === 'confirmed' ? 
                            `<button class="btn btn-danger btn-sm" onclick="orderManager.cancelOrder(${order.id})">
                                <i class="fas fa-times"></i> Cancel Order
                            </button>` : ''}
                        ${order.status === 'delivered' ? 
                            `<button class="btn btn-primary btn-sm" onclick="orderManager.reorder(${order.id})">
                                <i class="fas fa-redo"></i> Reorder
                            </button>` : ''}
                    </div>
                </div>
            </div>
        `;
    }

    // Get status CSS class
    getStatusClass(status) {
        const statusClasses = {
            'pending': 'pending',
            'confirmed': 'confirmed',
            'processing': 'processing',
            'shipped': 'shipped',
            'delivered': 'delivered',
            'cancelled': 'cancelled'
        };
        return statusClasses[status] || 'pending';
    }

    // Render pagination
    renderPagination() {
        const container = document.getElementById('ordersPagination');
        if (!container) return;

        if (this.totalPages <= 1) {
            container.innerHTML = '';
            return;
        }

        let pagination = '';
        
        // Previous button
        pagination += `
            <button onclick="orderManager.goToPage(${this.currentPage - 1})" 
                    ${this.currentPage <= 1 ? 'disabled' : ''}>
                <i class="fas fa-chevron-left"></i>
            </button>
        `;

        // Page numbers
        const startPage = Math.max(1, this.currentPage - 2);
        const endPage = Math.min(this.totalPages, this.currentPage + 2);

        for (let i = startPage; i <= endPage; i++) {
            pagination += `
                <button onclick="orderManager.goToPage(${i})" 
                        ${i === this.currentPage ? 'class="active"' : ''}>
                    ${i}
                </button>
            `;
        }

        // Next button
        pagination += `
            <button onclick="orderManager.goToPage(${this.currentPage + 1})" 
                    ${this.currentPage >= this.totalPages ? 'disabled' : ''}>
                <i class="fas fa-chevron-right"></i>
            </button>
        `;

        container.innerHTML = pagination;
    }

    // Go to specific page
    goToPage(page) {
        if (page < 1 || page > this.totalPages || page === this.currentPage) {
            return;
        }
        
        this.currentPage = page;
        this.loadOrders();
    }

    // View order details
    async viewOrderDetails(orderId) {
        try {
            showLoading();
            const response = await OrderAPI.getOrder(orderId);
            
            if (response.success) {
                this.showOrderModal(response.data);
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Show order details modal
    showOrderModal(order) {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'orderDetailsModal';
        
        const orderDate = new Date(order.created_at).toLocaleDateString();
        const statusClass = this.getStatusClass(order.status);

        modal.innerHTML = `
            <div class="modal-content modal-large">
                <div class="modal-header">
                    <h3>Order Details - #${order.order_number}</h3>
                    <button class="close-btn" onclick="closeModal('orderDetailsModal')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; margin-bottom: 2rem;">
                        <div>
                            <h4>Order Information</h4>
                            <div style="background: var(--gray-100); padding: 1rem; border-radius: var(--border-radius);">
                                <p><strong>Order Number:</strong> ${order.order_number}</p>
                                <p><strong>Date:</strong> ${orderDate}</p>
                                <p><strong>Status:</strong> <span class="order-status ${statusClass}">${order.status}</span></p>
                                <p><strong>Total:</strong> ${APP_CONFIG.CURRENCY.SYMBOL}${order.total_amount}</p>
                            </div>
                        </div>
                        <div>
                            <h4>Shipping Address</h4>
                            <div style="background: var(--gray-100); padding: 1rem; border-radius: var(--border-radius);">
                                <p>${order.shipping_address?.first_name} ${order.shipping_address?.last_name}</p>
                                <p>${order.shipping_address?.address_line_1}</p>
                                ${order.shipping_address?.address_line_2 ? `<p>${order.shipping_address.address_line_2}</p>` : ''}
                                <p>${order.shipping_address?.city}, ${order.shipping_address?.state} ${order.shipping_address?.postal_code}</p>
                                <p>${order.shipping_address?.country}</p>
                                <p><strong>Phone:</strong> ${order.shipping_address?.phone}</p>
                            </div>
                        </div>
                    </div>
                    
                    <h4>Order Items</h4>
                    <div class="order-items">
                        ${order.items?.map(item => `
                            <div class="order-item">
                                <img src="${item.product_image || 'https://via.placeholder.com/60'}" 
                                     alt="${item.product_name}" 
                                     class="order-item-image"
                                     onerror="this.src='https://via.placeholder.com/60'">
                                <div class="order-item-info">
                                    <div class="order-item-name">${item.product_name}</div>
                                    <div class="order-item-details">
                                        Quantity: ${item.quantity} × ${APP_CONFIG.CURRENCY.SYMBOL}${item.price}
                                    </div>
                                </div>
                                <div class="order-item-price">
                                    ${APP_CONFIG.CURRENCY.SYMBOL}${(item.quantity * item.price).toFixed(2)}
                                </div>
                            </div>
                        `).join('') || '<p>No items found</p>'}
                    </div>
                    
                    <div style="border-top: 1px solid var(--gray-300); padding-top: 1rem; margin-top: 1rem;">
                        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                            <span>Subtotal:</span>
                            <span>${APP_CONFIG.CURRENCY.SYMBOL}${order.subtotal || order.total_amount}</span>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                            <span>Tax:</span>
                            <span>${APP_CONFIG.CURRENCY.SYMBOL}${order.tax_amount || '0.00'}</span>
                        </div>
                        <div style="display: flex; justify-content: space-between; margin-bottom: 0.5rem;">
                            <span>Shipping:</span>
                            <span>${order.shipping_amount ? APP_CONFIG.CURRENCY.SYMBOL + order.shipping_amount : 'Free'}</span>
                        </div>
                        <div style="display: flex; justify-content: space-between; font-weight: bold; font-size: 1.2rem; border-top: 1px solid var(--gray-300); padding-top: 0.5rem;">
                            <span>Total:</span>
                            <span>${APP_CONFIG.CURRENCY.SYMBOL}${order.total_amount}</span>
                        </div>
                    </div>
                </div>
                <div class="modal-footer">
                    ${order.status === 'pending' || order.status === 'confirmed' ? 
                        `<button class="btn btn-danger" onclick="orderManager.cancelOrder(${order.id}); closeModal('orderDetailsModal');">
                            Cancel Order
                        </button>` : ''}
                    ${order.status === 'delivered' ? 
                        `<button class="btn btn-primary" onclick="orderManager.reorder(${order.id}); closeModal('orderDetailsModal');">
                            Reorder
                        </button>` : ''}
                    <button class="btn btn-secondary" onclick="closeModal('orderDetailsModal')">
                        Close
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        showModal('orderDetailsModal');
    }

    // Cancel order
    async cancelOrder(orderId) {
        if (!confirm('Are you sure you want to cancel this order?')) {
            return;
        }

        try {
            showLoading();
            const response = await OrderAPI.cancelOrder(orderId);
            
            if (response.success) {
                showToast(SUCCESS_MESSAGES.ORDER_CANCELLED, 'success');
                await this.loadOrders();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Reorder items
    async reorder(orderId) {
        try {
            showLoading();
            
            // Get order details
            const response = await OrderAPI.getOrder(orderId);
            if (!response.success) {
                throw new Error('Failed to get order details');
            }

            const order = response.data;
            
            // Add each item to cart
            let addedItems = 0;
            let failedItems = 0;

            for (const item of order.items || []) {
                try {
                    await cartManager.addToCart(item.product_id, item.quantity);
                    addedItems++;
                } catch (error) {
                    console.error(`Failed to add item ${item.product_id}:`, error);
                    failedItems++;
                }
            }

            if (addedItems > 0) {
                showToast(`${addedItems} item(s) added to cart`, 'success');
                if (failedItems > 0) {
                    showToast(`${failedItems} item(s) could not be added (may be out of stock)`, 'warning');
                }
            } else {
                showToast('No items could be added to cart', 'error');
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Show orders page
    showOrders() {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        showSection('orders');
        this.loadOrders();
    }

    // Track order (placeholder for future implementation)
    trackOrder(orderId) {
        showToast('Order tracking feature coming soon!', 'info');
    }

    // Leave review for order item (placeholder for future implementation)
    leaveReview(orderId, productId) {
        // This would open a review modal
        showToast('Review feature available in product details', 'info');
    }
}

// Global functions for HTML onclick handlers
function filterOrders() {
    orderManager.filterOrders();
}

function showOrders() {
    orderManager.showOrders();
}

// Initialize order manager
const orderManager = new OrderManager();
