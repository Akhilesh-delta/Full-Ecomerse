const pool = require('../config/database');
const bcrypt = require('bcryptjs');

class User {
  constructor(data) {
    this.id = data.id;
    this.email = data.email;
    this.password = data.password;
    this.first_name = data.first_name;
    this.last_name = data.last_name;
    this.phone = data.phone;
    this.date_of_birth = data.date_of_birth;
    this.gender = data.gender;
    this.profile_image = data.profile_image;
    this.is_verified = data.is_verified;
    this.is_active = data.is_active;
    this.role = data.role;
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // Create new user
  static async create(userData) {
    const { email, password, first_name, last_name, phone, date_of_birth, gender, role = 'customer' } = userData;
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 12);
    
    const [result] = await pool.execute(
      `INSERT INTO users (email, password, first_name, last_name, phone, date_of_birth, gender, role) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [email, hashedPassword, first_name, last_name, phone, date_of_birth, gender, role]
    );
    
    return this.findById(result.insertId);
  }

  // Find user by ID
  static async findById(id) {
    const [rows] = await pool.execute('SELECT * FROM users WHERE id = ?', [id]);
    return rows.length > 0 ? new User(rows[0]) : null;
  }

  // Find user by email
  static async findByEmail(email) {
    const [rows] = await pool.execute('SELECT * FROM users WHERE email = ?', [email]);
    return rows.length > 0 ? new User(rows[0]) : null;
  }

  // Get all users with pagination
  static async findAll(page = 1, limit = 10, filters = {}) {
    const offset = (page - 1) * limit;
    let query = 'SELECT * FROM users WHERE 1=1';
    let params = [];

    if (filters.role) {
      query += ' AND role = ?';
      params.push(filters.role);
    }

    if (filters.is_active !== undefined) {
      query += ' AND is_active = ?';
      params.push(filters.is_active);
    }

    if (filters.search) {
      query += ' AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ?)';
      const searchTerm = `%${filters.search}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }

    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [rows] = await pool.execute(query, params);
    const users = rows.map(row => new User(row));

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM users WHERE 1=1';
    let countParams = [];

    if (filters.role) {
      countQuery += ' AND role = ?';
      countParams.push(filters.role);
    }

    if (filters.is_active !== undefined) {
      countQuery += ' AND is_active = ?';
      countParams.push(filters.is_active);
    }

    if (filters.search) {
      countQuery += ' AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ?)';
      const searchTerm = `%${filters.search}%`;
      countParams.push(searchTerm, searchTerm, searchTerm);
    }

    const [countRows] = await pool.execute(countQuery, countParams);
    const total = countRows[0].total;

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    };
  }

  // Update user
  async update(updateData) {
    const allowedFields = ['first_name', 'last_name', 'phone', 'date_of_birth', 'gender', 'profile_image', 'is_verified', 'is_active'];
    const updates = [];
    const values = [];

    for (const [key, value] of Object.entries(updateData)) {
      if (allowedFields.includes(key) && value !== undefined) {
        updates.push(`${key} = ?`);
        values.push(value);
      }
    }

    if (updates.length === 0) {
      throw new Error('No valid fields to update');
    }

    values.push(this.id);
    
    await pool.execute(
      `UPDATE users SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      values
    );

    // Refresh user data
    const updatedUser = await User.findById(this.id);
    Object.assign(this, updatedUser);
    return this;
  }

  // Update password
  async updatePassword(newPassword) {
    const hashedPassword = await bcrypt.hash(newPassword, 12);
    await pool.execute(
      'UPDATE users SET password = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [hashedPassword, this.id]
    );
  }

  // Verify password
  async verifyPassword(password) {
    return await bcrypt.compare(password, this.password);
  }

  // Delete user (soft delete by setting is_active to false)
  async delete() {
    await pool.execute(
      'UPDATE users SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [this.id]
    );
  }

  // Hard delete user
  async hardDelete() {
    await pool.execute('DELETE FROM users WHERE id = ?', [this.id]);
  }

  // Get user's addresses
  async getAddresses() {
    const [rows] = await pool.execute(
      'SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, created_at DESC',
      [this.id]
    );
    return rows;
  }

  // Get user's orders
  async getOrders(page = 1, limit = 10) {
    const offset = (page - 1) * limit;
    const [rows] = await pool.execute(
      `SELECT o.*, COUNT(oi.id) as item_count 
       FROM orders o 
       LEFT JOIN order_items oi ON o.id = oi.order_id 
       WHERE o.user_id = ? 
       GROUP BY o.id 
       ORDER BY o.created_at DESC 
       LIMIT ? OFFSET ?`,
      [this.id, limit, offset]
    );
    return rows;
  }

  // Get user's reviews
  async getReviews(page = 1, limit = 10) {
    const offset = (page - 1) * limit;
    const [rows] = await pool.execute(
      `SELECT r.*, p.name as product_name, p.slug as product_slug 
       FROM reviews r 
       JOIN products p ON r.product_id = p.id 
       WHERE r.user_id = ? 
       ORDER BY r.created_at DESC 
       LIMIT ? OFFSET ?`,
      [this.id, limit, offset]
    );
    return rows;
  }

  // Get user's wishlist
  async getWishlist() {
    const [rows] = await pool.execute(
      `SELECT w.*, p.name, p.slug, p.price, p.compare_price, pi.image_url 
       FROM wishlist_items w 
       JOIN products p ON w.product_id = p.id 
       LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE 
       WHERE w.user_id = ? 
       ORDER BY w.created_at DESC`,
      [this.id]
    );
    return rows;
  }

  // Convert to JSON (exclude sensitive data)
  toJSON() {
    const { password, ...userWithoutPassword } = this;
    return userWithoutPassword;
  }
}

module.exports = User;
