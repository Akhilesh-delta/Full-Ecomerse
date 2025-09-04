// Admin Dashboard Management
class AdminManager {
    constructor() {
        this.dashboardStats = null;
        this.currentTab = 'users';
        this.currentPage = 1;
        this.totalPages = 1;
        this.filters = {
            search: '',
            status: '',
            role: ''
        };
        this.init();
    }

    // Initialize admin manager
    init() {
        this.setupEventListeners();
    }

    // Setup event listeners
    setupEventListeners() {
        // Listen for auth events
        document.addEventListener(EVENTS.USER_LOGGED_IN, () => {
            if (authManager.hasPermission('admin')) {
                this.loadDashboard();
            }
        });

        document.addEventListener(EVENTS.USER_LOGGED_OUT, () => {
            this.clearDashboard();
        });
    }

    // Load dashboard data
    async loadDashboard() {
        if (!authManager.hasPermission('admin')) {
            return;
        }

        try {
            showLoading();
            const response = await AdminAPI.getDashboardStats();
            
            if (response.success) {
                this.dashboardStats = response.data;
                this.renderDashboardStats();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Clear dashboard
    clearDashboard() {
        this.dashboardStats = null;
        const container = document.getElementById('dashboardStats');
        if (container) {
            container.innerHTML = '';
        }
    }

    // Render dashboard statistics
    renderDashboardStats() {
        const container = document.getElementById('dashboardStats');
        if (!container || !this.dashboardStats) return;

        const stats = this.dashboardStats.overview;

        container.innerHTML = `
            <div class="stat-card">
                <div class="stat-icon users">
                    <i class="fas fa-users"></i>
                </div>
                <div class="stat-value">${stats.total_users || 0}</div>
                <div class="stat-label">Total Users</div>
                <div class="stat-change">+${stats.today_users || 0} today</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon products">
                    <i class="fas fa-box"></i>
                </div>
                <div class="stat-value">${stats.total_products || 0}</div>
                <div class="stat-label">Total Products</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon orders">
                    <i class="fas fa-shopping-cart"></i>
                </div>
                <div class="stat-value">${stats.total_orders || 0}</div>
                <div class="stat-label">Total Orders</div>
                <div class="stat-change">+${stats.today_orders || 0} today</div>
            </div>
            <div class="stat-card">
                <div class="stat-icon revenue">
                    <i class="fas fa-dollar-sign"></i>
                </div>
                <div class="stat-value">${APP_CONFIG.CURRENCY.SYMBOL}${(stats.total_revenue || 0).toFixed(2)}</div>
                <div class="stat-label">Total Revenue</div>
                <div class="stat-change">${APP_CONFIG.CURRENCY.SYMBOL}${(stats.today_revenue || 0).toFixed(2)} today</div>
            </div>
        `;
    }

    // Show admin tab
    async showAdminTab(tabName) {
        this.currentTab = tabName;
        this.currentPage = 1;
        
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        document.querySelector(`[onclick="showAdminTab('${tabName}')"]`)?.classList.add('active');

        // Load tab content
        switch (tabName) {
            case 'users':
                await this.loadUsers();
                break;
            case 'products':
                await this.loadProducts();
                break;
            case 'orders':
                await this.loadOrders();
                break;
            case 'analytics':
                await this.loadAnalytics();
                break;
        }
    }

    // Load users data
    async loadUsers() {
        try {
            showLoading();
            
            const params = {
                page: this.currentPage,
                limit: 20,
                search: this.filters.search,
                role: this.filters.role,
                status: this.filters.status
            };

            const response = await AdminAPI.getUsers(params);
            
            if (response.success) {
                this.totalPages = response.data.pagination?.total_pages || 1;
                this.renderUsersTable(response.data.users || []);
                this.renderPagination();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Render users table
    renderUsersTable(users) {
        const container = document.getElementById('adminContent');
        if (!container) return;

        container.innerHTML = `
            <div class="admin-filters" style="margin-bottom: 2rem;">
                <div class="form-row">
                    <div class="form-group">
                        <input type="text" placeholder="Search users..." 
                               value="${this.filters.search}"
                               onchange="adminManager.updateFilter('search', this.value)">
                    </div>
                    <div class="form-group">
                        <select onchange="adminManager.updateFilter('role', this.value)">
                            <option value="">All Roles</option>
                            <option value="customer" ${this.filters.role === 'customer' ? 'selected' : ''}>Customer</option>
                            <option value="seller" ${this.filters.role === 'seller' ? 'selected' : ''}>Seller</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <select onchange="adminManager.updateFilter('status', this.value)">
                            <option value="">All Status</option>
                            <option value="active" ${this.filters.status === 'active' ? 'selected' : ''}>Active</option>
                            <option value="inactive" ${this.filters.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                        </select>
                    </div>
                </div>
            </div>
            <div class="table-container">
                <table class="table">
                    <thead>
                        <tr>
                            <th>User</th>
                            <th>Email</th>
                            <th>Role</th>
                            <th>Status</th>
                            <th>Joined</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${users.map(user => `
                            <tr>
                                <td>
                                    <div style="display: flex; align-items: center; gap: 0.5rem;">
                                        <img src="${user.profile_image || 'https://via.placeholder.com/32'}" 
                                             alt="${user.first_name}" 
                                             style="width: 32px; height: 32px; border-radius: 50%; object-fit: cover;">
                                        <div>
                                            <div style="font-weight: 500;">${user.first_name} ${user.last_name}</div>
                                            <div style="font-size: 0.8rem; color: var(--gray-600);">ID: ${user.id}</div>
                                        </div>
                                    </div>
                                </td>
                                <td>${user.email}</td>
                                <td>
                                    <span class="badge ${user.role === 'seller' ? 'badge-warning' : 'badge-info'}">
                                        ${user.role}
                                    </span>
                                </td>
                                <td>
                                    <span class="badge ${user.is_active ? 'badge-success' : 'badge-danger'}">
                                        ${user.is_active ? 'Active' : 'Inactive'}
                                    </span>
                                </td>
                                <td>${new Date(user.created_at).toLocaleDateString()}</td>
                                <td>
                                    <div class="table-actions">
                                        <button class="btn btn-sm ${user.is_active ? 'btn-danger' : 'btn-success'}" 
                                                onclick="adminManager.toggleUserStatus(${user.id}, ${!user.is_active})">
                                            ${user.is_active ? 'Deactivate' : 'Activate'}
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
            <div class="pagination" id="adminPagination"></div>
        `;
    }

    // Load products data
    async loadProducts() {
        try {
            showLoading();
            
            const params = {
                page: this.currentPage,
                limit: 20,
                search: this.filters.search,
                status: this.filters.status
            };

            const response = await AdminAPI.getAdminProducts(params);
            
            if (response.success) {
                this.totalPages = response.data.pagination?.total_pages || 1;
                this.renderProductsTable(response.data.products || []);
                this.renderPagination();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Render products table
    renderProductsTable(products) {
        const container = document.getElementById('adminContent');
        if (!container) return;

        container.innerHTML = `
            <div class="admin-filters" style="margin-bottom: 2rem;">
                <div class="form-row">
                    <div class="form-group">
                        <input type="text" placeholder="Search products..." 
                               value="${this.filters.search}"
                               onchange="adminManager.updateFilter('search', this.value)">
                    </div>
                    <div class="form-group">
                        <select onchange="adminManager.updateFilter('status', this.value)">
                            <option value="">All Status</option>
                            <option value="active" ${this.filters.status === 'active' ? 'selected' : ''}>Active</option>
                            <option value="inactive" ${this.filters.status === 'inactive' ? 'selected' : ''}>Inactive</option>
                        </select>
                    </div>
                </div>
            </div>
            <div class="table-container">
                <table class="table">
                    <thead>
                        <tr>
                            <th>Product</th>
                            <th>Category</th>
                            <th>Price</th>
                            <th>Stock</th>
                            <th>Status</th>
                            <th>Seller</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${products.map(product => `
                            <tr>
                                <td>
                                    <div style="display: flex; align-items: center; gap: 0.5rem;">
                                        <img src="${product.primary_image || 'https://via.placeholder.com/40'}" 
                                             alt="${product.name}" 
                                             style="width: 40px; height: 40px; border-radius: 4px; object-fit: cover;">
                                        <div>
                                            <div style="font-weight: 500;">${product.name}</div>
                                            <div style="font-size: 0.8rem; color: var(--gray-600);">ID: ${product.id}</div>
                                        </div>
                                    </div>
                                </td>
                                <td>${product.category_name || 'Uncategorized'}</td>
                                <td>${APP_CONFIG.CURRENCY.SYMBOL}${product.price}</td>
                                <td>
                                    <span style="color: ${product.stock_quantity > 0 ? 'var(--success-color)' : 'var(--danger-color)'};">
                                        ${product.stock_quantity}
                                    </span>
                                </td>
                                <td>
                                    <span class="badge ${product.is_active ? 'badge-success' : 'badge-danger'}">
                                        ${product.is_active ? 'Active' : 'Inactive'}
                                    </span>
                                </td>
                                <td>${product.first_name} ${product.last_name}</td>
                                <td>
                                    <div class="table-actions">
                                        <button class="btn btn-sm ${product.is_active ? 'btn-danger' : 'btn-success'}" 
                                                onclick="adminManager.toggleProductStatus(${product.id}, ${!product.is_active})">
                                            ${product.is_active ? 'Deactivate' : 'Activate'}
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
            <div class="pagination" id="adminPagination"></div>
        `;
    }

    // Load orders data
    async loadOrders() {
        try {
            showLoading();
            
            const params = {
                page: this.currentPage,
                limit: 20,
                search: this.filters.search,
                status: this.filters.status
            };

            const response = await AdminAPI.getAdminOrders(params);
            
            if (response.success) {
                this.totalPages = response.data.pagination?.total_pages || 1;
                this.renderOrdersTable(response.data.orders || []);
                this.renderPagination();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Render orders table
    renderOrdersTable(orders) {
        const container = document.getElementById('adminContent');
        if (!container) return;

        container.innerHTML = `
            <div class="admin-filters" style="margin-bottom: 2rem;">
                <div class="form-row">
                    <div class="form-group">
                        <input type="text" placeholder="Search orders..." 
                               value="${this.filters.search}"
                               onchange="adminManager.updateFilter('search', this.value)">
                    </div>
                    <div class="form-group">
                        <select onchange="adminManager.updateFilter('status', this.value)">
                            <option value="">All Status</option>
                            <option value="pending" ${this.filters.status === 'pending' ? 'selected' : ''}>Pending</option>
                            <option value="confirmed" ${this.filters.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
                            <option value="processing" ${this.filters.status === 'processing' ? 'selected' : ''}>Processing</option>
                            <option value="shipped" ${this.filters.status === 'shipped' ? 'selected' : ''}>Shipped</option>
                            <option value="delivered" ${this.filters.status === 'delivered' ? 'selected' : ''}>Delivered</option>
                            <option value="cancelled" ${this.filters.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                        </select>
                    </div>
                </div>
            </div>
            <div class="table-container">
                <table class="table">
                    <thead>
                        <tr>
                            <th>Order</th>
                            <th>Customer</th>
                            <th>Items</th>
                            <th>Total</th>
                            <th>Status</th>
                            <th>Date</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${orders.map(order => `
                            <tr>
                                <td>
                                    <div style="font-weight: 500;">#${order.order_number}</div>
                                    <div style="font-size: 0.8rem; color: var(--gray-600);">ID: ${order.id}</div>
                                </td>
                                <td>
                                    <div>${order.first_name} ${order.last_name}</div>
                                    <div style="font-size: 0.8rem; color: var(--gray-600);">${order.email}</div>
                                </td>
                                <td>${order.total_items} items</td>
                                <td>${APP_CONFIG.CURRENCY.SYMBOL}${order.total_amount}</td>
                                <td>
                                    <select onchange="adminManager.updateOrderStatus(${order.id}, this.value)" 
                                            style="padding: 0.25rem; border: 1px solid var(--gray-300); border-radius: 4px;">
                                        <option value="pending" ${order.status === 'pending' ? 'selected' : ''}>Pending</option>
                                        <option value="confirmed" ${order.status === 'confirmed' ? 'selected' : ''}>Confirmed</option>
                                        <option value="processing" ${order.status === 'processing' ? 'selected' : ''}>Processing</option>
                                        <option value="shipped" ${order.status === 'shipped' ? 'selected' : ''}>Shipped</option>
                                        <option value="delivered" ${order.status === 'delivered' ? 'selected' : ''}>Delivered</option>
                                        <option value="cancelled" ${order.status === 'cancelled' ? 'selected' : ''}>Cancelled</option>
                                    </select>
                                </td>
                                <td>${new Date(order.created_at).toLocaleDateString()}</td>
                                <td>
                                    <div class="table-actions">
                                        <button class="btn btn-sm btn-outline" 
                                                onclick="orderManager.viewOrderDetails(${order.id})">
                                            View
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
            <div class="pagination" id="adminPagination"></div>
        `;
    }

    // Load analytics data
    async loadAnalytics() {
        try {
            showLoading();
            const response = await AdminAPI.getAnalytics('30d');
            
            if (response.success) {
                this.renderAnalytics(response.data);
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Render analytics
    renderAnalytics(data) {
        const container = document.getElementById('adminContent');
        if (!container) return;

        container.innerHTML = `
            <div class="analytics-section">
                <div class="form-group" style="margin-bottom: 2rem;">
                    <label>Analytics Period:</label>
                    <select onchange="adminManager.changePeriod(this.value)" style="padding: 0.5rem; border: 1px solid var(--gray-300); border-radius: 4px;">
                        <option value="7d">Last 7 Days</option>
                        <option value="30d" selected>Last 30 Days</option>
                        <option value="90d">Last 90 Days</option>
                        <option value="1y">Last Year</option>
                    </select>
                </div>
                
                <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; margin-bottom: 2rem;">
                    <div class="card">
                        <div class="card-header">
                            <h4>Top Products</h4>
                        </div>
                        <div class="card-body">
                            ${data.product_performance?.map((product, index) => `
                                <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 0; border-bottom: 1px solid var(--gray-200);">
                                    <div>
                                        <div style="font-weight: 500;">${index + 1}. ${product.name}</div>
                                        <div style="font-size: 0.8rem; color: var(--gray-600);">${product.units_sold} units sold</div>
                                    </div>
                                    <div style="font-weight: 600; color: var(--primary-color);">
                                        ${APP_CONFIG.CURRENCY.SYMBOL}${product.revenue}
                                    </div>
                                </div>
                            `).join('') || '<p>No data available</p>'}
                        </div>
                    </div>
                    
                    <div class="card">
                        <div class="card-header">
                            <h4>Category Performance</h4>
                        </div>
                        <div class="card-body">
                            ${data.category_performance?.map((category, index) => `
                                <div style="display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 0; border-bottom: 1px solid var(--gray-200);">
                                    <div>
                                        <div style="font-weight: 500;">${index + 1}. ${category.name}</div>
                                        <div style="font-size: 0.8rem; color: var(--gray-600);">${category.units_sold} units sold</div>
                                    </div>
                                    <div style="font-weight: 600; color: var(--primary-color);">
                                        ${APP_CONFIG.CURRENCY.SYMBOL}${category.revenue}
                                    </div>
                                </div>
                            `).join('') || '<p>No data available</p>'}
                        </div>
                    </div>
                </div>
                
                <div class="card">
                    <div class="card-header">
                        <h4>Customer Analytics</h4>
                    </div>
                    <div class="card-body">
                        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 2rem; text-align: center;">
                            <div>
                                <div style="font-size: 2rem; font-weight: 700; color: var(--primary-color);">
                                    ${data.customer_analytics?.total_customers || 0}
                                </div>
                                <div style="color: var(--gray-600);">Total Customers</div>
                            </div>
                            <div>
                                <div style="font-size: 2rem; font-weight: 700; color: var(--success-color);">
                                    ${APP_CONFIG.CURRENCY.SYMBOL}${data.customer_analytics?.avg_order_value || 0}
                                </div>
                                <div style="color: var(--gray-600);">Avg Order Value</div>
                            </div>
                            <div>
                                <div style="font-size: 2rem; font-weight: 700; color: var(--info-color);">
                                    ${data.customer_analytics?.total_orders || 0}
                                </div>
                                <div style="color: var(--gray-600);">Total Orders</div>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div style="margin-top: 2rem; text-align: center;">
                    <button class="btn btn-primary" onclick="adminManager.exportData('users')">
                        <i class="fas fa-download"></i> Export Users
                    </button>
                    <button class="btn btn-primary" onclick="adminManager.exportData('products')">
                        <i class="fas fa-download"></i> Export Products
                    </button>
                    <button class="btn btn-primary" onclick="adminManager.exportData('orders')">
                        <i class="fas fa-download"></i> Export Orders
                    </button>
                </div>
            </div>
        `;
    }

    // Update filter and reload data
    updateFilter(key, value) {
        this.filters[key] = value;
        this.currentPage = 1;
        this.showAdminTab(this.currentTab);
    }

    // Change analytics period
    async changePeriod(period) {
        try {
            showLoading();
            const response = await AdminAPI.getAnalytics(period);
            
            if (response.success) {
                this.renderAnalytics(response.data);
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Toggle user status
    async toggleUserStatus(userId, isActive) {
        try {
            const response = await AdminAPI.updateUserStatus(userId, isActive);
            
            if (response.success) {
                showToast(`User ${isActive ? 'activated' : 'deactivated'} successfully`, 'success');
                await this.loadUsers();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Toggle product status
    async toggleProductStatus(productId, isActive) {
        try {
            const response = await AdminAPI.updateProductStatus(productId, isActive);
            
            if (response.success) {
                showToast(`Product ${isActive ? 'activated' : 'deactivated'} successfully`, 'success');
                await this.loadProducts();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Update order status
    async updateOrderStatus(orderId, status) {
        try {
            const response = await AdminAPI.updateOrderStatus(orderId, status);
            
            if (response.success) {
                showToast('Order status updated successfully', 'success');
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Export data
    async exportData(type) {
        try {
            showLoading();
            await AdminAPI.exportData(type, 'csv');
            showToast(`${type} data exported successfully`, 'success');
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Render pagination
    renderPagination() {
        const container = document.getElementById('adminPagination');
        if (!container) return;

        if (this.totalPages <= 1) {
            container.innerHTML = '';
            return;
        }

        let pagination = '';
        
        // Previous button
        pagination += `
            <button onclick="adminManager.goToPage(${this.currentPage - 1})" 
                    ${this.currentPage <= 1 ? 'disabled' : ''}>
                <i class="fas fa-chevron-left"></i>
            </button>
        `;

        // Page numbers
        const startPage = Math.max(1, this.currentPage - 2);
        const endPage = Math.min(this.totalPages, this.currentPage + 2);

        for (let i = startPage; i <= endPage; i++) {
            pagination += `
                <button onclick="adminManager.goToPage(${i})" 
                        ${i === this.currentPage ? 'class="active"' : ''}>
                    ${i}
                </button>
            `;
        }

        // Next button
        pagination += `
            <button onclick="adminManager.goToPage(${this.currentPage + 1})" 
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
        this.showAdminTab(this.currentTab);
    }
}

// Global functions for HTML onclick handlers
function showAdminTab(tabName) {
    adminManager.showAdminTab(tabName);
}

// Initialize admin manager
const adminManager = new AdminManager();
