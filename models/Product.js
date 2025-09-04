const pool = require('../config/database');

class Product {
  constructor(data) {
    this.id = data.id;
    this.seller_id = data.seller_id;
    this.category_id = data.category_id;
    this.name = data.name;
    this.slug = data.slug;
    this.description = data.description;
    this.short_description = data.short_description;
    this.sku = data.sku;
    this.price = data.price;
    this.compare_price = data.compare_price;
    this.cost_price = data.cost_price;
    this.stock_quantity = data.stock_quantity;
    this.min_stock_level = data.min_stock_level;
    this.weight = data.weight;
    this.dimensions = data.dimensions;
    this.is_active = data.is_active;
    this.is_featured = data.is_featured;
    this.is_digital = data.is_digital;
    this.requires_shipping = data.requires_shipping;
    this.meta_title = data.meta_title;
    this.meta_description = data.meta_description;
    this.average_rating = data.average_rating;
    this.total_reviews = data.total_reviews;
    this.total_sales = data.total_sales;
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // Create new product
  static async create(productData) {
    const {
      seller_id, category_id, name, slug, description, short_description,
      sku, price, compare_price, cost_price, stock_quantity, min_stock_level,
      weight, dimensions, is_featured, is_digital, requires_shipping,
      meta_title, meta_description
    } = productData;

    const [result] = await pool.execute(
      `INSERT INTO products (
        seller_id, category_id, name, slug, description, short_description,
        sku, price, compare_price, cost_price, stock_quantity, min_stock_level,
        weight, dimensions, is_featured, is_digital, requires_shipping,
        meta_title, meta_description
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        seller_id, category_id, name, slug, description, short_description,
        sku, price, compare_price, cost_price, stock_quantity, min_stock_level,
        weight, dimensions, is_featured, is_digital, requires_shipping,
        meta_title, meta_description
      ]
    );

    return this.findById(result.insertId);
  }

  // Find product by ID
  static async findById(id) {
    const [rows] = await pool.execute(
      `SELECT p.*, c.name as category_name, u.first_name as seller_first_name, u.last_name as seller_last_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN users u ON p.seller_id = u.id
       WHERE p.id = ?`,
      [id]
    );
    return rows.length > 0 ? new Product(rows[0]) : null;
  }

  // Find product by slug
  static async findBySlug(slug) {
    const [rows] = await pool.execute(
      `SELECT p.*, c.name as category_name, u.first_name as seller_first_name, u.last_name as seller_last_name
       FROM products p
       LEFT JOIN categories c ON p.category_id = c.id
       LEFT JOIN users u ON p.seller_id = u.id
       WHERE p.slug = ?`,
      [slug]
    );
    return rows.length > 0 ? new Product(rows[0]) : null;
  }

  // Get all products with filters and pagination
  static async findAll(page = 1, limit = 12, filters = {}) {
    const offset = (page - 1) * limit;
    let query = `
      SELECT p.*, c.name as category_name, u.first_name as seller_first_name, u.last_name as seller_last_name,
             pi.image_url as primary_image
      FROM products p
      LEFT JOIN categories c ON p.category_id = c.id
      LEFT JOIN users u ON p.seller_id = u.id
      LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
      WHERE p.is_active = TRUE
    `;
    let params = [];

    // Apply filters
    if (filters.category_id) {
      query += ' AND p.category_id = ?';
      params.push(filters.category_id);
    }

    if (filters.seller_id) {
      query += ' AND p.seller_id = ?';
      params.push(filters.seller_id);
    }

    if (filters.is_featured) {
      query += ' AND p.is_featured = TRUE';
    }

    if (filters.min_price) {
      query += ' AND p.price >= ?';
      params.push(filters.min_price);
    }

    if (filters.max_price) {
      query += ' AND p.price <= ?';
      params.push(filters.max_price);
    }

    if (filters.search) {
      query += ' AND (p.name LIKE ? OR p.description LIKE ? OR p.short_description LIKE ?)';
      const searchTerm = `%${filters.search}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }

    if (filters.in_stock) {
      query += ' AND p.stock_quantity > 0';
    }

    // Sorting
    const sortOptions = {
      'name_asc': 'p.name ASC',
      'name_desc': 'p.name DESC',
      'price_asc': 'p.price ASC',
      'price_desc': 'p.price DESC',
      'rating_desc': 'p.average_rating DESC',
      'newest': 'p.created_at DESC',
      'oldest': 'p.created_at ASC',
      'popular': 'p.total_sales DESC'
    };

    const sortBy = sortOptions[filters.sort] || 'p.created_at DESC';
    query += ` ORDER BY ${sortBy} LIMIT ? OFFSET ?`;
    params.push(limit, offset);

    const [rows] = await pool.execute(query, params);
    const products = rows.map(row => new Product(row));

    // Get total count
    let countQuery = 'SELECT COUNT(*) as total FROM products p WHERE p.is_active = TRUE';
    let countParams = [];

    if (filters.category_id) {
      countQuery += ' AND p.category_id = ?';
      countParams.push(filters.category_id);
    }

    if (filters.seller_id) {
      countQuery += ' AND p.seller_id = ?';
      countParams.push(filters.seller_id);
    }

    if (filters.is_featured) {
      countQuery += ' AND p.is_featured = TRUE';
    }

    if (filters.min_price) {
      countQuery += ' AND p.price >= ?';
      countParams.push(filters.min_price);
    }

    if (filters.max_price) {
      countQuery += ' AND p.price <= ?';
      countParams.push(filters.max_price);
    }

    if (filters.search) {
      countQuery += ' AND (p.name LIKE ? OR p.description LIKE ? OR p.short_description LIKE ?)';
      const searchTerm = `%${filters.search}%`;
      countParams.push(searchTerm, searchTerm, searchTerm);
    }

    if (filters.in_stock) {
      countQuery += ' AND p.stock_quantity > 0';
    }

    const [countRows] = await pool.execute(countQuery, countParams);
    const total = countRows[0].total;

    return {
      products,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit)
      }
    };
  }

  // Update product
  async update(updateData) {
    const allowedFields = [
      'category_id', 'name', 'slug', 'description', 'short_description',
      'price', 'compare_price', 'cost_price', 'stock_quantity', 'min_stock_level',
      'weight', 'dimensions', 'is_active', 'is_featured', 'is_digital',
      'requires_shipping', 'meta_title', 'meta_description'
    ];
    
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
      `UPDATE products SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      values
    );

    const updatedProduct = await Product.findById(this.id);
    Object.assign(this, updatedProduct);
    return this;
  }

  // Delete product (soft delete)
  async delete() {
    await pool.execute(
      'UPDATE products SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [this.id]
    );
  }

  // Hard delete product
  async hardDelete() {
    await pool.execute('DELETE FROM products WHERE id = ?', [this.id]);
  }

  // Get product images
  async getImages() {
    const [rows] = await pool.execute(
      'SELECT * FROM product_images WHERE product_id = ? ORDER BY is_primary DESC, sort_order ASC',
      [this.id]
    );
    return rows;
  }

  // Add product image
  async addImage(imageData) {
    const { image_url, public_id, alt_text, sort_order = 0, is_primary = false } = imageData;
    
    // If this is primary image, unset other primary images
    if (is_primary) {
      await pool.execute(
        'UPDATE product_images SET is_primary = FALSE WHERE product_id = ?',
        [this.id]
      );
    }

    const [result] = await pool.execute(
      'INSERT INTO product_images (product_id, image_url, public_id, alt_text, sort_order, is_primary) VALUES (?, ?, ?, ?, ?, ?)',
      [this.id, image_url, public_id, alt_text, sort_order, is_primary]
    );

    return result.insertId;
  }

  // Get product attributes
  async getAttributes() {
    const [rows] = await pool.execute(
      'SELECT * FROM product_attributes WHERE product_id = ? ORDER BY name',
      [this.id]
    );
    return rows;
  }

  // Add product attribute
  async addAttribute(name, value) {
    const [result] = await pool.execute(
      'INSERT INTO product_attributes (product_id, name, value) VALUES (?, ?, ?)',
      [this.id, name, value]
    );
    return result.insertId;
  }

  // Update stock quantity
  async updateStock(quantity, operation = 'set') {
    let newQuantity;
    
    if (operation === 'add') {
      newQuantity = this.stock_quantity + quantity;
    } else if (operation === 'subtract') {
      newQuantity = Math.max(0, this.stock_quantity - quantity);
    } else {
      newQuantity = quantity;
    }

    await pool.execute(
      'UPDATE products SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [newQuantity, this.id]
    );

    this.stock_quantity = newQuantity;
    return this;
  }

  // Get product reviews
  async getReviews(page = 1, limit = 10) {
    const offset = (page - 1) * limit;
    const [rows] = await pool.execute(
      `SELECT r.*, u.first_name, u.last_name, u.profile_image
       FROM reviews r
       JOIN users u ON r.user_id = u.id
       WHERE r.product_id = ? AND r.is_approved = TRUE
       ORDER BY r.created_at DESC
       LIMIT ? OFFSET ?`,
      [this.id, limit, offset]
    );
    return rows;
  }

  // Update product rating
  async updateRating() {
    const [rows] = await pool.execute(
      `SELECT AVG(rating) as avg_rating, COUNT(*) as total_reviews
       FROM reviews
       WHERE product_id = ? AND is_approved = TRUE`,
      [this.id]
    );

    const avgRating = parseFloat(rows[0].avg_rating) || 0;
    const totalReviews = parseInt(rows[0].total_reviews) || 0;

    await pool.execute(
      'UPDATE products SET average_rating = ?, total_reviews = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [avgRating, totalReviews, this.id]
    );

    this.average_rating = avgRating;
    this.total_reviews = totalReviews;
    return this;
  }

  // Check if product is in stock
  isInStock(quantity = 1) {
    return this.stock_quantity >= quantity;
  }

  // Check if product is low stock
  isLowStock() {
    return this.stock_quantity <= this.min_stock_level;
  }

  // Get related products
  async getRelatedProducts(limit = 4) {
    const [rows] = await pool.execute(
      `SELECT p.*, pi.image_url as primary_image
       FROM products p
       LEFT JOIN product_images pi ON p.id = pi.product_id AND pi.is_primary = TRUE
       WHERE p.category_id = ? AND p.id != ? AND p.is_active = TRUE
       ORDER BY p.average_rating DESC, p.total_sales DESC
       LIMIT ?`,
      [this.category_id, this.id, limit]
    );
    return rows.map(row => new Product(row));
  }
}

module.exports = Product;
