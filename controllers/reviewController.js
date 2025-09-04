const pool = require('../config/database');
const Product = require('../models/Product');

// @desc    Create product review
// @route   POST /api/reviews
// @access  Private
const createReview = async (req, res, next) => {
  try {
    const { product_id, order_id, rating, title, comment } = req.body;

    // Check if product exists
    const product = await Product.findById(product_id);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Check if user has purchased this product (if order_id provided)
    if (order_id) {
      const [orderItems] = await pool.execute(
        `SELECT oi.* FROM order_items oi
         JOIN orders o ON oi.order_id = o.id
         WHERE o.id = ? AND o.user_id = ? AND oi.product_id = ? AND o.status = 'delivered'`,
        [order_id, req.user.id, product_id]
      );

      if (orderItems.length === 0) {
        return res.status(400).json({
          success: false,
          message: 'You can only review products you have purchased and received'
        });
      }
    }

    // Check if user has already reviewed this product for this order
    const [existingReviews] = await pool.execute(
      'SELECT * FROM reviews WHERE user_id = ? AND product_id = ? AND order_id = ?',
      [req.user.id, product_id, order_id]
    );

    if (existingReviews.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'You have already reviewed this product for this order'
      });
    }

    // Create review
    const [result] = await pool.execute(
      `INSERT INTO reviews (user_id, product_id, order_id, rating, title, comment, is_verified)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, product_id, order_id, rating, title, comment, order_id ? true : false]
    );

    // Update product rating
    await product.updateRating();

    // Get the created review with user details
    const [reviewRows] = await pool.execute(
      `SELECT r.*, u.first_name, u.last_name, u.profile_image
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: 'Review created successfully',
      data: { review: reviewRows[0] }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get product reviews
// @route   GET /api/reviews/product/:productId
// @access  Public
const getProductReviews = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const sortBy = req.query.sort || 'newest'; // newest, oldest, rating_high, rating_low, helpful

    // Check if product exists
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    let orderClause = 'r.created_at DESC';
    switch (sortBy) {
      case 'oldest':
        orderClause = 'r.created_at ASC';
        break;
      case 'rating_high':
        orderClause = 'r.rating DESC, r.created_at DESC';
        break;
      case 'rating_low':
        orderClause = 'r.rating ASC, r.created_at DESC';
        break;
      case 'helpful':
        orderClause = 'r.helpful_count DESC, r.created_at DESC';
        break;
      default:
        orderClause = 'r.created_at DESC';
    }

    // Get reviews with pagination
    const [reviews] = await pool.execute(
      `SELECT r.*, u.first_name, u.last_name, u.profile_image
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.product_id = ? AND r.is_approved = TRUE
       ORDER BY ${orderClause}
       LIMIT ? OFFSET ?`,
      [productId, limit, offset]
    );

    // Get total count
    const [countRows] = await pool.execute(
      'SELECT COUNT(*) as total FROM reviews WHERE product_id = ? AND is_approved = TRUE',
      [productId]
    );

    // Get rating distribution
    const [ratingDist] = await pool.execute(
      `SELECT rating, COUNT(*) as count
       FROM reviews
       WHERE product_id = ? AND is_approved = TRUE
       GROUP BY rating
       ORDER BY rating DESC`,
      [productId]
    );

    const total = countRows[0].total;

    res.status(200).json({
      success: true,
      data: {
        reviews,
        rating_distribution: ratingDist,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user's reviews
// @route   GET /api/reviews/user
// @access  Private
const getUserReviews = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;

    const [reviews] = await pool.execute(
      `SELECT r.*, p.name as product_name, p.slug as product_slug,
              pi.image_url as product_image
       FROM reviews r
       JOIN products p ON r.product_id = p.id
       LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
       WHERE r.user_id = ?
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`,
      [req.user.id, limit, offset]
    );

    // Get total count
    const [countRows] = await pool.execute(
      'SELECT COUNT(*) as total FROM reviews WHERE user_id = ?',
      [req.user.id]
    );

    const total = countRows[0].total;

    res.status(200).json({
      success: true,
      data: {
        reviews,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update review
// @route   PUT /api/reviews/:id
// @access  Private
const updateReview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { rating, title, comment } = req.body;

    // Check if review exists and belongs to user
    const [reviews] = await pool.execute(
      'SELECT * FROM reviews WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (reviews.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Review not found or not authorized to update'
      });
    }

    const review = reviews[0];

    // Update review
    await pool.execute(
      'UPDATE reviews SET rating = ?, title = ?, comment = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [rating, title, comment, id]
    );

    // Update product rating
    const product = await Product.findById(review.product_id);
    if (product) {
      await product.updateRating();
    }

    // Get updated review
    const [updatedReviews] = await pool.execute(
      `SELECT r.*, u.first_name, u.last_name, u.profile_image
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.id = ?`,
      [id]
    );

    res.status(200).json({
      success: true,
      message: 'Review updated successfully',
      data: { review: updatedReviews[0] }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete review
// @route   DELETE /api/reviews/:id
// @access  Private
const deleteReview = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if review exists and belongs to user (or user is admin)
    const [reviews] = await pool.execute(
      'SELECT * FROM reviews WHERE id = ?',
      [id]
    );

    if (reviews.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Review not found'
      });
    }

    const review = reviews[0];

    // Check authorization
    if (req.user.role !== 'admin' && review.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this review'
      });
    }

    // Delete review
    await pool.execute('DELETE FROM reviews WHERE id = ?', [id]);

    // Update product rating
    const product = await Product.findById(review.product_id);
    if (product) {
      await product.updateRating();
    }

    res.status(200).json({
      success: true,
      message: 'Review deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Mark review as helpful
// @route   POST /api/reviews/:id/helpful
// @access  Private
const markReviewHelpful = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Check if review exists
    const [reviews] = await pool.execute(
      'SELECT * FROM reviews WHERE id = ? AND is_approved = TRUE',
      [id]
    );

    if (reviews.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Review not found'
      });
    }

    // Check if user has already marked this review as helpful
    const [helpfulMarks] = await pool.execute(
      'SELECT * FROM review_helpful WHERE review_id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (helpfulMarks.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'You have already marked this review as helpful'
      });
    }

    // Add helpful mark (you'll need to create this table in migration)
    await pool.execute(
      'INSERT INTO review_helpful (review_id, user_id) VALUES (?, ?)',
      [id, req.user.id]
    );

    // Update helpful count
    await pool.execute(
      'UPDATE reviews SET helpful_count = helpful_count + 1 WHERE id = ?',
      [id]
    );

    res.status(200).json({
      success: true,
      message: 'Review marked as helpful'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all reviews (Admin only)
// @route   GET /api/reviews/admin/all
// @access  Private (Admin)
const getAllReviews = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const status = req.query.status; // approved, pending, all

    let whereClause = '1=1';
    let params = [];

    if (status === 'approved') {
      whereClause = 'r.is_approved = TRUE';
    } else if (status === 'pending') {
      whereClause = 'r.is_approved = FALSE';
    }

    const [reviews] = await pool.execute(
      `SELECT r.*, u.first_name, u.last_name, u.email,
              p.name as product_name, p.slug as product_slug
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       JOIN products p ON r.product_id = p.id
       WHERE ${whereClause}
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    // Get total count
    const [countRows] = await pool.execute(
      `SELECT COUNT(*) as total FROM reviews r WHERE ${whereClause}`,
      params
    );

    const total = countRows[0].total;

    res.status(200).json({
      success: true,
      data: {
        reviews,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Approve/Disapprove review (Admin only)
// @route   PUT /api/reviews/:id/approve
// @access  Private (Admin)
const approveReview = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { is_approved } = req.body;

    // Check if review exists
    const [reviews] = await pool.execute('SELECT * FROM reviews WHERE id = ?', [id]);

    if (reviews.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Review not found'
      });
    }

    // Update approval status
    await pool.execute(
      'UPDATE reviews SET is_approved = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [is_approved, id]
    );

    // Update product rating if approved
    if (is_approved) {
      const product = await Product.findById(reviews[0].product_id);
      if (product) {
        await product.updateRating();
      }
    }

    res.status(200).json({
      success: true,
      message: `Review ${is_approved ? 'approved' : 'disapproved'} successfully`
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get review statistics
// @route   GET /api/reviews/admin/statistics
// @access  Private (Admin)
const getReviewStatistics = async (req, res, next) => {
  try {
    // Get overall statistics
    const [stats] = await pool.execute(`
      SELECT 
        COUNT(*) as total_reviews,
        COUNT(CASE WHEN is_approved = TRUE THEN 1 END) as approved_reviews,
        COUNT(CASE WHEN is_approved = FALSE THEN 1 END) as pending_reviews,
        AVG(rating) as average_rating,
        COUNT(CASE WHEN is_verified = TRUE THEN 1 END) as verified_reviews
      FROM reviews
    `);

    // Get reviews by rating
    const [ratingStats] = await pool.execute(`
      SELECT rating, COUNT(*) as count
      FROM reviews
      WHERE is_approved = TRUE
      GROUP BY rating
      ORDER BY rating DESC
    `);

    // Get recent reviews
    const [recentReviews] = await pool.execute(`
      SELECT r.*, u.first_name, u.last_name, p.name as product_name
      FROM reviews r
      JOIN users u ON r.user_id = u.id
      JOIN products p ON r.product_id = p.id
      ORDER BY r.created_at DESC
      LIMIT 10
    `);

    res.status(200).json({
      success: true,
      data: {
        statistics: stats[0],
        rating_distribution: ratingStats,
        recent_reviews: recentReviews
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createReview,
  getProductReviews,
  getUserReviews,
  updateReview,
  deleteReview,
  markReviewHelpful,
  getAllReviews,
  approveReview,
  getReviewStatistics
};
