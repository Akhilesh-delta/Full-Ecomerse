const Order = require('../models/Order');
const Product = require('../models/Product');
const pool = require('../config/database');
const nodemailer = require('nodemailer');

// @desc    Create new order
// @route   POST /api/orders
// @access  Private
const createOrder = async (req, res, next) => {
  try {
    const {
      items, payment_method, shipping_address, billing_address,
      notes, coupon_code, tax_rate = 8
    } = req.body;

    // Validate cart items
    const validatedItems = [];
    let subtotal = 0;

    for (const item of items) {
      const product = await Product.findById(item.product_id);
      
      if (!product) {
        return res.status(400).json({
          success: false,
          message: `Product with ID ${item.product_id} not found`
        });
      }

      if (!product.is_active) {
        return res.status(400).json({
          success: false,
          message: `Product "${product.name}" is not available`
        });
      }

      if (!product.isInStock(item.quantity)) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for "${product.name}". Only ${product.stock_quantity} available`
        });
      }

      const itemTotal = product.price * item.quantity;
      subtotal += itemTotal;

      validatedItems.push({
        product_id: product.id,
        quantity: item.quantity,
        price: product.price,
        total: itemTotal
      });
    }

    // Calculate shipping (simplified - you might want more complex logic)
    const shippingAmount = subtotal > 50 ? 0 : 9.99;

    // Apply coupon if provided
    let discountAmount = 0;
    if (coupon_code) {
      const [coupons] = await pool.execute(
        `SELECT * FROM coupons 
         WHERE code = ? AND is_active = TRUE 
         AND (starts_at IS NULL OR starts_at <= NOW()) 
         AND (expires_at IS NULL OR expires_at >= NOW())
         AND (usage_limit IS NULL OR used_count < usage_limit)`,
        [coupon_code]
      );

      if (coupons.length > 0) {
        const coupon = coupons[0];
        
        if (!coupon.minimum_amount || subtotal >= coupon.minimum_amount) {
          if (coupon.type === 'percentage') {
            discountAmount = (subtotal * coupon.value) / 100;
          } else {
            discountAmount = coupon.value;
          }

          if (coupon.maximum_discount && discountAmount > coupon.maximum_discount) {
            discountAmount = coupon.maximum_discount;
          }

          discountAmount = Math.min(discountAmount, subtotal);

          // Update coupon usage
          await pool.execute(
            'UPDATE coupons SET used_count = used_count + 1 WHERE id = ?',
            [coupon.id]
          );
        }
      }
    }

    // Calculate totals
    const totals = Order.calculateTotals(
      validatedItems,
      shippingAmount,
      tax_rate,
      discountAmount
    );

    // Create order
    const order = await Order.create({
      user_id: req.user.id,
      payment_method,
      subtotal: totals.subtotal,
      tax_amount: totals.tax_amount,
      shipping_amount: totals.shipping_amount,
      discount_amount: totals.discount_amount,
      total_amount: totals.total_amount,
      shipping_address,
      billing_address,
      notes,
      items: validatedItems
    });

    // Clear user's cart
    await pool.execute('DELETE FROM cart_items WHERE user_id = ?', [req.user.id]);

    // Send order confirmation email
    try {
      await sendOrderConfirmationEmail(order, req.user);
    } catch (emailError) {
      console.error('Failed to send order confirmation email:', emailError);
    }

    res.status(201).json({
      success: true,
      message: 'Order created successfully',
      data: { order }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user's orders
// @route   GET /api/orders
// @access  Private
const getUserOrders = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    
    const filters = {
      user_id: req.user.id,
      status: req.query.status,
      payment_status: req.query.payment_status,
      date_from: req.query.date_from,
      date_to: req.query.date_to
    };

    // Remove undefined values
    Object.keys(filters).forEach(key => 
      filters[key] === undefined && delete filters[key]
    );

    const result = await Order.findAll(page, limit, filters);

    res.status(200).json({
      success: true,
      data: result.orders,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single order
// @route   GET /api/orders/:id
// @access  Private
const getOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check ownership (users can only view their own orders, admins can view all)
    if (req.user.role !== 'admin' && order.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this order'
      });
    }

    // Get order items
    const items = await order.getItems();

    res.status(200).json({
      success: true,
      data: {
        order,
        items
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get order by order number
// @route   GET /api/orders/number/:orderNumber
// @access  Private
const getOrderByNumber = async (req, res, next) => {
  try {
    const order = await Order.findByOrderNumber(req.params.orderNumber);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check ownership
    if (req.user.role !== 'admin' && order.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this order'
      });
    }

    // Get order items
    const items = await order.getItems();

    res.status(200).json({
      success: true,
      data: {
        order,
        items
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update order status
// @route   PUT /api/orders/:id/status
// @access  Private (Admin/Seller)
const updateOrderStatus = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    const { status, payment_status, notes } = req.body;

    // Check permissions
    if (req.user.role !== 'admin') {
      // Sellers can only update orders containing their products
      const items = await order.getItems();
      const sellerProducts = items.filter(item => item.seller_id === req.user.id);
      
      if (sellerProducts.length === 0) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to update this order'
        });
      }
    }

    const updatedOrder = await order.updateStatus(status, {
      payment_status,
      notes
    });

    // Send status update email
    try {
      await sendOrderStatusUpdateEmail(updatedOrder, req.user);
    } catch (emailError) {
      console.error('Failed to send status update email:', emailError);
    }

    res.status(200).json({
      success: true,
      message: 'Order status updated successfully',
      data: { order: updatedOrder }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel order
// @route   PUT /api/orders/:id/cancel
// @access  Private
const cancelOrder = async (req, res, next) => {
  try {
    const order = await Order.findById(req.params.id);
    
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Check ownership
    if (req.user.role !== 'admin' && order.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to cancel this order'
      });
    }

    const { reason } = req.body;
    const cancelledOrder = await order.cancel(reason);

    res.status(200).json({
      success: true,
      message: 'Order cancelled successfully',
      data: { order: cancelledOrder }
    });
  } catch (error) {
    if (error.message.includes('cannot be cancelled')) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    next(error);
  }
};

// @desc    Get all orders (Admin only)
// @route   GET /api/orders/admin/all
// @access  Private (Admin)
const getAllOrders = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    
    const filters = {
      status: req.query.status,
      payment_status: req.query.payment_status,
      date_from: req.query.date_from,
      date_to: req.query.date_to,
      search: req.query.search
    };

    // Remove undefined values
    Object.keys(filters).forEach(key => 
      filters[key] === undefined && delete filters[key]
    );

    const result = await Order.findAll(page, limit, filters);

    res.status(200).json({
      success: true,
      data: result.orders,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get order statistics
// @route   GET /api/orders/admin/statistics
// @access  Private (Admin)
const getOrderStatistics = async (req, res, next) => {
  try {
    const filters = {
      date_from: req.query.date_from,
      date_to: req.query.date_to
    };

    // Remove undefined values
    Object.keys(filters).forEach(key => 
      filters[key] === undefined && delete filters[key]
    );

    const statistics = await Order.getStatistics(filters);

    res.status(200).json({
      success: true,
      data: { statistics }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get seller's orders
// @route   GET /api/orders/seller/orders
// @access  Private (Seller)
const getSellerOrders = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    
    // Get orders containing seller's products
    const [rows] = await pool.execute(
      `SELECT DISTINCT o.*, u.first_name, u.last_name, u.email,
              COUNT(oi.id) as item_count
       FROM orders o
       JOIN users u ON o.user_id = u.id
       JOIN order_items oi ON o.id = oi.order_id
       JOIN products p ON oi.product_id = p.id
       WHERE p.seller_id = ?
       GROUP BY o.id
       ORDER BY o.created_at DESC
       LIMIT ? OFFSET ?`,
      [req.user.id, limit, (page - 1) * limit]
    );

    // Get total count
    const [countRows] = await pool.execute(
      `SELECT COUNT(DISTINCT o.id) as total
       FROM orders o
       JOIN order_items oi ON o.id = oi.order_id
       JOIN products p ON oi.product_id = p.id
       WHERE p.seller_id = ?`,
      [req.user.id]
    );

    const total = countRows[0].total;

    res.status(200).json({
      success: true,
      data: rows,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    next(error);
  }
};

// Helper function to send order confirmation email
const sendOrderConfirmationEmail = async (order, user) => {
  const transporter = nodemailer.createTransporter({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT,
    secure: false,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD
    }
  });

  const message = `
    <h1>Order Confirmation</h1>
    <p>Dear ${user.first_name} ${user.last_name},</p>
    <p>Thank you for your order! Your order has been received and is being processed.</p>
    <h2>Order Details</h2>
    <p><strong>Order Number:</strong> ${order.order_number}</p>
    <p><strong>Order Date:</strong> ${new Date(order.created_at).toLocaleDateString()}</p>
    <p><strong>Total Amount:</strong> $${order.total_amount}</p>
    <p><strong>Payment Method:</strong> ${order.payment_method}</p>
    <p>You can track your order status by logging into your account.</p>
    <p>Thank you for shopping with us!</p>
  `;

  await transporter.sendMail({
    from: `${process.env.FROM_NAME} <${process.env.EMAIL_USER}>`,
    to: user.email,
    subject: `Order Confirmation - ${order.order_number}`,
    html: message
  });
};

// Helper function to send order status update email
const sendOrderStatusUpdateEmail = async (order, updatedBy) => {
  const transporter = nodemailer.createTransporter({
    host: process.env.EMAIL_HOST,
    port: process.env.EMAIL_PORT,
    secure: false,
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASSWORD
    }
  });

  const statusMessages = {
    confirmed: 'Your order has been confirmed and is being prepared.',
    processing: 'Your order is currently being processed.',
    shipped: 'Your order has been shipped and is on its way to you.',
    delivered: 'Your order has been delivered successfully.',
    cancelled: 'Your order has been cancelled.',
    refunded: 'Your order has been refunded.'
  };

  const message = `
    <h1>Order Status Update</h1>
    <p>Your order status has been updated.</p>
    <h2>Order Details</h2>
    <p><strong>Order Number:</strong> ${order.order_number}</p>
    <p><strong>New Status:</strong> ${order.status.toUpperCase()}</p>
    <p><strong>Status Message:</strong> ${statusMessages[order.status] || 'Order status updated.'}</p>
    ${order.shipped_at ? `<p><strong>Shipped Date:</strong> ${new Date(order.shipped_at).toLocaleDateString()}</p>` : ''}
    ${order.delivered_at ? `<p><strong>Delivered Date:</strong> ${new Date(order.delivered_at).toLocaleDateString()}</p>` : ''}
    <p>You can view your order details by logging into your account.</p>
  `;

  // Get user email
  const [userRows] = await pool.execute('SELECT email FROM users WHERE id = ?', [order.user_id]);
  if (userRows.length > 0) {
    await transporter.sendMail({
      from: `${process.env.FROM_NAME} <${process.env.EMAIL_USER}>`,
      to: userRows[0].email,
      subject: `Order Status Update - ${order.order_number}`,
      html: message
    });
  }
};

module.exports = {
  createOrder,
  getUserOrders,
  getOrder,
  getOrderByNumber,
  updateOrderStatus,
  cancelOrder,
  getAllOrders,
  getOrderStatistics,
  getSellerOrders
};
