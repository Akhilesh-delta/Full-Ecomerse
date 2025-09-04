const express = require('express');
const router = express.Router();

// Import controllers
const {
  getWishlist,
  addToWishlist,
  removeFromWishlist,
  clearWishlist,
  checkWishlistItem,
  getWishlistCount,
  moveToCart,
  getWishlistRecommendations,
  shareWishlist
} = require('../controllers/wishlistController');

// Import middleware
const { verifyToken } = require('../middleware/auth');
const { body, param, validationResult } = require('express-validator');

// Validation middleware
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: errors.array()
    });
  }
  next();
};

const validateAddToWishlist = [
  body('product_id')
    .isInt({ min: 1 })
    .withMessage('Valid product ID is required'),
  handleValidationErrors
];

const validateProductId = [
  param('productId')
    .isInt({ min: 1 })
    .withMessage('Valid product ID is required'),
  handleValidationErrors
];

const validateMoveToCart = [
  body('product_ids')
    .isArray({ min: 1 })
    .withMessage('Product IDs array is required'),
  body('product_ids.*')
    .isInt({ min: 1 })
    .withMessage('Each product ID must be a valid integer'),
  handleValidationErrors
];

/**
 * @swagger
 * components:
 *   schemas:
 *     WishlistItem:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *           description: Wishlist item ID
 *         product_id:
 *           type: integer
 *           description: Product ID
 *         name:
 *           type: string
 *           description: Product name
 *         slug:
 *           type: string
 *           description: Product slug
 *         price:
 *           type: number
 *           description: Product price
 *         compare_price:
 *           type: number
 *           description: Compare at price
 *         stock_quantity:
 *           type: integer
 *           description: Available stock
 *         is_active:
 *           type: boolean
 *           description: Whether product is active
 *         average_rating:
 *           type: number
 *           description: Average rating
 *         total_reviews:
 *           type: integer
 *           description: Total number of reviews
 *         product_image:
 *           type: string
 *           description: Product image URL
 *         category_name:
 *           type: string
 *           description: Category name
 *         is_in_stock:
 *           type: boolean
 *           description: Whether product is in stock
 *         discount_percentage:
 *           type: integer
 *           description: Discount percentage if applicable
 *         created_at:
 *           type: string
 *           format: date-time
 *           description: When item was added to wishlist
 */

/**
 * @swagger
 * /api/wishlist:
 *   get:
 *     summary: Get user's wishlist
 *     tags: [Wishlist]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Wishlist retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     items:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/WishlistItem'
 *                     total_items:
 *                       type: integer
 *       401:
 *         description: Unauthorized
 */
router.get('/', verifyToken, getWishlist);

/**
 * @swagger
 * /api/wishlist/count:
 *   get:
 *     summary: Get wishlist item count
 *     tags: [Wishlist]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Wishlist count retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     total_items:
 *                       type: integer
 *       401:
 *         description: Unauthorized
 */
router.get('/count', verifyToken, getWishlistCount);

/**
 * @swagger
 * /api/wishlist/recommendations:
 *   get:
 *     summary: Get wishlist-based product recommendations
 *     tags: [Wishlist]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           maximum: 20
 *         description: Number of recommendations to return
 *     responses:
 *       200:
 *         description: Recommendations retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     recommendations:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/WishlistItem'
 *       401:
 *         description: Unauthorized
 */
router.get('/recommendations', verifyToken, getWishlistRecommendations);

/**
 * @swagger
 * /api/wishlist/share:
 *   get:
 *     summary: Generate shareable wishlist link
 *     tags: [Wishlist]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Shareable wishlist generated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     share_token:
 *                       type: string
 *                     share_url:
 *                       type: string
 *                     wishlist:
 *                       type: object
 *       401:
 *         description: Unauthorized
 */
router.get('/share', verifyToken, shareWishlist);

/**
 * @swagger
 * /api/wishlist/check/{productId}:
 *   get:
 *     summary: Check if product is in wishlist
 *     tags: [Wishlist]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: productId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Product ID to check
 *     responses:
 *       200:
 *         description: Check completed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     is_in_wishlist:
 *                       type: boolean
 *       401:
 *         description: Unauthorized
 */
router.get('/check/:productId', verifyToken, validateProductId, checkWishlistItem);

/**
 * @swagger
 * /api/wishlist:
 *   post:
 *     summary: Add product to wishlist
 *     tags: [Wishlist]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - product_id
 *             properties:
 *               product_id:
 *                 type: integer
 *                 description: Product ID to add to wishlist
 *     responses:
 *       201:
 *         description: Product added to wishlist successfully
 *       400:
 *         description: Product already in wishlist or not available
 *       404:
 *         description: Product not found
 *       401:
 *         description: Unauthorized
 */
router.post('/', verifyToken, validateAddToWishlist, addToWishlist);

/**
 * @swagger
 * /api/wishlist/move-to-cart:
 *   post:
 *     summary: Move wishlist items to shopping cart
 *     tags: [Wishlist]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - product_ids
 *             properties:
 *               product_ids:
 *                 type: array
 *                 items:
 *                   type: integer
 *                 description: Array of product IDs to move to cart
 *     responses:
 *       200:
 *         description: Items moved to cart successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *                 data:
 *                   type: object
 *                   properties:
 *                     moved_items:
 *                       type: array
 *                     failed_items:
 *                       type: array
 *                     total_moved:
 *                       type: integer
 *                     total_failed:
 *                       type: integer
 *       400:
 *         description: Invalid product IDs
 *       401:
 *         description: Unauthorized
 */
router.post('/move-to-cart', verifyToken, validateMoveToCart, moveToCart);

/**
 * @swagger
 * /api/wishlist/{productId}:
 *   delete:
 *     summary: Remove product from wishlist
 *     tags: [Wishlist]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: productId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Product ID to remove from wishlist
 *     responses:
 *       200:
 *         description: Product removed from wishlist successfully
 *       404:
 *         description: Item not found in wishlist
 *       401:
 *         description: Unauthorized
 */
router.delete('/:productId', verifyToken, validateProductId, removeFromWishlist);

/**
 * @swagger
 * /api/wishlist:
 *   delete:
 *     summary: Clear entire wishlist
 *     tags: [Wishlist]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Wishlist cleared successfully
 *       401:
 *         description: Unauthorized
 */
router.delete('/', verifyToken, clearWishlist);

module.exports = router;
