const pool = require('../config/database');
const Product = require('../models/Product');

// @desc    Get user's wishlist
// @route   GET /api/wishlist
// @access  Private
const getWishlist = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT w.*, p.name, p.slug, p.price, p.compare_price, p.stock_quantity, 
              p.is_active, p.average_rating, p.total_reviews,
              pi.image_url as product_image,
              c.name as category_name
       FROM wishlist_items w
       JOIN products p ON w.product_id = p.id
       LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE w.user_id = ?
       ORDER BY w.created_at DESC`,
      [req.user.id]
    );

    const wishlistItems = rows.map(item => ({
      ...item,
      is_in_stock: item.stock_quantity > 0,
      discount_percentage: item.compare_price && item.compare_price > item.price 
        ? Math.round(((item.compare_price - item.price) / item.compare_price) * 100)
        : null
    }));

    res.status(200).json({
      success: true,
      data: {
        items: wishlistItems,
        total_items: wishlistItems.length
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add item to wishlist
// @route   POST /api/wishlist
// @access  Private
const addToWishlist = async (req, res, next) => {
  try {
    const { product_id } = req.body;

    // Check if product exists and is active
    const product = await Product.findById(product_id);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    if (!product.is_active) {
      return res.status(400).json({
        success: false,
        message: 'Product is not available'
      });
    }

    // Check if item already exists in wishlist
    const [existingItems] = await pool.execute(
      'SELECT * FROM wishlist_items WHERE user_id = ? AND product_id = ?',
      [req.user.id, product_id]
    );

    if (existingItems.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Product is already in your wishlist'
      });
    }

    // Add item to wishlist
    await pool.execute(
      'INSERT INTO wishlist_items (user_id, product_id) VALUES (?, ?)',
      [req.user.id, product_id]
    );

    res.status(201).json({
      success: true,
      message: 'Product added to wishlist successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove item from wishlist
// @route   DELETE /api/wishlist/:productId
// @access  Private
const removeFromWishlist = async (req, res, next) => {
  try {
    const { productId } = req.params;

    const [result] = await pool.execute(
      'DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?',
      [req.user.id, productId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Item not found in wishlist'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Item removed from wishlist successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Clear entire wishlist
// @route   DELETE /api/wishlist
// @access  Private
const clearWishlist = async (req, res, next) => {
  try {
    await pool.execute(
      'DELETE FROM wishlist_items WHERE user_id = ?',
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      message: 'Wishlist cleared successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Check if product is in wishlist
// @route   GET /api/wishlist/check/:productId
// @access  Private
const checkWishlistItem = async (req, res, next) => {
  try {
    const { productId } = req.params;

    const [rows] = await pool.execute(
      'SELECT * FROM wishlist_items WHERE user_id = ? AND product_id = ?',
      [req.user.id, productId]
    );

    res.status(200).json({
      success: true,
      data: {
        is_in_wishlist: rows.length > 0
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get wishlist item count
// @route   GET /api/wishlist/count
// @access  Private
const getWishlistCount = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT COUNT(*) as total_items FROM wishlist_items WHERE user_id = ?',
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      data: {
        total_items: rows[0].total_items
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Move wishlist items to cart
// @route   POST /api/wishlist/move-to-cart
// @access  Private
const moveToCart = async (req, res, next) => {
  try {
    const { product_ids } = req.body; // Array of product IDs to move

    if (!product_ids || !Array.isArray(product_ids) || product_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Please provide product IDs to move to cart'
      });
    }

    const movedItems = [];
    const failedItems = [];

    for (const productId of product_ids) {
      try {
        // Check if item is in wishlist
        const [wishlistItems] = await pool.execute(
          'SELECT * FROM wishlist_items WHERE user_id = ? AND product_id = ?',
          [req.user.id, productId]
        );

        if (wishlistItems.length === 0) {
          failedItems.push({
            product_id: productId,
            reason: 'Item not found in wishlist'
          });
          continue;
        }

        // Check product availability
        const product = await Product.findById(productId);
        if (!product || !product.is_active) {
          failedItems.push({
            product_id: productId,
            reason: 'Product is not available'
          });
          continue;
        }

        if (!product.isInStock(1)) {
          failedItems.push({
            product_id: productId,
            reason: 'Product is out of stock'
          });
          continue;
        }

        // Check if item already exists in cart
        const [cartItems] = await pool.execute(
          'SELECT * FROM cart_items WHERE user_id = ? AND product_id = ?',
          [req.user.id, productId]
        );

        if (cartItems.length > 0) {
          // Update existing cart item quantity
          await pool.execute(
            'UPDATE cart_items SET quantity = quantity + 1, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND product_id = ?',
            [req.user.id, productId]
          );
        } else {
          // Add new item to cart
          await pool.execute(
            'INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, 1)',
            [req.user.id, productId]
          );
        }

        // Remove from wishlist
        await pool.execute(
          'DELETE FROM wishlist_items WHERE user_id = ? AND product_id = ?',
          [req.user.id, productId]
        );

        movedItems.push({
          product_id: productId,
          product_name: product.name
        });
      } catch (error) {
        failedItems.push({
          product_id: productId,
          reason: 'Failed to move item'
        });
      }
    }

    res.status(200).json({
      success: true,
      message: `${movedItems.length} item(s) moved to cart successfully`,
      data: {
        moved_items: movedItems,
        failed_items: failedItems,
        total_moved: movedItems.length,
        total_failed: failedItems.length
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get wishlist recommendations
// @route   GET /api/wishlist/recommendations
// @access  Private
const getWishlistRecommendations = async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 8;

    // Get user's wishlist categories
    const [wishlistCategories] = await pool.execute(
      `SELECT DISTINCT p.category_id
       FROM wishlist_items w
       JOIN products p ON w.product_id = p.id
       WHERE w.user_id = ?`,
      [req.user.id]
    );

    if (wishlistCategories.length === 0) {
      return res.status(200).json({
        success: true,
        data: {
          recommendations: [],
          message: 'Add items to your wishlist to get personalized recommendations'
        }
      });
    }

    const categoryIds = wishlistCategories.map(cat => cat.category_id);
    const placeholders = categoryIds.map(() => '?').join(',');

    // Get recommended products from same categories, excluding already wishlisted items
    const [recommendations] = await pool.execute(
      `SELECT p.*, pi.image_url as product_image, c.name as category_name
       FROM products p
       LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE p.category_id IN (${placeholders})
         AND p.is_active = TRUE
         AND p.id NOT IN (
           SELECT product_id FROM wishlist_items WHERE user_id = ?
         )
         AND p.id NOT IN (
           SELECT product_id FROM cart_items WHERE user_id = ?
         )
       ORDER BY p.average_rating DESC, p.total_sales DESC
       LIMIT ?`,
      [...categoryIds, req.user.id, req.user.id, limit]
    );

    res.status(200).json({
      success: true,
      data: {
        recommendations: recommendations.map(product => ({
          ...product,
          is_in_stock: product.stock_quantity > 0,
          discount_percentage: product.compare_price && product.compare_price > product.price 
            ? Math.round(((product.compare_price - product.price) / product.compare_price) * 100)
            : null
        }))
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Share wishlist
// @route   GET /api/wishlist/share
// @access  Private
const shareWishlist = async (req, res, next) => {
  try {
    // Generate a shareable token (you might want to store this in database)
    const crypto = require('crypto');
    const shareToken = crypto.randomBytes(32).toString('hex');
    
    // For now, we'll just return the current wishlist with a share token
    // In a full implementation, you'd store this token and create a public endpoint
    const [rows] = await pool.execute(
      `SELECT w.*, p.name, p.slug, p.price, p.compare_price, 
              pi.image_url as product_image, c.name as category_name
       FROM wishlist_items w
       JOIN products p ON w.product_id = p.id
       LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
       LEFT JOIN categories c ON p.category_id = c.id
       WHERE w.user_id = ? AND p.is_active = TRUE
       ORDER BY w.created_at DESC`,
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      data: {
        share_token: shareToken,
        share_url: `${req.protocol}://${req.get('host')}/api/wishlist/shared/${shareToken}`,
        wishlist: {
          owner: `${req.user.first_name} ${req.user.last_name}`,
          items: rows,
          total_items: rows.length
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  clearWishlist,
  checkWishlistItem,
  getWishlistCount,
  moveToCart,
  getWishlistRecommendations,
  shareWishlist
};
