const Product = require('../models/Product');
const Category = require('../models/Category');
const { uploadImage, deleteImage } = require('../config/cloudinary');

// @desc    Get all products
// @route   GET /api/products
// @access  Public
const getProducts = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    
    const filters = {
      category_id: req.query.category_id,
      seller_id: req.query.seller_id,
      is_featured: req.query.is_featured === 'true',
      min_price: req.query.min_price ? parseFloat(req.query.min_price) : undefined,
      max_price: req.query.max_price ? parseFloat(req.query.max_price) : undefined,
      search: req.query.search,
      in_stock: req.query.in_stock === 'true',
      sort: req.query.sort
    };

    // Remove undefined values
    Object.keys(filters).forEach(key => 
      filters[key] === undefined && delete filters[key]
    );

    const result = await Product.findAll(page, limit, filters);

    res.status(200).json({
      success: true,
      data: result.products,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get single product
// @route   GET /api/products/:id
// @access  Public
const getProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Get product images
    const images = await product.getImages();
    
    // Get product attributes
    const attributes = await product.getAttributes();
    
    // Get related products
    const relatedProducts = await product.getRelatedProducts(4);

    res.status(200).json({
      success: true,
      data: {
        product,
        images,
        attributes,
        related_products: relatedProducts
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get product by slug
// @route   GET /api/products/slug/:slug
// @access  Public
const getProductBySlug = async (req, res, next) => {
  try {
    const product = await Product.findBySlug(req.params.slug);
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Get product images
    const images = await product.getImages();
    
    // Get product attributes
    const attributes = await product.getAttributes();
    
    // Get related products
    const relatedProducts = await product.getRelatedProducts(4);

    res.status(200).json({
      success: true,
      data: {
        product,
        images,
        attributes,
        related_products: relatedProducts
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create new product
// @route   POST /api/products
// @access  Private (Seller/Admin)
const createProduct = async (req, res, next) => {
  try {
    const {
      name, slug, description, short_description, sku, price, compare_price,
      cost_price, stock_quantity, min_stock_level, weight, dimensions,
      category_id, is_featured, is_digital, requires_shipping,
      meta_title, meta_description, attributes
    } = req.body;

    // Check if category exists
    const category = await Category.findById(category_id);
    if (!category) {
      return res.status(400).json({
        success: false,
        message: 'Invalid category ID'
      });
    }

    // Create product
    const product = await Product.create({
      seller_id: req.user.id,
      category_id,
      name,
      slug,
      description,
      short_description,
      sku,
      price,
      compare_price,
      cost_price,
      stock_quantity,
      min_stock_level,
      weight,
      dimensions,
      is_featured,
      is_digital,
      requires_shipping,
      meta_title,
      meta_description
    });

    // Add attributes if provided
    if (attributes && Array.isArray(attributes)) {
      for (const attr of attributes) {
        await product.addAttribute(attr.name, attr.value);
      }
    }

    res.status(201).json({
      success: true,
      message: 'Product created successfully',
      data: { product }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update product
// @route   PUT /api/products/:id
// @access  Private (Seller/Admin)
const updateProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Check ownership (sellers can only update their own products)
    if (req.user.role !== 'admin' && product.seller_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this product'
      });
    }

    const {
      name, slug, description, short_description, price, compare_price,
      cost_price, stock_quantity, min_stock_level, weight, dimensions,
      category_id, is_active, is_featured, is_digital, requires_shipping,
      meta_title, meta_description
    } = req.body;

    // Check if category exists (if being updated)
    if (category_id && category_id !== product.category_id) {
      const category = await Category.findById(category_id);
      if (!category) {
        return res.status(400).json({
          success: false,
          message: 'Invalid category ID'
        });
      }
    }

    const updatedProduct = await product.update({
      name,
      slug,
      description,
      short_description,
      price,
      compare_price,
      cost_price,
      stock_quantity,
      min_stock_level,
      weight,
      dimensions,
      category_id,
      is_active,
      is_featured,
      is_digital,
      requires_shipping,
      meta_title,
      meta_description
    });

    res.status(200).json({
      success: true,
      message: 'Product updated successfully',
      data: { product: updatedProduct }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete product
// @route   DELETE /api/products/:id
// @access  Private (Seller/Admin)
const deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Check ownership (sellers can only delete their own products)
    if (req.user.role !== 'admin' && product.seller_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this product'
      });
    }

    await product.delete();

    res.status(200).json({
      success: true,
      message: 'Product deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update product stock
// @route   PUT /api/products/:id/stock
// @access  Private (Seller/Admin)
const updateProductStock = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Check ownership
    if (req.user.role !== 'admin' && product.seller_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this product'
      });
    }

    const { quantity, operation = 'set' } = req.body;

    if (typeof quantity !== 'number' || quantity < 0) {
      return res.status(400).json({
        success: false,
        message: 'Invalid quantity'
      });
    }

    const updatedProduct = await product.updateStock(quantity, operation);

    res.status(200).json({
      success: true,
      message: 'Stock updated successfully',
      data: { 
        product: updatedProduct,
        new_stock: updatedProduct.stock_quantity 
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add product images
// @route   POST /api/products/:id/images
// @access  Private (Seller/Admin)
const addProductImages = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Check ownership
    if (req.user.role !== 'admin' && product.seller_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this product'
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No images provided'
      });
    }

    const uploadedImages = [];
    
    for (let i = 0; i < req.files.length; i++) {
      const file = req.files[i];
      const uploadResult = await uploadImage(file.path, `products/${product.id}`);
      
      const imageId = await product.addImage({
        image_url: uploadResult.url,
        public_id: uploadResult.public_id,
        alt_text: req.body.alt_text || product.name,
        sort_order: i,
        is_primary: i === 0 && req.body.set_primary === 'true'
      });

      uploadedImages.push({
        id: imageId,
        url: uploadResult.url,
        public_id: uploadResult.public_id
      });
    }

    res.status(201).json({
      success: true,
      message: 'Images uploaded successfully',
      data: { images: uploadedImages }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get product reviews
// @route   GET /api/products/:id/reviews
// @access  Public
const getProductReviews = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);
    
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;

    const reviews = await product.getReviews(page, limit);

    res.status(200).json({
      success: true,
      data: { reviews }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Search products
// @route   GET /api/products/search
// @access  Public
const searchProducts = async (req, res, next) => {
  try {
    const { q: search, category, min_price, max_price, sort, page = 1, limit = 12 } = req.query;

    if (!search || search.trim().length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Search query must be at least 2 characters long'
      });
    }

    const filters = {
      search: search.trim(),
      category_id: category,
      min_price: min_price ? parseFloat(min_price) : undefined,
      max_price: max_price ? parseFloat(max_price) : undefined,
      sort: sort || 'relevance',
      in_stock: true
    };

    // Remove undefined values
    Object.keys(filters).forEach(key => 
      filters[key] === undefined && delete filters[key]
    );

    const result = await Product.findAll(parseInt(page), parseInt(limit), filters);

    res.status(200).json({
      success: true,
      data: result.products,
      pagination: result.pagination,
      search_query: search
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get featured products
// @route   GET /api/products/featured
// @access  Public
const getFeaturedProducts = async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit) || 8;
    
    const result = await Product.findAll(1, limit, { is_featured: true });

    res.status(200).json({
      success: true,
      data: result.products
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get products by category
// @route   GET /api/products/category/:categoryId
// @access  Public
const getProductsByCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.categoryId);
    
    if (!category) {
      return res.status(404).json({
        success: false,
        message: 'Category not found'
      });
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    
    const filters = {
      category_id: req.params.categoryId,
      min_price: req.query.min_price ? parseFloat(req.query.min_price) : undefined,
      max_price: req.query.max_price ? parseFloat(req.query.max_price) : undefined,
      sort: req.query.sort,
      in_stock: req.query.in_stock === 'true'
    };

    // Remove undefined values
    Object.keys(filters).forEach(key => 
      filters[key] === undefined && delete filters[key]
    );

    const result = await Product.findAll(page, limit, filters);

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

// @desc    Get seller's products
// @route   GET /api/products/seller/:sellerId
// @access  Public
const getSellerProducts = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    
    const filters = {
      seller_id: req.params.sellerId,
      sort: req.query.sort
    };

    const result = await Product.findAll(page, limit, filters);

    res.status(200).json({
      success: true,
      data: result.products,
      pagination: result.pagination
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getProducts,
  getProduct,
  getProductBySlug,
  createProduct,
  updateProduct,
  deleteProduct,
  updateProductStock,
  addProductImages,
  getProductReviews,
  searchProducts,
  getFeaturedProducts,
  getProductsByCategory,
  getSellerProducts
};
