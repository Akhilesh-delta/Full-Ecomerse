const express = require('express');
const router = express.Router();

// Import controllers
const {
  createPaymentIntent,
  confirmPaymentIntent,
  processRefund,
  getPaymentMethods,
  savePaymentMethod,
  deletePaymentMethod,
  handleWebhook,
  getPaymentHistory
} = require('../controllers/paymentController');

// Import middleware
const { verifyToken, requireAdmin } = require('../middleware/auth');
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

const validatePaymentIntent = [
  body('order_id')
    .isInt({ min: 1 })
    .withMessage('Valid order ID is required'),
  body('payment_method_id')
    .trim()
    .isLength({ min: 1 })
    .withMessage('Payment method ID is required'),
  handleValidationErrors
];

const validateConfirmIntent = [
  body('payment_intent_id')
    .trim()
    .isLength({ min: 1 })
    .withMessage('Payment intent ID is required'),
  handleValidationErrors
];

const validateRefund = [
  body('order_id')
    .isInt({ min: 1 })
    .withMessage('Valid order ID is required'),
  body('amount')
    .optional()
    .isFloat({ min: 0.01 })
    .withMessage('Amount must be greater than 0'),
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Reason must not exceed 500 characters'),
  handleValidationErrors
];

const validateSavePaymentMethod = [
  body('payment_method_id')
    .trim()
    .isLength({ min: 1 })
    .withMessage('Payment method ID is required'),
  handleValidationErrors
];

const validateMethodId = [
  param('methodId')
    .trim()
    .isLength({ min: 1 })
    .withMessage('Valid payment method ID is required'),
  handleValidationErrors
];

/**
 * @swagger
 * components:
 *   schemas:
 *     PaymentIntent:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: Payment intent ID
 *         status:
 *           type: string
 *           description: Payment intent status
 *         client_secret:
 *           type: string
 *           description: Client secret for frontend
 *         requires_action:
 *           type: boolean
 *           description: Whether additional action is required
 *     PaymentMethod:
 *       type: object
 *       properties:
 *         id:
 *           type: string
 *           description: Payment method ID
 *         type:
 *           type: string
 *           description: Payment method type
 *         card:
 *           type: object
 *           properties:
 *             brand:
 *               type: string
 *             last4:
 *               type: string
 *             exp_month:
 *               type: integer
 *             exp_year:
 *               type: integer
 *     PaymentTransaction:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *         order_id:
 *           type: integer
 *         transaction_id:
 *           type: string
 *         payment_method:
 *           type: string
 *         amount:
 *           type: number
 *         currency:
 *           type: string
 *         status:
 *           type: string
 *         created_at:
 *           type: string
 *           format: date-time
 */

/**
 * @swagger
 * /api/payments/create-intent:
 *   post:
 *     summary: Create payment intent
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - order_id
 *               - payment_method_id
 *             properties:
 *               order_id:
 *                 type: integer
 *                 description: Order ID to process payment for
 *               payment_method_id:
 *                 type: string
 *                 description: Stripe payment method ID
 *     responses:
 *       200:
 *         description: Payment intent created successfully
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
 *                     payment_intent:
 *                       $ref: '#/components/schemas/PaymentIntent'
 *       400:
 *         description: Payment failed or validation error
 *       404:
 *         description: Order not found
 *       403:
 *         description: Not authorized to process payment for this order
 */
router.post('/create-intent', verifyToken, validatePaymentIntent, createPaymentIntent);

/**
 * @swagger
 * /api/payments/confirm-intent:
 *   post:
 *     summary: Confirm payment intent
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - payment_intent_id
 *             properties:
 *               payment_intent_id:
 *                 type: string
 *                 description: Payment intent ID to confirm
 *     responses:
 *       200:
 *         description: Payment intent confirmed successfully
 *       400:
 *         description: Payment failed
 *       404:
 *         description: Payment intent not found
 *       403:
 *         description: Not authorized
 */
router.post('/confirm-intent', verifyToken, validateConfirmIntent, confirmPaymentIntent);

/**
 * @swagger
 * /api/payments/methods:
 *   get:
 *     summary: Get user's saved payment methods
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Payment methods retrieved successfully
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
 *                     payment_methods:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/PaymentMethod'
 */
router.get('/methods', verifyToken, getPaymentMethods);

/**
 * @swagger
 * /api/payments/save-method:
 *   post:
 *     summary: Save payment method for future use
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - payment_method_id
 *             properties:
 *               payment_method_id:
 *                 type: string
 *                 description: Stripe payment method ID to save
 *     responses:
 *       200:
 *         description: Payment method saved successfully
 *       400:
 *         description: Invalid payment method
 */
router.post('/save-method', verifyToken, validateSavePaymentMethod, savePaymentMethod);

/**
 * @swagger
 * /api/payments/methods/{methodId}:
 *   delete:
 *     summary: Delete saved payment method
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: methodId
 *         required: true
 *         schema:
 *           type: string
 *         description: Payment method ID to delete
 *     responses:
 *       200:
 *         description: Payment method deleted successfully
 *       400:
 *         description: Invalid payment method
 *       403:
 *         description: Not authorized to delete this payment method
 */
router.delete('/methods/:methodId', verifyToken, validateMethodId, deletePaymentMethod);

/**
 * @swagger
 * /api/payments/history:
 *   get:
 *     summary: Get user's payment history
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Transactions per page
 *     responses:
 *       200:
 *         description: Payment history retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/PaymentTransaction'
 *                 pagination:
 *                   type: object
 */
router.get('/history', verifyToken, getPaymentHistory);

/**
 * @swagger
 * /api/payments/refund:
 *   post:
 *     summary: Process refund (Admin only)
 *     tags: [Payments]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - order_id
 *             properties:
 *               order_id:
 *                 type: integer
 *                 description: Order ID to refund
 *               amount:
 *                 type: number
 *                 description: Refund amount (defaults to full order amount)
 *               reason:
 *                 type: string
 *                 description: Refund reason
 *     responses:
 *       200:
 *         description: Refund processed successfully
 *       400:
 *         description: Cannot process refund
 *       404:
 *         description: Order not found
 *       403:
 *         description: Insufficient permissions
 */
router.post('/refund', verifyToken, requireAdmin, validateRefund, processRefund);

/**
 * @swagger
 * /api/payments/webhook:
 *   post:
 *     summary: Stripe webhook handler
 *     tags: [Payments]
 *     description: Webhook endpoint for Stripe events (not for direct API usage)
 *     responses:
 *       200:
 *         description: Webhook processed successfully
 *       400:
 *         description: Invalid webhook signature
 */
// Special middleware for webhook - raw body needed for signature verification
router.post('/webhook', express.raw({ type: 'application/json' }), handleWebhook);

module.exports = router;
