const pool = require('../config/database');
const User = require('../models/User');
const Product = require('../models/Product');
const Order = require('../models/Order');

// @desc    Get admin dashboard statistics
// @route   GET /api/admin/dashboard
// @access  Private/Admin
const getDashboardStats = async (req, res, next) => {
  try {
    // Get date ranges
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const lastWeek = new Date(today);
    lastWeek.setDate(lastWeek.getDate() - 7);
    const lastMonth = new Date(today);
    lastMonth.setMonth(lastMonth.getMonth() - 1);

    // Total counts
    const [totalUsers] = await pool.execute('SELECT COUNT(*) as count FROM users WHERE role != "admin"');
    const [totalProducts] = await pool.execute('SELECT COUNT(*) as count FROM products');
    const [totalOrders] = await pool.execute('SELECT COUNT(*) as count FROM orders');
    const [totalRevenue] = await pool.execute('SELECT SUM(total_amount) as total FROM orders WHERE status = "delivered"');

    // Today's stats
    const [todayUsers] = await pool.execute('SELECT COUNT(*) as count FROM users WHERE DATE(created_at) = CURDATE()');
    const [todayOrders] = await pool.execute('SELECT COUNT(*) as count FROM orders WHERE DATE(created_at) = CURDATE()');
    const [todayRevenue] = await pool.execute('SELECT SUM(total_amount) as total FROM orders WHERE DATE(created_at) = CURDATE() AND status = "delivered"');

    // This week's stats
    const [weekOrders] = await pool.execute('SELECT COUNT(*) as count FROM orders WHERE created_at >= ?', [lastWeek]);
    const [weekRevenue] = await pool.execute('SELECT SUM(total_amount) as total FROM orders WHERE created_at >= ? AND status = "delivered"', [lastWeek]);

    // Order status distribution
    const [orderStatuses] = await pool.execute(`
      SELECT status, COUNT(*) as count 
      FROM orders 
      GROUP BY status
    `);

    // Top selling products
    const [topProducts] = await pool.execute(`
      SELECT p.id, p.name, p.price, SUM(oi.quantity) as total_sold, 
             SUM(oi.quantity * oi.price) as revenue
      FROM products p
      JOIN order_items oi ON p.id = oi.product_id
      JOIN orders o ON oi.order_id = o.id
      WHERE o.status = 'delivered'
      GROUP BY p.id
      ORDER BY total_sold DESC
      LIMIT 10
    `);

    // Recent orders
    const [recentOrders] = await pool.execute(`
      SELECT o.*, u.first_name, u.last_name, u.email
      FROM orders o
      JOIN users u ON o.user_id = u.id
      ORDER BY o.created_at DESC
      LIMIT 10
    `);

    // Monthly revenue chart data
    const [monthlyRevenue] = await pool.execute(`
      SELECT 
        DATE_FORMAT(created_at, '%Y-%m') as month,
        SUM(total_amount) as revenue,
        COUNT(*) as orders
      FROM orders 
      WHERE status = 'delivered' AND created_at >= DATE_SUB(NOW(), INTERVAL 12 MONTH)
      GROUP BY DATE_FORMAT(created_at, '%Y-%m')
      ORDER BY month
    `);

    // User registration trends
    const [userTrends] = await pool.execute(`
      SELECT 
        DATE_FORMAT(created_at, '%Y-%m-%d') as date,
        COUNT(*) as registrations
      FROM users 
      WHERE created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)
      GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
      ORDER BY date
    `);

    res.status(200).json({
      success: true,
      data: {
        overview: {
          total_users: totalUsers[0].count,
          total_products: totalProducts[0].count,
          total_orders: totalOrders[0].count,
          total_revenue: totalRevenue[0].total || 0,
          today_users: todayUsers[0].count,
          today_orders: todayOrders[0].count,
          today_revenue: todayRevenue[0].total || 0,
          week_orders: weekOrders[0].count,
          week_revenue: weekRevenue[0].total || 0
        },
        order_statuses: orderStatuses,
        top_products: topProducts,
        recent_orders: recentOrders,
        monthly_revenue: monthlyRevenue,
        user_trends: userTrends
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all users with pagination and filters
// @route   GET /api/admin/users
// @access  Private/Admin
const getAllUsers = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const search = req.query.search || '';
    const role = req.query.role || '';
    const status = req.query.status || '';

    let whereClause = 'WHERE role != "admin"';
    const queryParams = [];

    if (search) {
      whereClause += ' AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ?)';
      queryParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    if (role) {
      whereClause += ' AND role = ?';
      queryParams.push(role);
    }

    if (status) {
      whereClause += ' AND is_active = ?';
      queryParams.push(status === 'active' ? 1 : 0);
    }

    const [users] = await pool.execute(
      `SELECT id, first_name, last_name, email, role, is_active, is_verified, 
              profile_image, phone, created_at, last_login
       FROM users ${whereClause}
       ORDER BY created_at DESC
       LIMIT ? OFFSET ?`,
      [...queryParams, limit, offset]
    );

    const [totalCount] = await pool.execute(
      `SELECT COUNT(*) as total FROM users ${whereClause}`,
      queryParams
    );

    res.status(200).json({
      success: true,
      data: {
        users,
        pagination: {
          current_page: page,
          per_page: limit,
          total: totalCount[0].total,
          total_pages: Math.ceil(totalCount[0].total / limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update user status
// @route   PUT /api/admin/users/:id/status
// @access  Private/Admin
const updateUserStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (user.role === 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Cannot modify admin users'
      });
    }

    await pool.execute(
      'UPDATE users SET is_active = ? WHERE id = ?',
      [is_active, id]
    );

    res.status(200).json({
      success: true,
      message: `User ${is_active ? 'activated' : 'deactivated'} successfully`
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all products with admin details
// @route   GET /api/admin/products
// @access  Private/Admin
const getAllProducts = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const search = req.query.search || '';
    const category = req.query.category || '';
    const status = req.query.status || '';

    let whereClause = 'WHERE 1=1';
    const queryParams = [];

    if (search) {
      whereClause += ' AND (p.name LIKE ? OR p.description LIKE ?)';
      queryParams.push(`%${search}%`, `%${search}%`);
    }

    if (category) {
      whereClause += ' AND p.category_id = ?';
      queryParams.push(category);
    }

    if (status) {
      whereClause += ' AND p.is_active = ?';
      queryParams.push(status === 'active' ? 1 : 0);
    }

    const [products] = await pool.execute(
      `SELECT p.*, c.name as category_name, u.first_name, u.last_name,
              pi.image_url as primary_image
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN users u ON p.seller_id = u.id
       LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
       ${whereClause}
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [...queryParams, limit, offset]
    );

    const [totalCount] = await pool.execute(
      `SELECT COUNT(*) as total FROM products p ${whereClause}`,
      queryParams
    );

    res.status(200).json({
      success: true,
      data: {
        products,
        pagination: {
          current_page: page,
          per_page: limit,
          total: totalCount[0].total,
          total_pages: Math.ceil(totalCount[0].total / limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update product status
// @route   PUT /api/admin/products/:id/status
// @access  Private/Admin
const updateProductStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { is_active } = req.body;

    const product = await Product.findById(id);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    await pool.execute(
      'UPDATE products SET is_active = ? WHERE id = ?',
      [is_active, id]
    );

    res.status(200).json({
      success: true,
      message: `Product ${is_active ? 'activated' : 'deactivated'} successfully`
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all orders with admin details
// @route   GET /api/admin/orders
// @access  Private/Admin
const getAllOrders = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const offset = (page - 1) * limit;
    const status = req.query.status || '';
    const search = req.query.search || '';

    let whereClause = 'WHERE 1=1';
    const queryParams = [];

    if (status) {
      whereClause += ' AND o.status = ?';
      queryParams.push(status);
    }

    if (search) {
      whereClause += ' AND (o.order_number LIKE ? OR u.email LIKE ? OR u.first_name LIKE ?)';
      queryParams.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const [orders] = await pool.execute(
      `SELECT o.*, u.first_name, u.last_name, u.email,
              COUNT(oi.id) as total_items
       FROM orders o
       JOIN users u ON o.user_id = u.id
       LEFT JOIN order_items oi ON o.id = oi.order_id
       ${whereClause}
       GROUP BY o.id
       ORDER BY o.created_at DESC
       LIMIT ? OFFSET ?`,
      [...queryParams, limit, offset]
    );

    const [totalCount] = await pool.execute(
      `SELECT COUNT(DISTINCT o.id) as total FROM orders o
       JOIN users u ON o.user_id = u.id ${whereClause}`,
      queryParams
    );

    res.status(200).json({
      success: true,
      data: {
        orders,
        pagination: {
          current_page: page,
          per_page: limit,
          total: totalCount[0].total,
          total_pages: Math.ceil(totalCount[0].total / limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update order status
// @route   PUT /api/admin/orders/:id/status
// @access  Private/Admin
const updateOrderStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    const order = await Order.findById(id);
    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    await Order.updateStatus(id, status);

    res.status(200).json({
      success: true,
      message: 'Order status updated successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get system analytics
// @route   GET /api/admin/analytics
// @access  Private/Admin
const getAnalytics = async (req, res, next) => {
  try {
    const { period = '30d' } = req.query;
    
    let dateFilter = '';
    switch (period) {
      case '7d':
        dateFilter = 'DATE_SUB(NOW(), INTERVAL 7 DAY)';
        break;
      case '30d':
        dateFilter = 'DATE_SUB(NOW(), INTERVAL 30 DAY)';
        break;
      case '90d':
        dateFilter = 'DATE_SUB(NOW(), INTERVAL 90 DAY)';
        break;
      case '1y':
        dateFilter = 'DATE_SUB(NOW(), INTERVAL 1 YEAR)';
        break;
      default:
        dateFilter = 'DATE_SUB(NOW(), INTERVAL 30 DAY)';
    }

    // Revenue analytics
    const [revenueData] = await pool.execute(`
      SELECT 
        DATE_FORMAT(created_at, '%Y-%m-%d') as date,
        SUM(total_amount) as revenue,
        COUNT(*) as orders
      FROM orders 
      WHERE status = 'delivered' AND created_at >= ${dateFilter}
      GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
      ORDER BY date
    `);

    // Product performance
    const [productPerformance] = await pool.execute(`
      SELECT 
        p.name,
        SUM(oi.quantity) as units_sold,
        SUM(oi.quantity * oi.price) as revenue
      FROM products p
      JOIN order_items oi ON p.id = oi.product_id
      JOIN orders o ON oi.order_id = o.id
      WHERE o.status = 'delivered' AND o.created_at >= ${dateFilter}
      GROUP BY p.id
      ORDER BY revenue DESC
      LIMIT 10
    `);

    // Category performance
    const [categoryPerformance] = await pool.execute(`
      SELECT 
        c.name,
        SUM(oi.quantity) as units_sold,
        SUM(oi.quantity * oi.price) as revenue
      FROM categories c
      JOIN products p ON c.id = p.category_id
      JOIN order_items oi ON p.id = oi.product_id
      JOIN orders o ON oi.order_id = o.id
      WHERE o.status = 'delivered' AND o.created_at >= ${dateFilter}
      GROUP BY c.id
      ORDER BY revenue DESC
    `);

    // Customer analytics
    const [customerData] = await pool.execute(`
      SELECT 
        COUNT(DISTINCT user_id) as total_customers,
        AVG(total_amount) as avg_order_value,
        COUNT(*) as total_orders
      FROM orders 
      WHERE created_at >= ${dateFilter}
    `);

    res.status(200).json({
      success: true,
      data: {
        revenue_data: revenueData,
        product_performance: productPerformance,
        category_performance: categoryPerformance,
        customer_analytics: customerData[0],
        period
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Export data
// @route   GET /api/admin/export/:type
// @access  Private/Admin
const exportData = async (req, res, next) => {
  try {
    const { type } = req.params;
    const { format = 'csv' } = req.query;

    let data = [];
    let filename = '';

    switch (type) {
      case 'users':
        const [users] = await pool.execute(`
          SELECT id, first_name, last_name, email, role, is_active, 
                 created_at, last_login
          FROM users WHERE role != 'admin'
          ORDER BY created_at DESC
        `);
        data = users;
        filename = 'users_export';
        break;

      case 'products':
        const [products] = await pool.execute(`
          SELECT p.id, p.name, p.price, p.stock_quantity, p.is_active,
                 c.name as category, p.created_at
          FROM products p
          LEFT JOIN categories c ON p.category_id = c.id
          ORDER BY p.created_at DESC
        `);
        data = products;
        filename = 'products_export';
        break;

      case 'orders':
        const [orders] = await pool.execute(`
          SELECT o.id, o.order_number, o.total_amount, o.status,
                 u.email as customer_email, o.created_at
          FROM orders o
          JOIN users u ON o.user_id = u.id
          ORDER BY o.created_at DESC
        `);
        data = orders;
        filename = 'orders_export';
        break;

      default:
        return res.status(400).json({
          success: false,
          message: 'Invalid export type'
        });
    }

    if (format === 'csv') {
      const csv = convertToCSV(data);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
      res.send(csv);
    } else {
      res.status(200).json({
        success: true,
        data,
        filename
      });
    }
  } catch (error) {
    next(error);
  }
};

// Helper function to convert data to CSV
const convertToCSV = (data) => {
  if (data.length === 0) return '';
  
  const headers = Object.keys(data[0]);
  const csvHeaders = headers.join(',');
  
  const csvRows = data.map(row => 
    headers.map(header => {
      const value = row[header];
      return typeof value === 'string' ? `"${value.replace(/"/g, '""')}"` : value;
    }).join(',')
  );
  
  return [csvHeaders, ...csvRows].join('\n');
};

module.exports = {
  getDashboardStats,
  getAllUsers,
  updateUserStatus,
  getAllProducts,
  updateProductStatus,
  getAllOrders,
  updateOrderStatus,
  getAnalytics,
  exportData
};
