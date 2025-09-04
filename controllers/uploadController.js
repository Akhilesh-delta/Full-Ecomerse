const multer = require('multer');
const { uploadToCloudinary, deleteFromCloudinary } = require('../config/cloudinary');
const pool = require('../config/database');
const path = require('path');

// Configure multer for file uploads
const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  // Check file type
  const allowedTypes = /jpeg|jpg|png|gif|webp|svg|pdf|doc|docx|txt/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype);

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only images and documents are allowed.'));
  }
};

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: fileFilter
});

// @desc    Upload single file
// @route   POST /api/upload/single
// @access  Private
const uploadSingle = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'No file provided'
      });
    }

    const { folder = 'general' } = req.body;
    
    // Upload to Cloudinary
    const result = await uploadToCloudinary(req.file.buffer, {
      folder: `powerstack/${folder}`,
      resource_type: 'auto',
      public_id: `${Date.now()}_${req.file.originalname.split('.')[0]}`
    });

    // Save file info to database
    const [insertResult] = await pool.execute(
      `INSERT INTO file_uploads (user_id, original_name, file_name, file_path, file_size, 
                                 file_type, cloudinary_public_id, folder) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.user.id,
        req.file.originalname,
        result.public_id,
        result.secure_url,
        req.file.size,
        req.file.mimetype,
        result.public_id,
        folder
      ]
    );

    res.status(201).json({
      success: true,
      message: 'File uploaded successfully',
      data: {
        id: insertResult.insertId,
        file_name: result.public_id,
        file_path: result.secure_url,
        file_size: req.file.size,
        file_type: req.file.mimetype,
        folder: folder,
        uploaded_at: new Date()
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Upload multiple files
// @route   POST /api/upload/multiple
// @access  Private
const uploadMultiple = async (req, res, next) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No files provided'
      });
    }

    const { folder = 'general' } = req.body;
    const uploadedFiles = [];
    const failedFiles = [];

    for (const file of req.files) {
      try {
        // Upload to Cloudinary
        const result = await uploadToCloudinary(file.buffer, {
          folder: `powerstack/${folder}`,
          resource_type: 'auto',
          public_id: `${Date.now()}_${file.originalname.split('.')[0]}`
        });

        // Save file info to database
        const [insertResult] = await pool.execute(
          `INSERT INTO file_uploads (user_id, original_name, file_name, file_path, file_size, 
                                     file_type, cloudinary_public_id, folder) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            req.user.id,
            file.originalname,
            result.public_id,
            result.secure_url,
            file.size,
            file.mimetype,
            result.public_id,
            folder
          ]
        );

        uploadedFiles.push({
          id: insertResult.insertId,
          file_name: result.public_id,
          file_path: result.secure_url,
          file_size: file.size,
          file_type: file.mimetype,
          original_name: file.originalname
        });
      } catch (error) {
        failedFiles.push({
          original_name: file.originalname,
          error: error.message
        });
      }
    }

    res.status(201).json({
      success: true,
      message: `${uploadedFiles.length} file(s) uploaded successfully`,
      data: {
        uploaded_files: uploadedFiles,
        failed_files: failedFiles,
        total_uploaded: uploadedFiles.length,
        total_failed: failedFiles.length
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get user's uploaded files
// @route   GET /api/upload/files
// @access  Private
const getUserFiles = async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 20;
    const offset = (page - 1) * limit;
    const folder = req.query.folder || '';
    const file_type = req.query.file_type || '';

    let whereClause = 'WHERE user_id = ?';
    const queryParams = [req.user.id];

    if (folder) {
      whereClause += ' AND folder = ?';
      queryParams.push(folder);
    }

    if (file_type) {
      whereClause += ' AND file_type LIKE ?';
      queryParams.push(`${file_type}%`);
    }

    const [files] = await pool.execute(
      `SELECT * FROM file_uploads ${whereClause} 
       ORDER BY created_at DESC 
       LIMIT ? OFFSET ?`,
      [...queryParams, limit, offset]
    );

    const [totalCount] = await pool.execute(
      `SELECT COUNT(*) as total FROM file_uploads ${whereClause}`,
      queryParams
    );

    res.status(200).json({
      success: true,
      data: {
        files,
        pagination: {
          current_page: page,
          per_page: limit,
          total: totalCount[0].total,
          total_pages: Math.ceil(totalCount[0].total / limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete uploaded file
// @route   DELETE /api/upload/files/:id
// @access  Private
const deleteFile = async (req, res, next) => {
  try {
    const { id } = req.params;

    // Get file info
    const [files] = await pool.execute(
      'SELECT * FROM file_uploads WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (files.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'File not found'
      });
    }

    const file = files[0];

    // Delete from Cloudinary
    if (file.cloudinary_public_id) {
      await deleteFromCloudinary(file.cloudinary_public_id);
    }

    // Delete from database
    await pool.execute('DELETE FROM file_uploads WHERE id = ?', [id]);

    res.status(200).json({
      success: true,
      message: 'File deleted successfully'
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get file by ID
// @route   GET /api/upload/files/:id
// @access  Private
const getFileById = async (req, res, next) => {
  try {
    const { id } = req.params;

    const [files] = await pool.execute(
      'SELECT * FROM file_uploads WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (files.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'File not found'
      });
    }

    res.status(200).json({
      success: true,
      data: files[0]
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update file metadata
// @route   PUT /api/upload/files/:id
// @access  Private
const updateFileMetadata = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { folder, description, tags } = req.body;

    // Check if file exists and belongs to user
    const [files] = await pool.execute(
      'SELECT * FROM file_uploads WHERE id = ? AND user_id = ?',
      [id, req.user.id]
    );

    if (files.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'File not found'
      });
    }

    // Update file metadata
    const updates = [];
    const values = [];

    if (folder !== undefined) {
      updates.push('folder = ?');
      values.push(folder);
    }

    if (description !== undefined) {
      updates.push('description = ?');
      values.push(description);
    }

    if (tags !== undefined) {
      updates.push('tags = ?');
      values.push(JSON.stringify(tags));
    }

    if (updates.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'No valid fields to update'
      });
    }

    updates.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id);

    await pool.execute(
      `UPDATE file_uploads SET ${updates.join(', ')} WHERE id = ?`,
      values
    );

    // Get updated file
    const [updatedFiles] = await pool.execute(
      'SELECT * FROM file_uploads WHERE id = ?',
      [id]
    );

    res.status(200).json({
      success: true,
      message: 'File metadata updated successfully',
      data: updatedFiles[0]
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get file statistics
// @route   GET /api/upload/stats
// @access  Private
const getFileStats = async (req, res, next) => {
  try {
    // Total files and storage used
    const [totalStats] = await pool.execute(
      `SELECT COUNT(*) as total_files, SUM(file_size) as total_size 
       FROM file_uploads WHERE user_id = ?`,
      [req.user.id]
    );

    // Files by type
    const [typeStats] = await pool.execute(
      `SELECT 
         CASE 
           WHEN file_type LIKE 'image/%' THEN 'images'
           WHEN file_type LIKE 'video/%' THEN 'videos'
           WHEN file_type LIKE 'audio/%' THEN 'audio'
           WHEN file_type IN ('application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') THEN 'documents'
           ELSE 'others'
         END as category,
         COUNT(*) as count,
         SUM(file_size) as size
       FROM file_uploads 
       WHERE user_id = ?
       GROUP BY category`,
      [req.user.id]
    );

    // Files by folder
    const [folderStats] = await pool.execute(
      `SELECT folder, COUNT(*) as count, SUM(file_size) as size
       FROM file_uploads 
       WHERE user_id = ?
       GROUP BY folder
       ORDER BY count DESC`,
      [req.user.id]
    );

    // Recent uploads
    const [recentUploads] = await pool.execute(
      `SELECT original_name, file_type, file_size, created_at
       FROM file_uploads 
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 10`,
      [req.user.id]
    );

    res.status(200).json({
      success: true,
      data: {
        total_files: totalStats[0].total_files,
        total_size: totalStats[0].total_size || 0,
        size_formatted: formatFileSize(totalStats[0].total_size || 0),
        by_type: typeStats,
        by_folder: folderStats,
        recent_uploads: recentUploads
      }
    });
  } catch (error) {
    next(error);
  }
};

// Helper function to format file size
const formatFileSize = (bytes) => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

// Middleware exports
const uploadSingleMiddleware = upload.single('file');
const uploadMultipleMiddleware = upload.array('files', 10); // Max 10 files

module.exports = {
  uploadSingle,
  uploadMultiple,
  getUserFiles,
  deleteFile,
  getFileById,
  updateFileMetadata,
  getFileStats,
  uploadSingleMiddleware,
  uploadMultipleMiddleware
};
