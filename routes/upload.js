const express = require('express');
const router = express.Router();

// Import controllers and middleware
const {
  uploadSingle,
  uploadMultiple,
  getUserFiles,
  deleteFile,
  getFileById,
  updateFileMetadata,
  getFileStats,
  uploadSingleMiddleware,
  uploadMultipleMiddleware
} = require('../controllers/uploadController');

// Import middleware
const { verifyToken } = require('../middleware/auth');
const { body, param, query, validationResult } = require('express-validator');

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

const validateFileId = [
  param('id')
    .isInt({ min: 1 })
    .withMessage('Valid file ID is required'),
  handleValidationErrors
];

const validateUpdateMetadata = [
  body('folder')
    .optional()
    .isLength({ min: 1, max: 50 })
    .withMessage('Folder name must be 1-50 characters'),
  body('description')
    .optional()
    .isLength({ max: 500 })
    .withMessage('Description must be less than 500 characters'),
  body('tags')
    .optional()
    .isArray()
    .withMessage('Tags must be an array'),
  body('tags.*')
    .optional()
    .isLength({ min: 1, max: 30 })
    .withMessage('Each tag must be 1-30 characters'),
  handleValidationErrors
];

const validatePagination = [
  query('page')
    .optional()
    .isInt({ min: 1 })
    .withMessage('Page must be a positive integer'),
  query('limit')
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage('Limit must be between 1 and 100'),
  handleValidationErrors
];

/**
 * @swagger
 * components:
 *   schemas:
 *     FileUpload:
 *       type: object
 *       properties:
 *         id:
 *           type: integer
 *           description: File ID
 *         user_id:
 *           type: integer
 *           description: User ID who uploaded the file
 *         original_name:
 *           type: string
 *           description: Original file name
 *         file_name:
 *           type: string
 *           description: Stored file name
 *         file_path:
 *           type: string
 *           description: File URL
 *         file_size:
 *           type: integer
 *           description: File size in bytes
 *         file_type:
 *           type: string
 *           description: MIME type
 *         cloudinary_public_id:
 *           type: string
 *           description: Cloudinary public ID
 *         folder:
 *           type: string
 *           description: Upload folder
 *         description:
 *           type: string
 *           description: File description
 *         tags:
 *           type: string
 *           description: JSON string of tags
 *         created_at:
 *           type: string
 *           format: date-time
 *         updated_at:
 *           type: string
 *           format: date-time
 */

/**
 * @swagger
 * /api/upload/single:
 *   post:
 *     summary: Upload a single file
 *     tags: [File Upload]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *                 description: File to upload
 *               folder:
 *                 type: string
 *                 description: Upload folder (optional)
 *     responses:
 *       201:
 *         description: File uploaded successfully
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
 *                     id:
 *                       type: integer
 *                     file_name:
 *                       type: string
 *                     file_path:
 *                       type: string
 *                     file_size:
 *                       type: integer
 *                     file_type:
 *                       type: string
 *                     folder:
 *                       type: string
 *                     uploaded_at:
 *                       type: string
 *       400:
 *         description: No file provided or invalid file type
 *       401:
 *         description: Unauthorized
 */
router.post('/single', verifyToken, uploadSingleMiddleware, uploadSingle);

/**
 * @swagger
 * /api/upload/multiple:
 *   post:
 *     summary: Upload multiple files
 *     tags: [File Upload]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             properties:
 *               files:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *                 description: Files to upload (max 10)
 *               folder:
 *                 type: string
 *                 description: Upload folder (optional)
 *     responses:
 *       201:
 *         description: Files uploaded successfully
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
 *                     uploaded_files:
 *                       type: array
 *                       items:
 *                         type: object
 *                     failed_files:
 *                       type: array
 *                       items:
 *                         type: object
 *                     total_uploaded:
 *                       type: integer
 *                     total_failed:
 *                       type: integer
 *       400:
 *         description: No files provided
 *       401:
 *         description: Unauthorized
 */
router.post('/multiple', verifyToken, uploadMultipleMiddleware, uploadMultiple);

/**
 * @swagger
 * /api/upload/files:
 *   get:
 *     summary: Get user's uploaded files
 *     tags: [File Upload]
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
 *         description: Files per page
 *       - in: query
 *         name: folder
 *         schema:
 *           type: string
 *         description: Filter by folder
 *       - in: query
 *         name: file_type
 *         schema:
 *           type: string
 *         description: Filter by file type (e.g., 'image', 'video')
 *     responses:
 *       200:
 *         description: Files retrieved successfully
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
 *                     files:
 *                       type: array
 *                       items:
 *                         $ref: '#/components/schemas/FileUpload'
 *                     pagination:
 *                       type: object
 *       401:
 *         description: Unauthorized
 */
router.get('/files', verifyToken, validatePagination, getUserFiles);

/**
 * @swagger
 * /api/upload/stats:
 *   get:
 *     summary: Get file upload statistics
 *     tags: [File Upload]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Statistics retrieved successfully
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
 *                     total_files:
 *                       type: integer
 *                     total_size:
 *                       type: integer
 *                     size_formatted:
 *                       type: string
 *                     by_type:
 *                       type: array
 *                     by_folder:
 *                       type: array
 *                     recent_uploads:
 *                       type: array
 *       401:
 *         description: Unauthorized
 */
router.get('/stats', verifyToken, getFileStats);

/**
 * @swagger
 * /api/upload/files/{id}:
 *   get:
 *     summary: Get file by ID
 *     tags: [File Upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: File ID
 *     responses:
 *       200:
 *         description: File retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   $ref: '#/components/schemas/FileUpload'
 *       404:
 *         description: File not found
 *       401:
 *         description: Unauthorized
 */
router.get('/files/:id', verifyToken, validateFileId, getFileById);

/**
 * @swagger
 * /api/upload/files/{id}:
 *   put:
 *     summary: Update file metadata
 *     tags: [File Upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: File ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               folder:
 *                 type: string
 *                 description: New folder name
 *               description:
 *                 type: string
 *                 description: File description
 *               tags:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: File tags
 *     responses:
 *       200:
 *         description: File metadata updated successfully
 *       404:
 *         description: File not found
 *       400:
 *         description: No valid fields to update
 *       401:
 *         description: Unauthorized
 */
router.put('/files/:id', verifyToken, validateFileId, validateUpdateMetadata, updateFileMetadata);

/**
 * @swagger
 * /api/upload/files/{id}:
 *   delete:
 *     summary: Delete uploaded file
 *     tags: [File Upload]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: integer
 *         description: File ID
 *     responses:
 *       200:
 *         description: File deleted successfully
 *       404:
 *         description: File not found
 *       401:
 *         description: Unauthorized
 */
router.delete('/files/:id', verifyToken, validateFileId, deleteFile);

module.exports = router;
