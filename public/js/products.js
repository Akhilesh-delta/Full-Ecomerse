// Product Management
class ProductManager {
    constructor() {
        this.products = [];
        this.categories = [];
        this.currentPage = 1;
        this.totalPages = 1;
        this.filters = {
            category: '',
            sort: 'name',
            search: '',
            minPrice: '',
            maxPrice: ''
        };
        this.init();
    }

    // Initialize product manager
    init() {
        this.loadCategories();
        this.loadProducts();
        this.setupEventListeners();
    }

    // Setup event listeners
    setupEventListeners() {
        // Search input with debounce
        const searchInput = document.getElementById('searchInput');
        if (searchInput) {
            searchInput.addEventListener('input', 
                ApiUtils.debounce((e) => {
                    this.filters.search = e.target.value;
                    this.currentPage = 1;
                    this.loadProducts();
                })
            );
        }

        // Product form submission
        const productForm = document.getElementById('productForm');
        if (productForm) {
            productForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.handleProductSubmit();
            });
        }
    }

    // Load categories for filters and forms
    async loadCategories() {
        try {
            const response = await CategoryAPI.getCategories();
            if (response.success) {
                this.categories = response.data.categories || [];
                this.updateCategorySelects();
            }
        } catch (error) {
            console.error('Failed to load categories:', error);
        }
    }

    // Update category select elements
    updateCategorySelects() {
        const categoryFilter = document.getElementById('categoryFilter');
        const productCategory = document.getElementById('productCategory');

        const categoryOptions = this.categories.map(cat => 
            `<option value="${cat.id}">${cat.name}</option>`
        ).join('');

        if (categoryFilter) {
            categoryFilter.innerHTML = '<option value="">All Categories</option>' + categoryOptions;
        }

        if (productCategory) {
            productCategory.innerHTML = '<option value="">Select Category</option>' + categoryOptions;
        }
    }

    // Load products with filters
    async loadProducts() {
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

            const response = await ProductAPI.getProducts(params);
            
            if (response.success) {
                this.products = response.data.products || [];
                this.totalPages = response.data.pagination?.total_pages || 1;
                this.renderProducts();
                this.renderPagination();
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Render products grid
    renderProducts() {
        const container = document.getElementById('productsGrid');
        if (!container) return;

        if (this.products.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-box-open"></i>
                    <h3>No Products Found</h3>
                    <p>Try adjusting your search or filters</p>
                </div>
            `;
            return;
        }

        container.innerHTML = this.products.map(product => this.createProductCard(product)).join('');
    }

    // Create product card HTML
    createProductCard(product) {
        const discountPercentage = product.compare_price && product.compare_price > product.price
            ? Math.round(((product.compare_price - product.price) / product.compare_price) * 100)
            : 0;

        const isInStock = product.stock_quantity > 0;
        const rating = product.average_rating || 0;
        const stars = this.generateStars(rating);

        return `
            <div class="product-card" data-product-id="${product.id}">
                <div class="product-image">
                    <img src="${product.primary_image || 'https://via.placeholder.com/280x200'}" 
                         alt="${product.name}" 
                         onerror="this.src='https://via.placeholder.com/280x200'">
                    ${discountPercentage > 0 ? `<div class="product-badge sale">${discountPercentage}% OFF</div>` : ''}
                    ${!isInStock ? '<div class="product-badge">Out of Stock</div>' : ''}
                    <div class="product-actions">
                        <button class="product-action-btn" onclick="productManager.toggleWishlist(${product.id})" 
                                title="Add to Wishlist">
                            <i class="fas fa-heart"></i>
                        </button>
                        <button class="product-action-btn" onclick="productManager.quickView(${product.id})" 
                                title="Quick View">
                            <i class="fas fa-eye"></i>
                        </button>
                    </div>
                </div>
                <div class="product-info">
                    <div class="product-category">${product.category_name || 'Uncategorized'}</div>
                    <h3 class="product-title">${product.name}</h3>
                    <div class="product-rating">
                        <div class="stars">${stars}</div>
                        <span class="rating-text">(${product.total_reviews || 0})</span>
                    </div>
                    <div class="product-price">
                        <span class="current-price">${APP_CONFIG.CURRENCY.SYMBOL}${product.price}</span>
                        ${product.compare_price && product.compare_price > product.price ? 
                            `<span class="original-price">${APP_CONFIG.CURRENCY.SYMBOL}${product.compare_price}</span>` : ''}
                        ${discountPercentage > 0 ? `<span class="discount">${discountPercentage}% OFF</span>` : ''}
                    </div>
                </div>
                <div class="product-footer">
                    <button class="add-to-cart-btn" 
                            onclick="cartManager.addToCart(${product.id})"
                            ${!isInStock ? 'disabled' : ''}>
                        ${!isInStock ? 'Out of Stock' : 'Add to Cart'}
                    </button>
                </div>
            </div>
        `;
    }

    // Generate star rating HTML
    generateStars(rating) {
        const fullStars = Math.floor(rating);
        const hasHalfStar = rating % 1 >= 0.5;
        const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0);

        let stars = '';
        
        // Full stars
        for (let i = 0; i < fullStars; i++) {
            stars += '<i class="fas fa-star star filled"></i>';
        }
        
        // Half star
        if (hasHalfStar) {
            stars += '<i class="fas fa-star-half-alt star filled"></i>';
        }
        
        // Empty stars
        for (let i = 0; i < emptyStars; i++) {
            stars += '<i class="far fa-star star"></i>';
        }
        
        return stars;
    }

    // Render pagination
    renderPagination() {
        const container = document.getElementById('productsPagination');
        if (!container) return;

        if (this.totalPages <= 1) {
            container.innerHTML = '';
            return;
        }

        let pagination = '';
        
        // Previous button
        pagination += `
            <button onclick="productManager.goToPage(${this.currentPage - 1})" 
                    ${this.currentPage <= 1 ? 'disabled' : ''}>
                <i class="fas fa-chevron-left"></i>
            </button>
        `;

        // Page numbers
        const startPage = Math.max(1, this.currentPage - 2);
        const endPage = Math.min(this.totalPages, this.currentPage + 2);

        if (startPage > 1) {
            pagination += `<button onclick="productManager.goToPage(1)">1</button>`;
            if (startPage > 2) {
                pagination += `<span>...</span>`;
            }
        }

        for (let i = startPage; i <= endPage; i++) {
            pagination += `
                <button onclick="productManager.goToPage(${i})" 
                        ${i === this.currentPage ? 'class="active"' : ''}>
                    ${i}
                </button>
            `;
        }

        if (endPage < this.totalPages) {
            if (endPage < this.totalPages - 1) {
                pagination += `<span>...</span>`;
            }
            pagination += `<button onclick="productManager.goToPage(${this.totalPages})">${this.totalPages}</button>`;
        }

        // Next button
        pagination += `
            <button onclick="productManager.goToPage(${this.currentPage + 1})" 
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
        this.loadProducts();
    }

    // Filter products by category
    filterProducts() {
        const categoryFilter = document.getElementById('categoryFilter');
        this.filters.category = categoryFilter ? categoryFilter.value : '';
        this.currentPage = 1;
        this.loadProducts();
    }

    // Sort products
    sortProducts() {
        const sortBy = document.getElementById('sortBy');
        this.filters.sort = sortBy ? sortBy.value : 'name';
        this.currentPage = 1;
        this.loadProducts();
    }

    // Search products
    searchProducts() {
        const searchInput = document.getElementById('searchInput');
        this.filters.search = searchInput ? searchInput.value : '';
        this.currentPage = 1;
        this.loadProducts();
    }

    // Toggle product in wishlist
    async toggleWishlist(productId) {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        try {
            // Check if already in wishlist
            const checkResponse = await WishlistAPI.checkWishlistItem(productId);
            const isInWishlist = checkResponse.data.is_in_wishlist;

            if (isInWishlist) {
                await WishlistAPI.removeFromWishlist(productId);
                showToast('Removed from wishlist', 'info');
            } else {
                await WishlistAPI.addToWishlist(productId);
                showToast(SUCCESS_MESSAGES.WISHLIST_ITEM_ADDED, 'success');
            }

            // Update wishlist count
            await wishlistManager.loadWishlistCount();
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Quick view product
    async quickView(productId) {
        try {
            showLoading();
            const response = await ProductAPI.getProduct(productId);
            
            if (response.success) {
                this.showProductModal(response.data);
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Show product details modal
    showProductModal(product) {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'productViewModal';
        
        const discountPercentage = product.compare_price && product.compare_price > product.price
            ? Math.round(((product.compare_price - product.price) / product.compare_price) * 100)
            : 0;

        const isInStock = product.stock_quantity > 0;
        const stars = this.generateStars(product.average_rating || 0);

        modal.innerHTML = `
            <div class="modal-content modal-large">
                <div class="modal-header">
                    <h3>${product.name}</h3>
                    <button class="close-btn" onclick="closeModal('productViewModal')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; align-items: start;">
                        <div>
                            <img src="${product.primary_image || 'https://via.placeholder.com/400x300'}" 
                                 alt="${product.name}" 
                                 style="width: 100%; border-radius: 8px;"
                                 onerror="this.src='https://via.placeholder.com/400x300'">
                        </div>
                        <div>
                            <div class="product-category" style="margin-bottom: 0.5rem;">
                                ${product.category_name || 'Uncategorized'}
                            </div>
                            <div class="product-rating" style="margin-bottom: 1rem;">
                                <div class="stars">${stars}</div>
                                <span class="rating-text">(${product.total_reviews || 0} reviews)</span>
                            </div>
                            <div class="product-price" style="margin-bottom: 1rem;">
                                <span class="current-price" style="font-size: 1.5rem;">
                                    ${APP_CONFIG.CURRENCY.SYMBOL}${product.price}
                                </span>
                                ${product.compare_price && product.compare_price > product.price ? 
                                    `<span class="original-price">${APP_CONFIG.CURRENCY.SYMBOL}${product.compare_price}</span>` : ''}
                                ${discountPercentage > 0 ? `<span class="discount">${discountPercentage}% OFF</span>` : ''}
                            </div>
                            <p style="margin-bottom: 1.5rem; color: var(--gray-700);">
                                ${product.description || 'No description available.'}
                            </p>
                            <div style="margin-bottom: 1.5rem;">
                                <strong>Stock: </strong>
                                <span style="color: ${isInStock ? 'var(--success-color)' : 'var(--danger-color)'};">
                                    ${isInStock ? `${product.stock_quantity} available` : 'Out of stock'}
                                </span>
                            </div>
                            <div style="display: flex; gap: 1rem;">
                                <button class="btn btn-primary" 
                                        onclick="cartManager.addToCart(${product.id}); closeModal('productViewModal');"
                                        ${!isInStock ? 'disabled' : ''}>
                                    ${!isInStock ? 'Out of Stock' : 'Add to Cart'}
                                </button>
                                <button class="btn btn-outline" 
                                        onclick="productManager.toggleWishlist(${product.id})">
                                    <i class="fas fa-heart"></i> Wishlist
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        showModal('productViewModal');
    }

    // Show add product modal
    showAddProduct() {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        const user = authManager.getCurrentUser();
        if (user.role !== 'admin' && user.role !== 'seller') {
            showToast('You do not have permission to add products', 'error');
            return;
        }

        document.getElementById('productModalTitle').textContent = 'Add Product';
        document.getElementById('productForm').reset();
        showModal('productModal');
    }

    // Handle product form submission
    async handleProductSubmit() {
        const form = document.getElementById('productForm');
        const formData = new FormData(form);

        const productData = {
            name: formData.get('name') || document.getElementById('productName').value,
            description: formData.get('description') || document.getElementById('productDescription').value,
            price: parseFloat(formData.get('price') || document.getElementById('productPrice').value),
            compare_price: parseFloat(formData.get('compare_price') || document.getElementById('productComparePrice').value) || null,
            stock_quantity: parseInt(formData.get('stock_quantity') || document.getElementById('productStock').value),
            category_id: parseInt(formData.get('category_id') || document.getElementById('productCategory').value)
        };

        // Validate required fields
        if (!productData.name || !productData.price || !productData.stock_quantity || !productData.category_id) {
            showToast('Please fill in all required fields', 'error');
            return;
        }

        try {
            showLoading();
            
            const response = await ProductAPI.createProduct(productData);
            
            if (response.success) {
                // Handle image upload if files selected
                const imageFiles = document.getElementById('productImages').files;
                if (imageFiles.length > 0) {
                    const imageFormData = new FormData();
                    Array.from(imageFiles).forEach(file => {
                        imageFormData.append('images', file);
                    });
                    
                    try {
                        await ProductAPI.uploadProductImages(response.data.id, imageFormData);
                    } catch (imageError) {
                        console.error('Image upload failed:', imageError);
                        showToast('Product created but image upload failed', 'warning');
                    }
                }

                showToast(SUCCESS_MESSAGES.PRODUCT_ADDED, 'success');
                closeModal('productModal');
                this.loadProducts();
                
                document.dispatchEvent(new CustomEvent(EVENTS.PRODUCT_ADDED, {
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
function filterProducts() {
    productManager.filterProducts();
}

function sortProducts() {
    productManager.sortProducts();
}

function searchProducts() {
    productManager.searchProducts();
}

function showAddProduct() {
    productManager.showAddProduct();
}

// Initialize product manager
const productManager = new ProductManager();
