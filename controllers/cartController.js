const pool = require('../config/database');
const Product = require('../models/Product');

// @desc    Get user's cart
// @route   GET /api/cart
// @access  Private
const getCart = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT ci.*, p.name, p.slug, p.price, p.stock_quantity, p.is_active,
              pi.image_url as product_image,
              (ci.quantity * p.price) as item_total
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
       WHERE ci.user_id = ?
       ORDER BY ci.created_at DESC`,
      [req.user.id]
    );

    const cartItems = rows;
    const cartTotal = cartItems.reduce((total, item) => total + parseFloat(item.item_total), 0);
    const totalItems = cartItems.reduce((total, item) => total + item.quantity, 0);

    res.status(200).json({
      success: true,
      data: {
        items: cartItems,
        summary: {
          total_items: totalItems,
          subtotal: Math.round(cartTotal * 100) / 100,
          estimated_tax: Math.round(cartTotal * 0.08 * 100) / 100, // 8% tax estimate
          estimated_total: Math.round(cartTotal * 1.08 * 100) / 100
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add item to cart
// @route   POST /api/cart/items
// @access  Private
const addToCart = async (req, res, next) => {
  try {
    const { product_id, quantity = 1 } = req.body;

    // Validate product exists and is active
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

    // Check stock availability
    if (!product.isInStock(quantity)) {
      return res.status(400).json({
        success: false,
        message: `Only ${product.stock_quantity} items available in stock`
      });
    }

    // Check if item already exists in cart
    const [existingItems] = await pool.execute(
      'SELECT * FROM cart_items WHERE user_id = ? AND product_id = ?',
      [req.user.id, product_id]
    );

    if (existingItems.length > 0) {
      // Update existing item quantity
      const newQuantity = existingItems[0].quantity + quantity;
      
      // Check stock for new quantity
      if (!product.isInStock(newQuantity)) {
        return res.status(400).json({
          success: false,
          message: `Cannot add ${quantity} more items. Only ${product.stock_quantity - existingItems[0].quantity} more available`
        });
      }

      await pool.execute(
        'UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND product_id = ?',
        [newQuantity, req.user.id, product_id]
      );
    } else {
      // Add new item to cart
      await pool.execute(
        'INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)',
        [req.user.id, product_id, quantity]
      );
    }

    res.status(201).json({
      success: true,
      message: 'Item added to cart successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update cart item quantity
// @route   PUT /api/cart/items/:productId
// @access  Private
const updateCartItem = async (req, res, next) => {
  try {
    const { productId } = req.params;
    const { quantity } = req.body;

    if (!quantity || quantity < 1) {
      return res.status(400).json({
        success: false,
        message: 'Quantity must be at least 1'
      });
    }

    // Check if item exists in cart
    const [cartItems] = await pool.execute(
      'SELECT * FROM cart_items WHERE user_id = ? AND product_id = ?',
      [req.user.id, productId]
    );

    if (cartItems.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'Item not found in cart'
      });
    }

    // Validate product and stock
    const product = await Product.findById(productId);
    if (!product || !product.is_active) {
      return res.status(400).json({
        success: false,
        message: 'Product is not available'
      });
    }

    if (!product.isInStock(quantity)) {
      return res.status(400).json({
        success: false,
        message: `Only ${product.stock_quantity} items available in stock`
      });
    }

    // Update quantity
    await pool.execute(
      'UPDATE cart_items SET quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ? AND product_id = ?',
      [quantity, req.user.id, productId]
    );

    res.status(200).json({
      success: true,
      message: 'Cart item updated successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove item from cart
// @route   DELETE /api/cart/items/:productId
// @access  Private
const removeFromCart = async (req, res, next) => {
  try {
    const { productId } = req.params;

    const [result] = await pool.execute(
      'DELETE FROM cart_items WHERE user_id = ? AND product_id = ?',
      [req.user.id, productId]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Item not found in cart'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Item removed from cart successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Clear entire cart
// @route   DELETE /api/cart
// @access  Private
const clearCart = async (req, res, next) => {
  try {
    await pool.execute(
      'DELETE FROM cart_items WHERE user_id = ?',
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      message: 'Cart cleared successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get cart item count
// @route   GET /api/cart/count
// @access  Private
const getCartCount = async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      'SELECT SUM(quantity) as total_items FROM cart_items WHERE user_id = ?',
      [req.user.id]
    );

    const totalItems = rows[0].total_items || 0;

    res.status(200).json({
      success: true,
      data: {
        total_items: parseInt(totalItems)
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Validate cart items (check availability and prices)
// @route   POST /api/cart/validate
// @access  Private
const validateCart = async (req, res, next) => {
  try {
    const [cartItems] = await pool.execute(
      `SELECT ci.*, p.name, p.price, p.stock_quantity, p.is_active
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       WHERE ci.user_id = ?`,
      [req.user.id]
    );

    const validationResults = [];
    let hasErrors = false;

    for (const item of cartItems) {
      const validation = {
        product_id: item.product_id,
        name: item.name,
        quantity: item.quantity,
        current_price: item.price,
        is_valid: true,
        errors: []
      };

      // Check if product is active
      if (!item.is_active) {
        validation.is_valid = false;
        validation.errors.push('Product is no longer available');
        hasErrors = true;
      }

      // Check stock availability
      if (item.quantity > item.stock_quantity) {
        validation.is_valid = false;
        validation.errors.push(`Only ${item.stock_quantity} items available in stock`);
        hasErrors = true;
      }

      // Check if product is out of stock
      if (item.stock_quantity === 0) {
        validation.is_valid = false;
        validation.errors.push('Product is out of stock');
        hasErrors = true;
      }

      validationResults.push(validation);
    }

    res.status(200).json({
      success: true,
      data: {
        is_valid: !hasErrors,
        items: validationResults,
        total_items: cartItems.length
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Apply coupon to cart
// @route   POST /api/cart/coupon
// @access  Private
const applyCoupon = async (req, res, next) => {
  try {
    const { coupon_code } = req.body;

    // Get coupon details
    const [coupons] = await pool.execute(
      `SELECT * FROM coupons 
       WHERE code = ? AND is_active = TRUE 
       AND (starts_at IS NULL OR starts_at <= NOW()) 
       AND (expires_at IS NULL OR expires_at >= NOW())
       AND (usage_limit IS NULL OR used_count < usage_limit)`,
      [coupon_code]
    );

    if (coupons.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid or expired coupon code'
      });
    }

    const coupon = coupons[0];

    // Get cart total
    const [cartRows] = await pool.execute(
      `SELECT SUM(ci.quantity * p.price) as cart_total
       FROM cart_items ci
       JOIN products p ON ci.product_id = p.id
       WHERE ci.user_id = ? AND p.is_active = TRUE`,
      [req.user.id]
    );

    const cartTotal = parseFloat(cartRows[0].cart_total) || 0;

    // Check minimum amount requirement
    if (coupon.minimum_amount && cartTotal < coupon.minimum_amount) {
      return res.status(400).json({
        success: false,
        message: `Minimum order amount of $${coupon.minimum_amount} required for this coupon`
      });
    }

    // Calculate discount
    let discountAmount = 0;
    if (coupon.type === 'percentage') {
      discountAmount = (cartTotal * coupon.value) / 100;
    } else {
      discountAmount = coupon.value;
    }

    // Apply maximum discount limit
    if (coupon.maximum_discount && discountAmount > coupon.maximum_discount) {
      discountAmount = coupon.maximum_discount;
    }

    // Ensure discount doesn't exceed cart total
    discountAmount = Math.min(discountAmount, cartTotal);

    res.status(200).json({
      success: true,
      message: 'Coupon applied successfully',
      data: {
        coupon: {
          code: coupon.code,
          type: coupon.type,
          value: coupon.value,
          discount_amount: Math.round(discountAmount * 100) / 100
        },
        cart_summary: {
          subtotal: Math.round(cartTotal * 100) / 100,
          discount: Math.round(discountAmount * 100) / 100,
          total: Math.round((cartTotal - discountAmount) * 100) / 100
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
  getCartCount,
  validateCart,
  applyCoupon
};
