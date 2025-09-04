const Category = require('../models/Category');
const { uploadImage, deleteImage } = require('../config/cloudinary');

// @desc    Get all categories
// @route   GET /api/categories
// @access  Public
const getCategories = async (req, res, next) => {
  try {
    const categories = await Category.findAll(true);

    res.status(200).json({
      success: true,
      data: { categories }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get category tree (hierarchical structure)
// @route   GET /api/categories/tree
// @access  Public
const getCategoryTree = async (req, res, next) => {
  try {
    const categoryTree = await Category.getTree();

    res.status(200).json({
      success: true,
      data: { categories: categoryTree }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get parent categories
// @route   GET /api/categories/parents
// @access  Public
const getParentCategories = async (req, res, next) => {
  try {
    const categories = await Category.getParentCategories();

    res.status(200).json({
      success: true,
      data: { categories }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single category
// @route   GET /api/categories/:id
// @access  Public
const getCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    // Get subcategories
    const subcategories = await category.getSubcategories();
    
    // Get category path (breadcrumb)
    const path = await category.getPath();

    res.status(200).json({
      success: true,
      data: {
        category,
        subcategories,
        path
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get category by slug
// @route   GET /api/categories/slug/:slug
// @access  Public
const getCategoryBySlug = async (req, res, next) => {
  try {
    const category = await Category.findBySlug(req.params.slug);
    
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    // Get subcategories
    const subcategories = await category.getSubcategories();
    
    // Get category path (breadcrumb)
    const path = await category.getPath();

    res.status(200).json({
      success: true,
      data: {
        category,
        subcategories,
        path
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get category products
// @route   GET /api/categories/:id/products
// @access  Public
const getCategoryProducts = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    
    const filters = {
      min_price: req.query.min_price ? parseFloat(req.query.min_price) : undefined,
      max_price: req.query.max_price ? parseFloat(req.query.max_price) : undefined,
      sort: req.query.sort,
      in_stock: req.query.in_stock === 'true'
    };

    // Remove undefined values
    Object.keys(filters).forEach(key => 
      filters[key] === undefined && delete filters[key]
    );

    const result = await category.getProducts(page, limit, filters);

    res.status(200).json({
      success: true,
      data: {
        category,
        products: result.products,
        pagination: result.pagination
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create new category
// @route   POST /api/categories
// @access  Private (Admin)
const createCategory = async (req, res, next) => {
  try {
    const { name, slug, description, parent_id, sort_order } = req.body;

    // Check if parent category exists (if provided)
    if (parent_id) {
      const parentCategory = await Category.findById(parent_id);
      if (!parentCategory) {
        return res.status(400).json({
          success: false,
          message: 'Parent category not found'
        });
      }
    }

    // Handle image upload if provided
    let imageUrl = null;
    if (req.file) {
      const uploadResult = await uploadImage(req.file.path, 'categories');
      imageUrl = uploadResult.url;
    }

    const category = await Category.create({
      name,
      slug,
      description,
      image: imageUrl,
      parent_id,
      sort_order
    });

    res.status(201).json({
      success: true,
      message: 'Category created successfully',
      data: { category }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update category
// @route   PUT /api/categories/:id
// @access  Private (Admin)
const updateCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    const { name, slug, description, parent_id, is_active, sort_order } = req.body;

    // Check if parent category exists (if provided and different from current)
    if (parent_id && parent_id !== category.parent_id) {
      // Prevent circular reference
      if (parent_id === category.id) {
        return res.status(400).json({
          success: false,
          message: 'Category cannot be its own parent'
        });
      }

      const parentCategory = await Category.findById(parent_id);
      if (!parentCategory) {
        return res.status(400).json({
          success: false,
          message: 'Parent category not found'
        });
      }
    }

    // Handle image upload if provided
    let imageUrl = category.image;
    if (req.file) {
      // Delete old image if exists
      if (category.image) {
        // Extract public_id from URL and delete from Cloudinary
        // This is a simplified approach - you might want to store public_id separately
        try {
          const publicId = category.image.split('/').pop().split('.')[0];
          await deleteImage(`categories/${publicId}`);
        } catch (deleteError) {
          console.error('Error deleting old image:', deleteError);
        }
      }

      const uploadResult = await uploadImage(req.file.path, 'categories');
      imageUrl = uploadResult.url;
    }

    const updatedCategory = await category.update({
      name,
      slug,
      description,
      image: imageUrl,
      parent_id,
      is_active,
      sort_order
    });

    res.status(200).json({
      success: true,
      message: 'Category updated successfully',
      data: { category: updatedCategory }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete category
// @route   DELETE /api/categories/:id
// @access  Private (Admin)
const deleteCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id);
    
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    try {
      await category.delete();
      
      res.status(200).json({
        success: true,
        message: 'Category deleted successfully'
      });
    } catch (error) {
      if (error.message.includes('products') || error.message.includes('subcategories')) {
        return res.status(400).json({
          success: false,
          message: error.message
        });
      }
      throw error;
    }
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getCategories,
  getCategoryTree,
  getParentCategories,
  getCategory,
  getCategoryBySlug,
  getCategoryProducts,
  createCategory,
  updateCategory,
  deleteCategory
};
