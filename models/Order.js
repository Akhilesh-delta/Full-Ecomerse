const pool = require('../config/database');
const { v4: uuidv4 } = require('uuid');

class Order {
  constructor(data) {
    this.id = data.id;
    this.user_id = data.user_id;
    this.order_number = data.order_number;
    this.status = data.status;
    this.payment_status = data.payment_status;
    this.payment_method = data.payment_method;
    this.subtotal = data.subtotal;
    this.tax_amount = data.tax_amount;
    this.shipping_amount = data.shipping_amount;
    this.discount_amount = data.discount_amount;
    this.total_amount = data.total_amount;
    this.currency = data.currency;
    this.shipping_address = data.shipping_address;
    this.billing_address = data.billing_address;
    this.notes = data.notes;
    this.shipped_at = data.shipped_at;
    this.delivered_at = data.delivered_at;
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // Generate unique order number
  static generateOrderNumber() {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8).toUpperCase();
    return `ORD-${timestamp}-${random}`;
  }

  // Create new order
  static async create(orderData) {
    const {
      user_id, payment_method, subtotal, tax_amount = 0, shipping_amount = 0,
      discount_amount = 0, total_amount, currency = 'USD', shipping_address,
      billing_address, notes, items
    } = orderData;

    const order_number = this.generateOrderNumber();

    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();

      // Create order
      const [orderResult] = await connection.execute(
        `INSERT INTO orders (
          user_id, order_number, payment_method, subtotal, tax_amount,
          shipping_amount, discount_amount, total_amount, currency,
          shipping_address, billing_address, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user_id, order_number, payment_method, subtotal, tax_amount,
          shipping_amount, discount_amount, total_amount, currency,
          JSON.stringify(shipping_address), JSON.stringify(billing_address), notes
        ]
      );

      const orderId = orderResult.insertId;

      // Create order items
      for (const item of items) {
        await connection.execute(
          'INSERT INTO order_items (order_id, product_id, quantity, price, total) VALUES (?, ?, ?, ?, ?)',
          [orderId, item.product_id, item.quantity, item.price, item.total]
        );

        // Update product stock
        await connection.execute(
          'UPDATE products SET stock_quantity = stock_quantity - ?, total_sales = total_sales + ? WHERE id = ?',
          [item.quantity, item.quantity, item.product_id]
        );
      }

      await connection.commit();
      return this.findById(orderId);
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Find order by ID
  static async findById(id) {
    const [rows] = await pool.execute(
      `SELECT o.*, u.first_name, u.last_name, u.email
       FROM orders o
       JOIN users u ON o.user_id = u.id
       WHERE o.id = ?`,
      [id]
    );
    
    if (rows.length === 0) return null;
    
    const order = new Order(rows[0]);
    
    // Parse JSON fields
    if (order.shipping_address && typeof order.shipping_address === 'string') {
      order.shipping_address = JSON.parse(order.shipping_address);
    }
    if (order.billing_address && typeof order.billing_address === 'string') {
      order.billing_address = JSON.parse(order.billing_address);
    }
    
    return order;
  }

  // Find order by order number
  static async findByOrderNumber(orderNumber) {
    const [rows] = await pool.execute(
      `SELECT o.*, u.first_name, u.last_name, u.email
       FROM orders o
       JOIN users u ON o.user_id = u.id
       WHERE o.order_number = ?`,
      [orderNumber]
    );
    
    if (rows.length === 0) return null;
    
    const order = new Order(rows[0]);
    
    // Parse JSON fields
    if (order.shipping_address && typeof order.shipping_address === 'string') {
      order.shipping_address = JSON.parse(order.shipping_address);
    }
    if (order.billing_address && typeof order.billing_address === 'string') {
      order.billing_address = JSON.parse(order.billing_address);
    }
    
    return order;
  }

  // Get all orders with pagination and filters
  static async findAll(page = 1, limit = 10, filters = {}) {
    const offset = (page - 1) * limit;
    let query = `
      SELECT o.*, u.first_name, u.last_name, u.email,
             COUNT(oi.id) as item_count
      FROM orders o
      JOIN users u ON o.user_id = u.id
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE 1=1
    `;
    let params = [];

    if (filters.user_id) {
      query += ' AND o.user_id = ?';
      params.push(filters.user_id);
    }

    if (filters.status) {
      query += ' AND o.status = ?';
      params.push(filters.status);
    }

    if (filters.payment_status) {
      query += ' AND o.payment_status = ?';
      params.push(filters.payment_status);
    }

    if (filters.date_from) {
      query += ' AND DATE(o.created_at) >= ?';
      params.push(filters.date_from);
    }

    if (filters.date_to) {
      query += ' AND DATE(o.created_at) <= ?';
      params.push(filters.date_to);
    }

    if (filters.search) {
      query += ' AND (o.order_number LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ?)';
      const searchTerm = `%${filters.search}%`;
      params.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }

    query += ' GROUP BY o.id ORDER BY o.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [rows] = await pool.execute(query, params);
    const orders = rows.map(row => {
      const order = new Order(row);
      // Parse JSON fields
      if (order.shipping_address && typeof order.shipping_address === 'string') {
        order.shipping_address = JSON.parse(order.shipping_address);
      }
      if (order.billing_address && typeof order.billing_address === 'string') {
        order.billing_address = JSON.parse(order.billing_address);
      }
      return order;
    });

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM orders o JOIN users u ON o.user_id = u.id WHERE 1=1';
    let countParams = [];

    if (filters.user_id) {
      countQuery += ' AND o.user_id = ?';
      countParams.push(filters.user_id);
    }

    if (filters.status) {
      countQuery += ' AND o.status = ?';
      countParams.push(filters.status);
    }

    if (filters.payment_status) {
      countQuery += ' AND o.payment_status = ?';
      countParams.push(filters.payment_status);
    }

    if (filters.date_from) {
      countQuery += ' AND DATE(o.created_at) >= ?';
      countParams.push(filters.date_from);
    }

    if (filters.date_to) {
      countQuery += ' AND DATE(o.created_at) <= ?';
      countParams.push(filters.date_to);
    }

    if (filters.search) {
      countQuery += ' AND (o.order_number LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ?)';
      const searchTerm = `%${filters.search}%`;
      countParams.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }

    const [countRows] = await pool.execute(countQuery, countParams);
    const total = countRows[0].total;

    return {
      orders,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    };
  }

  // Update order status
  async updateStatus(status, additionalData = {}) {
    const validStatuses = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'];
    
    if (!validStatuses.includes(status)) {
      throw new Error('Invalid order status');
    }

    let updateFields = ['status = ?'];
    let updateValues = [status];

    // Set timestamps for specific statuses
    if (status === 'shipped' && !this.shipped_at) {
      updateFields.push('shipped_at = CURRENT_TIMESTAMP');
    }

    if (status === 'delivered' && !this.delivered_at) {
      updateFields.push('delivered_at = CURRENT_TIMESTAMP');
    }

    // Add any additional fields
    for (const [key, value] of Object.entries(additionalData)) {
      if (['payment_status', 'payment_method', 'notes'].includes(key)) {
        updateFields.push(`${key} = ?`);
        updateValues.push(value);
      }
    }

    updateFields.push('updated_at = CURRENT_TIMESTAMP');
    updateValues.push(this.id);

    await pool.execute(
      `UPDATE orders SET ${updateFields.join(', ')} WHERE id = ?`,
      updateValues
    );

    // Refresh order data
    const updatedOrder = await Order.findById(this.id);
    Object.assign(this, updatedOrder);
    return this;
  }

  // Get order items
  async getItems() {
    const [rows] = await pool.execute(
      `SELECT oi.*, p.name, p.slug, p.sku, pi.image_url
       FROM order_items oi
       JOIN products p ON oi.product_id = p.id
       LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
       WHERE oi.order_id = ?
       ORDER BY oi.id`,
      [this.id]
    );
    return rows;
  }

  // Cancel order
  async cancel(reason = '') {
    if (!['pending', 'confirmed'].includes(this.status)) {
      throw new Error('Order cannot be cancelled at this stage');
    }

    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();

      // Update order status
      await connection.execute(
        'UPDATE orders SET status = ?, notes = CONCAT(IFNULL(notes, ""), ?, ?), updated_at = CURRENT_TIMESTAMP WHERE id = ?',
        ['cancelled', reason ? '\nCancellation reason: ' : '', reason, this.id]
      );

      // Restore product stock
      const [items] = await connection.execute(
        'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
        [this.id]
      );

      for (const item of items) {
        await connection.execute(
          'UPDATE products SET stock_quantity = stock_quantity + ?, total_sales = total_sales - ? WHERE id = ?',
          [item.quantity, item.quantity, item.product_id]
        );
      }

      await connection.commit();
      
      // Refresh order data
      const updatedOrder = await Order.findById(this.id);
      Object.assign(this, updatedOrder);
      return this;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Calculate order totals
  static calculateTotals(items, shippingAmount = 0, taxRate = 0, discountAmount = 0) {
    const subtotal = items.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const taxAmount = subtotal * (taxRate / 100);
    const totalAmount = subtotal + taxAmount + shippingAmount - discountAmount;

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      tax_amount: Math.round(taxAmount * 100) / 100,
      shipping_amount: Math.round(shippingAmount * 100) / 100,
      discount_amount: Math.round(discountAmount * 100) / 100,
      total_amount: Math.round(totalAmount * 100) / 100
    };
  }

  // Get order statistics
  static async getStatistics(filters = {}) {
    let whereClause = 'WHERE 1=1';
    let params = [];

    if (filters.date_from) {
      whereClause += ' AND DATE(created_at) >= ?';
      params.push(filters.date_from);
    }

    if (filters.date_to) {
      whereClause += ' AND DATE(created_at) <= ?';
      params.push(filters.date_to);
    }

    const [rows] = await pool.execute(`
      SELECT 
        COUNT(*) as total_orders,
        SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END) as delivered_orders,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders,
        SUM(CASE WHEN payment_status = 'paid' THEN total_amount ELSE 0 END) as total_revenue,
        AVG(total_amount) as average_order_value
      FROM orders ${whereClause}
    `, params);

    return rows[0];
  }
}

module.exports = Order;
