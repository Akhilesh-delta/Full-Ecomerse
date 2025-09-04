// Reviews Management
class ReviewsManager {
    constructor() {
        this.reviews = [];
        this.currentPage = 1;
        this.totalPages = 1;
        this.currentProductId = null;
        this.filters = {
            rating: '',
            sort: 'newest'
        };
        this.init();
    }

    // Initialize reviews manager
    init() {
        this.setupEventListeners();
    }

    // Setup event listeners
    setupEventListeners() {
        // Listen for product view events
        document.addEventListener(EVENTS.PRODUCT_VIEWED, (event) => {
            this.currentProductId = event.detail.productId;
            this.loadProductReviews(event.detail.productId);
        });

        // Listen for auth events
        document.addEventListener(EVENTS.USER_LOGGED_IN, () => {
            this.updateReviewFormVisibility();
        });

        document.addEventListener(EVENTS.USER_LOGGED_OUT, () => {
            this.updateReviewFormVisibility();
        });
    }

    // Load reviews for a product
    async loadProductReviews(productId) {
        try {
            const params = {
                page: this.currentPage,
                limit: APP_CONFIG.PAGINATION.DEFAULT_LIMIT,
                rating: this.filters.rating,
                sort: this.filters.sort
            };

            const response = await ReviewAPI.getProductReviews(productId, params);
            
            if (response.success) {
                this.reviews = response.data.reviews || [];
                this.totalPages = response.data.pagination?.total_pages || 1;
                this.renderReviews();
                this.renderReviewStats(response.data.stats);
                this.renderPagination();
            }
        } catch (error) {
            console.error('Error loading reviews:', error);
        }
    }

