const express = require('express');
const router = express.Router();

// Import controllers
const {
  createReview,
  getProductReviews,
  getUserReviews,
  updateReview,
  deleteReview,
  markReviewHelpful,
  getAllReviews,
  approveReview,
  getReviewStatistics
} = require('../controllers/reviewController');

// Import middleware
const { verifyToken, requireAdmin } = require('../middleware/auth');
const {
  validateReview,
  validateId,
  validatePagination
} = require('../middleware/validation');

/**
 * @swagger
 * components:
 *   schemas:
 *     Review:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *           description: Review ID
 *         user_id:
 *           type: integer
 *           description: User ID who wrote the review
 *         product_id:
 *           type: integer
 *           description: Product ID being reviewed
 *         order_id:
 *           type: integer
 *           description: Order ID (for verified purchases)
 *         rating:
 *           type: integer
 *           minimum: 1
 *           maximum: 5
 *           description: Rating from 1 to 5 stars
 *         title:
 *           type: string
 *           description: Review title
 *         comment:
 *           type: string
 *           description: Review comment
 *         is_verified:
 *           type: boolean
 *           description: Whether this is a verified purchase review
 *         is_approved:
 *           type: boolean
 *           description: Whether the review is approved
 *         helpful_count:
 *           type: integer
 *           description: Number of users who found this review helpful
 *         first_name:
 *           type: string
 *           description: Reviewer's first name
 *         last_name:
 *           type: string
 *           description: Reviewer's last name
 *         profile_image:
 *           type: string
 *           description: Reviewer's profile image URL
 *         created_at:
 *           type: string
 *           format: date-time
 *           description: Review creation timestamp
 */

/**
 * @swagger
 * /api/reviews:
 *   post:
 *     summary: Create a product review
 *     tags: [Reviews]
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
 *               - rating
 *             properties:
 *               product_id:
 *                 type: integer
 *                 description: Product ID to review
 *               order_id:
 *                 type: integer
 *                 description: Order ID (for verified purchase)
 *               rating:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 5
 *                 description: Rating from 1 to 5 stars
 *               title:
 *                 type: string
 *                 description: Review title
 *               comment:
 *                 type: string
 *                 description: Review comment
 *     responses:
 *       201:
 *         description: Review created successfully
 *       400:
 *         description: Validation error or already reviewed
 *       404:
 *         description: Product not found
 *       401:
 *         description: Unauthorized
 */
router.post('/', verifyToken, validateReview, createReview);

/**
 * @swagger
 * /api/reviews/product/{productId}:
 *   get:
 *     summary: Get reviews for a product
 *     tags: [Reviews]
 *     parameters:
 *       - in: path
 *         name: productId
 *         required: true
 *         schema:
 *           type: integer
 *         description: Product ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Reviews per page
 *       - in: query
 *         name: sort
 *         schema:
 *           type: string
 *           enum: [newest, oldest, rating_high, rating_low, helpful]
 *         description: Sort order
 *     responses:
 *       200:
 *         description: Product reviews retrieved successfully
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
 *                     reviews:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/Review'
 *                     rating_distribution:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           rating:
 *                             type: integer
 *                           count:
 *                             type: integer
 *                     pagination:
 *                       type: object
 *       404:
 *         description: Product not found
 */
router.get('/product/:productId', validateId, validatePagination, getProductReviews);

/**
 * @swagger
 * /api/reviews/user:
 *   get:
 *     summary: Get current user's reviews
 *     tags: [Reviews]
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
 *         description: Reviews per page
 *     responses:
 *       200:
 *         description: User reviews retrieved successfully
 *       401:
 *         description: Unauthorized
 */
router.get('/user', verifyToken, validatePagination, getUserReviews);

/**
 * @swagger
 * /api/reviews/admin/all:
 *   get:
 *     summary: Get all reviews (Admin only)
 *     tags: [Reviews]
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
 *         description: Reviews per page
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [approved, pending, all]
 *         description: Filter by approval status
 *     responses:
 *       200:
 *         description: All reviews retrieved successfully
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Insufficient permissions
 */
router.get('/admin/all', verifyToken, requireAdmin, validatePagination, getAllReviews);

/**
 * @swagger
 * /api/reviews/admin/statistics:
 *   get:
 *     summary: Get review statistics (Admin only)
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Review statistics retrieved successfully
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
 *                     statistics:
 *                       type: object
 *                       properties:
 *                         total_reviews:
 *                           type: integer
 *                         approved_reviews:
 *                           type: integer
 *                         pending_reviews:
 *                           type: integer
 *                         average_rating:
 *                           type: number
 *                         verified_reviews:
 *                           type: integer
 *                     rating_distribution:
 *                       type: array
 *                     recent_reviews:
 *                       type: array
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Insufficient permissions
 */
router.get('/admin/statistics', verifyToken, requireAdmin, getReviewStatistics);

/**
 * @swagger
 * /api/reviews/{id}:
 *   put:
 *     summary: Update a review
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Review ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               rating:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 5
 *               title:
 *                 type: string
 *               comment:
 *                 type: string
 *     responses:
 *       200:
 *         description: Review updated successfully
 *       404:
 *         description: Review not found or not authorized
 *       401:
 *         description: Unauthorized
 */
router.put('/:id', verifyToken, validateId, validateReview, updateReview);

/**
 * @swagger
 * /api/reviews/{id}:
 *   delete:
 *     summary: Delete a review
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Review ID
 *     responses:
 *       200:
 *         description: Review deleted successfully
 *       404:
 *         description: Review not found
 *       403:
 *         description: Not authorized to delete this review
 *       401:
 *         description: Unauthorized
 */
router.delete('/:id', verifyToken, validateId, deleteReview);

/**
 * @swagger
 * /api/reviews/{id}/helpful:
 *   post:
 *     summary: Mark a review as helpful
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Review ID
 *     responses:
 *       200:
 *         description: Review marked as helpful
 *       400:
 *         description: Already marked as helpful
 *       404:
 *         description: Review not found
 *       401:
 *         description: Unauthorized
 */
router.post('/:id/helpful', verifyToken, validateId, markReviewHelpful);

/**
 * @swagger
 * /api/reviews/{id}/approve:
 *   put:
 *     summary: Approve or disapprove a review (Admin only)
 *     tags: [Reviews]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: Review ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - is_approved
 *             properties:
 *               is_approved:
 *                 type: boolean
 *                 description: Whether to approve the review
 *     responses:
 *       200:
 *         description: Review approval status updated
 *       404:
 *         description: Review not found
 *       401:
 *         description: Unauthorized
 *       403:
 *         description: Insufficient permissions
 */
router.put('/:id/approve', verifyToken, requireAdmin, validateId, approveReview);

module.exports = router;
