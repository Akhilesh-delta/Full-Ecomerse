const express = require('express');
const router = express.Router();

// Import controllers
const {
  getCart,
  addToCart,
  updateCartItem,
  removeFromCart,
  clearCart,
  getCartCount,
  validateCart,
  applyCoupon
} = require('../controllers/cartController');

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

const validateAddToCart = [
  body('product_id')
    .isInt({ min: 1 })
    .withMessage('Valid product ID is required'),
  body('quantity')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Quantity must be between 1 and 100'),
  handleValidationErrors
];

const validateUpdateCartItem = [
  param('productId')
    .isInt({ min: 1 })
    .withMessage('Valid product ID is required'),
  body('quantity')
    .isInt({ min: 1, max: 100 })
    .withMessage('Quantity must be between 1 and 100'),
  handleValidationErrors
];

const validateProductId = [
  param('productId')
    .isInt({ min: 1 })
    .withMessage('Valid product ID is required'),
  handleValidationErrors
];

const validateCoupon = [
  body('coupon_code')
    .trim()
    .isLength({ min: 3, max: 50 })
    .withMessage('Coupon code must be between 3 and 50 characters'),
  handleValidationErrors
];

/**
 * @swagger
 * components:
 *   schemas:
 *     CartItem:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *           description: Cart item ID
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
 *         quantity:
 *           type: integer
 *           description: Item quantity
 *         stock_quantity:
 *           type: integer
 *           description: Available stock
 *         product_image:
 *           type: string
 *           description: Product image URL
 *         item_total:
 *           type: number
 *           description: Total price for this item
 *         created_at:
 *           type: string
 *           format: date-time
 *           description: When item was added to cart
 *     CartSummary:
 *       type: object
 *       properties:
 *         total_items:
 *           type: integer
 *           description: Total number of items in cart
 *         subtotal:
 *           type: number
 *           description: Cart subtotal
 *         estimated_tax:
 *           type: number
 *           description: Estimated tax amount
 *         estimated_total:
 *           type: number
 *           description: Estimated total including tax
 */

/**
 * @swagger
 * /api/cart:
 *   get:
 *     summary: Get user's shopping cart
 *     tags: [Shopping Cart]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cart retrieved successfully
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
 *                         $ref: '#/components/schemas/CartItem'
 *                     summary:
 *                       $ref: '#/components/schemas/CartSummary'
 *       401:
 *         description: Unauthorized
 */
router.get('/', verifyToken, getCart);

/**
 * @swagger
 * /api/cart/count:
 *   get:
 *     summary: Get cart item count
 *     tags: [Shopping Cart]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cart count retrieved successfully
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
router.get('/count', verifyToken, getCartCount);

/**
 * @swagger
 * /api/cart/validate:
 *   post:
 *     summary: Validate cart items (check availability and prices)
 *     tags: [Shopping Cart]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cart validation completed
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
 *                     is_valid:
 *                       type: boolean
 *                     items:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           product_id:
 *                             type: integer
 *                           name:
 *                             type: string
 *                           quantity:
 *                             type: integer
 *                           current_price:
 *                             type: number
 *                           is_valid:
 *                             type: boolean
 *                           errors:
 *                             type: array
 *                             items:
 *                               type: string
 *                     total_items:
 *                       type: integer
 *       401:
 *         description: Unauthorized
 */
router.post('/validate', verifyToken, validateCart);

/**
 * @swagger
 * /api/cart/items:
 *   post:
 *     summary: Add item to cart
 *     tags: [Shopping Cart]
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
 *                 description: Product ID to add to cart
 *               quantity:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 100
 *                 default: 1
 *                 description: Quantity to add
 *     responses:
 *       201:
 *         description: Item added to cart successfully
 *       400:
 *         description: Validation error or insufficient stock
 *       404:
 *         description: Product not found
 *       401:
 *         description: Unauthorized
 */
router.post('/items', verifyToken, validateAddToCart, addToCart);

/**
 * @swagger
 * /api/cart/items/{productId}:
 *   put:
 *     summary: Update cart item quantity
 *     tags: [Shopping Cart]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: productId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Product ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - quantity
 *             properties:
 *               quantity:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 100
 *                 description: New quantity
 *     responses:
 *       200:
 *         description: Cart item updated successfully
 *       400:
 *         description: Validation error or insufficient stock
 *       404:
 *         description: Item not found in cart
 *       401:
 *         description: Unauthorized
 */
router.put('/items/:productId', verifyToken, validateUpdateCartItem, updateCartItem);

/**
 * @swagger
 * /api/cart/items/{productId}:
 *   delete:
 *     summary: Remove item from cart
 *     tags: [Shopping Cart]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: productId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Product ID
 *     responses:
 *       200:
 *         description: Item removed from cart successfully
 *       404:
 *         description: Item not found in cart
 *       401:
 *         description: Unauthorized
 */
router.delete('/items/:productId', verifyToken, validateProductId, removeFromCart);

/**
 * @swagger
 * /api/cart:
 *   delete:
 *     summary: Clear entire cart
 *     tags: [Shopping Cart]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Cart cleared successfully
 *       401:
 *         description: Unauthorized
 */
router.delete('/', verifyToken, clearCart);

/**
 * @swagger
 * /api/cart/coupon:
 *   post:
 *     summary: Apply coupon to cart
 *     tags: [Shopping Cart]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - coupon_code
 *             properties:
 *               coupon_code:
 *                 type: string
 *                 description: Coupon code to apply
 *     responses:
 *       200:
 *         description: Coupon applied successfully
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
 *                     coupon:
 *                       type: object
 *                       properties:
 *                         code:
 *                           type: string
 *                         type:
 *                           type: string
 *                         value:
 *                           type: number
 *                         discount_amount:
 *                           type: number
 *                     cart_summary:
 *                       type: object
 *                       properties:
 *                         subtotal:
 *                           type: number
 *                         discount:
 *                           type: number
 *                         total:
 *                           type: number
 *       400:
 *         description: Invalid or expired coupon code
 *       401:
 *         description: Unauthorized
 */
router.post('/coupon', verifyToken, validateCoupon, applyCoupon);

module.exports = router;
