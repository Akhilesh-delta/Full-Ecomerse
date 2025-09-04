const pool = require('../config/database');

class Category {
  constructor(data) {
    this.id = data.id;
    this.name = data.name;
    this.slug = data.slug;
    this.description = data.description;
    this.image = data.image;
    this.parent_id = data.parent_id;
    this.is_active = data.is_active;
    this.sort_order = data.sort_order;
    this.created_at = data.created_at;
    this.updated_at = data.updated_at;
  }

  // Create new category
  static async create(categoryData) {
    const { name, slug, description, image, parent_id, sort_order = 0 } = categoryData;

    const [result] = await pool.execute(
      'INSERT INTO categories (name, slug, description, image, parent_id, sort_order) VALUES (?, ?, ?, ?, ?, ?)',
      [name, slug, description, image, parent_id, sort_order]
    );

    return this.findById(result.insertId);
  }

  // Find category by ID
  static async findById(id) {
    const [rows] = await pool.execute(
      `SELECT c.*, pc.name as parent_name 
       FROM categories c 
       LEFT JOIN categories pc ON c.parent_id = pc.id 
       WHERE c.id = ?`,
      [id]
    );
    return rows.length > 0 ? new Category(rows[0]) : null;
  }

  // Find category by slug
  static async findBySlug(slug) {
    const [rows] = await pool.execute(
      `SELECT c.*, pc.name as parent_name 
       FROM categories c 
       LEFT JOIN categories pc ON c.parent_id = pc.id 
       WHERE c.slug = ?`,
      [slug]
    );
    return rows.length > 0 ? new Category(rows[0]) : null;
  }

  // Get all categories with hierarchy
  static async findAll(activeOnly = true) {
    let query = `
      SELECT c.*, pc.name as parent_name,
             (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = TRUE) as product_count
      FROM categories c 
      LEFT JOIN categories pc ON c.parent_id = pc.id
    `;
    
    if (activeOnly) {
      query += ' WHERE c.is_active = TRUE';
    }
    
    query += ' ORDER BY c.sort_order ASC, c.name ASC';

    const [rows] = await pool.execute(query);
    return rows.map(row => new Category(row));
  }

  // Get category tree (hierarchical structure)
  static async getTree() {
    const categories = await this.findAll();
    const categoryMap = new Map();
    const rootCategories = [];

    // Create a map of categories
    categories.forEach(category => {
      categoryMap.set(category.id, { ...category, children: [] });
    });

    // Build the tree structure
    categories.forEach(category => {
      if (category.parent_id) {
        const parent = categoryMap.get(category.parent_id);
        if (parent) {
          parent.children.push(categoryMap.get(category.id));
        }
      } else {
        rootCategories.push(categoryMap.get(category.id));
      }
    });

    return rootCategories;
  }

  // Get parent categories
  static async getParentCategories() {
    const [rows] = await pool.execute(
      `SELECT c.*, 
             (SELECT COUNT(*) FROM categories sc WHERE sc.parent_id = c.id) as subcategory_count,
             (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = TRUE) as product_count
       FROM categories c 
       WHERE c.parent_id IS NULL AND c.is_active = TRUE 
       ORDER BY c.sort_order ASC, c.name ASC`
    );
    return rows.map(row => new Category(row));
  }

  // Get subcategories
  async getSubcategories() {
    const [rows] = await pool.execute(
      `SELECT c.*,
             (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.is_active = TRUE) as product_count
       FROM categories c 
       WHERE c.parent_id = ? AND c.is_active = TRUE 
       ORDER BY c.sort_order ASC, c.name ASC`,
      [this.id]
    );
    return rows.map(row => new Category(row));
  }

  // Update category
  async update(updateData) {
    const allowedFields = ['name', 'slug', 'description', 'image', 'parent_id', 'is_active', 'sort_order'];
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
      `UPDATE categories SET ${updates.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      values
    );

    const updatedCategory = await Category.findById(this.id);
    Object.assign(this, updatedCategory);
    return this;
  }

  // Delete category (soft delete)
  async delete() {
    // Check if category has products
    const [productRows] = await pool.execute(
      'SELECT COUNT(*) as count FROM products WHERE category_id = ?',
      [this.id]
    );

    if (productRows[0].count > 0) {
      throw new Error('Cannot delete category with existing products');
    }

    // Check if category has subcategories
    const [subcategoryRows] = await pool.execute(
      'SELECT COUNT(*) as count FROM categories WHERE parent_id = ?',
      [this.id]
    );

    if (subcategoryRows[0].count > 0) {
      throw new Error('Cannot delete category with subcategories');
    }

    await pool.execute(
      'UPDATE categories SET is_active = FALSE, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [this.id]
    );
  }

  // Hard delete category
  async hardDelete() {
    await pool.execute('DELETE FROM categories WHERE id = ?', [this.id]);
  }

  // Get category products
  async getProducts(page = 1, limit = 12, filters = {}) {
    const Product = require('./Product');
    return await Product.findAll(page, limit, { ...filters, category_id: this.id });
  }

  // Get category path (breadcrumb)
  async getPath() {
    const path = [];
    let currentCategory = this;

    while (currentCategory) {
      path.unshift({
        id: currentCategory.id,
        name: currentCategory.name,
        slug: currentCategory.slug
      });

      if (currentCategory.parent_id) {
        currentCategory = await Category.findById(currentCategory.parent_id);
      } else {
        currentCategory = null;
      }
    }

    return path;
  }

  // Check if category has children
  async hasChildren() {
    const [rows] = await pool.execute(
      'SELECT COUNT(*) as count FROM categories WHERE parent_id = ?',
      [this.id]
    );
    return rows[0].count > 0;
  }

  // Get all descendant category IDs (including self)
  async getDescendantIds() {
    const descendants = [this.id];
    const subcategories = await this.getSubcategories();

    for (const subcategory of subcategories) {
      const subDescendants = await subcategory.getDescendantIds();
      descendants.push(...subDescendants);
    }

    return descendants;
  }
}

module.exports = Category;