    // Render reviews list
    renderReviews() {
        const container = document.getElementById('reviewsList');
        if (!container) return;

        if (this.reviews.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-star"></i>
                    <h4>No reviews yet</h4>
                    <p>Be the first to review this product!</p>
                </div>
            `;
            return;
        }

        container.innerHTML = this.reviews.map(review => this.createReviewHTML(review)).join('');
    }

    // Create review HTML
    createReviewHTML(review) {
        const reviewDate = new Date(review.created_at).toLocaleDateString();
        const isOwnReview = authManager.getCurrentUser()?.id === review.user_id;

        return `
            <div class="review-item" data-review-id="${review.id}">
                <div class="review-header">
                    <div class="review-user">
                        <img src="${review.user_avatar || 'https://via.placeholder.com/40'}" 
                             alt="${review.user_name}" 
                             class="review-avatar"
                             onerror="this.src='https://via.placeholder.com/40'">
                        <div>
                            <div class="review-name">${review.user_name}</div>
                            <div class="review-date">${reviewDate}</div>
                        </div>
                    </div>
                    <div class="review-rating">
                        ${this.renderStars(review.rating)}
                        <span class="rating-text">(${review.rating}/5)</span>
                    </div>
                </div>
                <div class="review-content">
                    <div class="review-title">${review.title || ''}</div>
                    <div class="review-text">${review.comment}</div>
                    ${review.images && review.images.length > 0 ? `
                        <div class="review-images">
                            ${review.images.map(image => `
                                <img src="${image}" alt="Review image" class="review-image" 
                                     onclick="showImageModal('${image}')">
                            `).join('')}
                        </div>
                    ` : ''}
                </div>
                <div class="review-actions">
                    <button class="review-action-btn ${review.user_helpful ? 'active' : ''}" 
                            onclick="reviewsManager.toggleHelpful(${review.id})">
                        <i class="fas fa-thumbs-up"></i>
                        Helpful (${review.helpful_count || 0})
                    </button>
                    ${isOwnReview ? `
                        <button class="review-action-btn" onclick="reviewsManager.editReview(${review.id})">
                            <i class="fas fa-edit"></i> Edit
                        </button>
                        <button class="review-action-btn delete" onclick="reviewsManager.deleteReview(${review.id})">
                            <i class="fas fa-trash"></i> Delete
                        </button>
                    ` : ''}
                </div>
            </div>
        `;
    }

    // Render star rating
    renderStars(rating, interactive = false, size = 'medium') {
        const stars = [];
        const fullStars = Math.floor(rating);
        const hasHalfStar = rating % 1 !== 0;

        for (let i = 1; i <= 5; i++) {
            let starClass = 'far fa-star';
            
            if (i <= fullStars) {
                starClass = 'fas fa-star';
            } else if (i === fullStars + 1 && hasHalfStar) {
                starClass = 'fas fa-star-half-alt';
            }

            if (interactive) {
                stars.push(`
                    <i class="${starClass} star-rating ${size}" 
                       data-rating="${i}" 
                       onclick="reviewsManager.setRating(${i})"
                       onmouseover="reviewsManager.hoverRating(${i})"
                       onmouseout="reviewsManager.resetRatingHover()"></i>
                `);
            } else {
                stars.push(`<i class="${starClass} star-rating ${size}"></i>`);
            }
        }

        return stars.join('');
    }

    // Render review statistics
    renderReviewStats(stats) {
        const container = document.getElementById('reviewStats');
        if (!container || !stats) return;

        const avgRating = stats.average_rating || 0;
        const totalReviews = stats.total_reviews || 0;

        container.innerHTML = `
            <div class="review-summary">
                <div class="average-rating">
                    <div class="rating-number">${avgRating.toFixed(1)}</div>
                    <div class="rating-stars">${this.renderStars(avgRating)}</div>
                    <div class="rating-count">${totalReviews} review${totalReviews !== 1 ? 's' : ''}</div>
                </div>
                <div class="rating-breakdown">
                    ${[5, 4, 3, 2, 1].map(rating => {
                        const count = stats.rating_breakdown?.[rating] || 0;
                        const percentage = totalReviews > 0 ? (count / totalReviews) * 100 : 0;
                        
                        return `
                            <div class="rating-bar">
                                <span class="rating-label">${rating} star</span>
                                <div class="progress-bar">
                                    <div class="progress-fill" style="width: ${percentage}%"></div>
                                </div>
                                <span class="rating-count">${count}</span>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    // Show review form
    showReviewForm(productId = null) {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        const targetProductId = productId || this.currentProductId;
        if (!targetProductId) {
            showToast('Please select a product to review', 'error');
            return;
        }

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'reviewModal';
        
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Write a Review</h3>
                    <button class="close-btn" onclick="closeModal('reviewModal')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <form id="reviewForm" onsubmit="reviewsManager.submitReview(event)">
                        <input type="hidden" id="reviewProductId" value="${targetProductId}">
                        
                        <div class="form-group">
                            <label>Rating *</label>
                            <div class="rating-input">
                                ${this.renderStars(0, true, 'large')}
                            </div>
                            <input type="hidden" id="reviewRating" required>
                        </div>
                        
                        <div class="form-group">
                            <label for="reviewTitle">Title</label>
                            <input type="text" id="reviewTitle" placeholder="Brief summary of your review">
                        </div>
                        
                        <div class="form-group">
                            <label for="reviewComment">Review *</label>
                            <textarea id="reviewComment" rows="4" 
                                      placeholder="Share your thoughts about this product..." 
                                      required></textarea>
                        </div>
                        
                        <div class="form-group">
                            <label for="reviewImages">Images (optional)</label>
                            <input type="file" id="reviewImages" multiple accept="image/*">
                            <small>Upload up to 5 images to showcase the product</small>
                        </div>
                        
                        <div class="form-actions">
                            <button type="button" class="btn btn-secondary" onclick="closeModal('reviewModal')">
                                Cancel
                            </button>
                            <button type="submit" class="btn btn-primary">
                                Submit Review
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        showModal('reviewModal');
    }

    // Set rating for review form
    setRating(rating) {
        document.getElementById('reviewRating').value = rating;
        this.updateRatingDisplay(rating);
    }

    // Hover rating effect
    hoverRating(rating) {
        this.updateRatingDisplay(rating);
    }

    // Reset rating hover
    resetRatingHover() {
        const currentRating = document.getElementById('reviewRating').value;
        this.updateRatingDisplay(currentRating || 0);
    }

    // Update rating display
    updateRatingDisplay(rating) {
        const stars = document.querySelectorAll('#reviewModal .star-rating');
        stars.forEach((star, index) => {
            const starRating = index + 1;
            if (starRating <= rating) {
                star.className = 'fas fa-star star-rating large active';
            } else {
                star.className = 'far fa-star star-rating large';
            }
        });
    }

    // Submit review
    async submitReview(event) {
        event.preventDefault();
        
        const form = event.target;
        const formData = new FormData();
        
        formData.append('product_id', document.getElementById('reviewProductId').value);
        formData.append('rating', document.getElementById('reviewRating').value);
        formData.append('title', document.getElementById('reviewTitle').value);
        formData.append('comment', document.getElementById('reviewComment').value);
        
        // Add images
        const imageFiles = document.getElementById('reviewImages').files;
        for (let i = 0; i < Math.min(imageFiles.length, 5); i++) {
            formData.append('images', imageFiles[i]);
        }

        try {
            showLoading();
            const response = await ReviewAPI.createReview(formData);
            
            if (response.success) {
                showToast(SUCCESS_MESSAGES.REVIEW_CREATED, 'success');
                closeModal('reviewModal');
                await this.loadProductReviews(this.currentProductId);
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Toggle helpful vote
    async toggleHelpful(reviewId) {
        if (!authManager.isAuthenticated()) {
            showAuth();
            return;
        }

        try {
            const response = await ReviewAPI.toggleHelpful(reviewId);
            
            if (response.success) {
                // Update the helpful count in UI
                const reviewElement = document.querySelector(`[data-review-id="${reviewId}"]`);
                if (reviewElement) {
                    const helpfulBtn = reviewElement.querySelector('.review-action-btn');
                    const isHelpful = response.data.is_helpful;
                    const count = response.data.helpful_count;
                    
                    helpfulBtn.classList.toggle('active', isHelpful);
                    helpfulBtn.innerHTML = `<i class="fas fa-thumbs-up"></i> Helpful (${count})`;
                }
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Edit review
    async editReview(reviewId) {
        try {
            const response = await ReviewAPI.getReview(reviewId);
            
            if (response.success) {
                const review = response.data;
                this.showEditReviewForm(review);
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        }
    }

    // Show edit review form
    showEditReviewForm(review) {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'editReviewModal';
        
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Edit Review</h3>
                    <button class="close-btn" onclick="closeModal('editReviewModal')">
                        <i class="fas fa-times"></i>
                    </button>
                </div>
                <div class="modal-body">
                    <form id="editReviewForm" onsubmit="reviewsManager.updateReview(event, ${review.id})">
                        <div class="form-group">
                            <label>Rating *</label>
                            <div class="rating-input">
                                ${this.renderStars(review.rating, true, 'large')}
                            </div>
                            <input type="hidden" id="editReviewRating" value="${review.rating}" required>
                        </div>
                        
                        <div class="form-group">
                            <label for="editReviewTitle">Title</label>
                            <input type="text" id="editReviewTitle" value="${review.title || ''}" 
                                   placeholder="Brief summary of your review">
                        </div>
                        
                        <div class="form-group">
                            <label for="editReviewComment">Review *</label>
                            <textarea id="editReviewComment" rows="4" required>${review.comment}</textarea>
                        </div>
                        
                        <div class="form-actions">
                            <button type="button" class="btn btn-secondary" onclick="closeModal('editReviewModal')">
                                Cancel
                            </button>
                            <button type="submit" class="btn btn-primary">
                                Update Review
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        showModal('editReviewModal');
        
        // Set initial rating display
        this.updateEditRatingDisplay(review.rating);
    }

    // Update edit rating display
    updateEditRatingDisplay(rating) {
        const stars = document.querySelectorAll('#editReviewModal .star-rating');
        stars.forEach((star, index) => {
            const starRating = index + 1;
            if (starRating <= rating) {
                star.className = 'fas fa-star star-rating large active';
            } else {
                star.className = 'far fa-star star-rating large';
            }
        });
    }

    // Update review
    async updateReview(event, reviewId) {
        event.preventDefault();
        
        const reviewData = {
            rating: document.getElementById('editReviewRating').value,
            title: document.getElementById('editReviewTitle').value,
            comment: document.getElementById('editReviewComment').value
        };

        try {
            showLoading();
            const response = await ReviewAPI.updateReview(reviewId, reviewData);
            
            if (response.success) {
                showToast(SUCCESS_MESSAGES.REVIEW_UPDATED, 'success');
                closeModal('editReviewModal');
                await this.loadProductReviews(this.currentProductId);
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Delete review
    async deleteReview(reviewId) {
        if (!confirm('Are you sure you want to delete this review?')) {
            return;
        }

        try {
            showLoading();
            const response = await ReviewAPI.deleteReview(reviewId);
            
            if (response.success) {
                showToast(SUCCESS_MESSAGES.REVIEW_DELETED, 'success');
                await this.loadProductReviews(this.currentProductId);
            }
        } catch (error) {
            showToast(ApiUtils.formatError(error), 'error');
        } finally {
            hideLoading();
        }
    }

    // Filter reviews
    filterReviews() {
        const ratingFilter = document.getElementById('reviewRatingFilter');
        const sortFilter = document.getElementById('reviewSortFilter');
        
        this.filters.rating = ratingFilter ? ratingFilter.value : '';
        this.filters.sort = sortFilter ? sortFilter.value : 'newest';
        this.currentPage = 1;
        
        this.loadProductReviews(this.currentProductId);
    }

    // Update review form visibility
    updateReviewFormVisibility() {
        const reviewFormBtn = document.getElementById('writeReviewBtn');
        if (reviewFormBtn) {
            reviewFormBtn.style.display = authManager.isAuthenticated() ? 'block' : 'none';
        }
    }

    // Render pagination
    renderPagination() {
        const container = document.getElementById('reviewsPagination');
        if (!container) return;

        if (this.totalPages <= 1) {
            container.innerHTML = '';
            return;
        }

        let pagination = '';
        
        // Previous button
        pagination += `
            <button onclick="reviewsManager.goToPage(${this.currentPage - 1})" 
                    ${this.currentPage <= 1 ? 'disabled' : ''}>
                <i class="fas fa-chevron-left"></i>
            </button>
        `;

        // Page numbers
        const startPage = Math.max(1, this.currentPage - 2);
        const endPage = Math.min(this.totalPages, this.currentPage + 2);

        for (let i = startPage; i <= endPage; i++) {
            pagination += `
                <button onclick="reviewsManager.goToPage(${i})" 
                        ${i === this.currentPage ? 'class="active"' : ''}>
                    ${i}
                </button>
            `;
        }

        // Next button
        pagination += `
            <button onclick="reviewsManager.goToPage(${this.currentPage + 1})" 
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
        this.loadProductReviews(this.currentProductId);
    }
}

// Global functions for HTML onclick handlers
function showReviewForm(productId) {
    reviewsManager.showReviewForm(productId);
}

function filterReviews() {
    reviewsManager.filterReviews();
}

function showImageModal(imageUrl) {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'imageModal';
    
    modal.innerHTML = `
        <div class="modal-content modal-image">
            <button class="close-btn" onclick="closeModal('imageModal')">
                <i class="fas fa-times"></i>
            </button>
            <img src="${imageUrl}" alt="Review image" style="max-width: 100%; max-height: 80vh; object-fit: contain;">
        </div>
    `;

    document.body.appendChild(modal);
    showModal('imageModal');
}

// Initialize reviews manager
const reviewsManager = new ReviewsManager();
