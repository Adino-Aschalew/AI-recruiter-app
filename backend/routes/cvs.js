const express = require('express');
const multer = require('multer');
const path = require('path');
const CV = require('../models/CV');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { uploadSingle } = require('../middleware/upload');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

// Upload CV (job seekers only)
router.post('/upload', 
  authenticateToken, 
  requireRole(['job_seeker']), 
  uploadSingle('cv'),
  async (req, res, next) => {
    try {
      if (!req.file) {
        return next(new AppError('No file uploaded', 400));
      }

      const cvData = {
        user_id: req.user.id,
        filename: req.file.filename,
        original_name: req.file.originalname,
        file_path: req.file.path,
        file_size: req.file.size
      };

      // Create CV record
      const cv = await CV.create(cvData);

      // Process CV asynchronously (extract text and parse with AI)
      CV.processCV(cv.id).catch(error => {
        console.error('CV processing error:', error);
      });

      res.status(201).json({
        status: 'success',
        message: 'CV uploaded successfully and is being processed',
        data: {
          cv: {
            id: cv.id,
            filename: cv.original_name,
            file_size: cv.file_size,
            status: cv.status,
            created_at: cv.created_at
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }
);

// Get all CVs for a user
router.get('/my-cvs', authenticateToken, requireRole(['job_seeker']), async (req, res, next) => {
  try {
    const filters = {
      status: req.query.status,
      limit: req.query.limit ? parseInt(req.query.limit) : undefined
    };

    const cvs = await CV.findByUserId(req.user.id, filters);

    res.status(200).json({
      status: 'success',
      results: cvs.length,
      data: {
        cvs
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get CV by ID
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const cv = await CV.findById(req.params.id);

    if (!cv) {
      return next(new AppError('CV not found', 404));
    }

    // Check if user owns the CV or is a recruiter viewing an applied CV
    if (cv.user_id !== req.user.id && req.user.role !== 'recruiter') {
      return next(new AppError('Access denied', 403));
    }

    res.status(200).json({
      status: 'success',
      data: {
        cv
      }
    });
  } catch (error) {
    next(error);
  }
});

// Update CV status or notes
router.put('/:id', authenticateToken, async (req, res, next) => {
  try {
    const cv = await CV.findById(req.params.id);

    if (!cv) {
      return next(new AppError('CV not found', 404));
    }

    // Only the owner can update their CV
    if (cv.user_id !== req.user.id) {
      return next(new AppError('Access denied', 403));
    }

    const allowedFields = ['status'];
    const updateData = {};

    Object.keys(req.body).forEach(key => {
      if (allowedFields.includes(key)) {
        updateData[key] = req.body[key];
      }
    });

    if (Object.keys(updateData).length === 0) {
      return next(new AppError('No valid fields to update', 400));
    }

    const updatedCV = await CV.update(req.params.id, updateData);

    res.status(200).json({
      status: 'success',
      message: 'CV updated successfully',
      data: {
        cv: updatedCV
      }
    });
  } catch (error) {
    next(error);
  }
});

// Delete CV
router.delete('/:id', authenticateToken, async (req, res, next) => {
  try {
    const cv = await CV.findById(req.params.id);

    if (!cv) {
      return next(new AppError('CV not found', 404));
    }

    // Only the owner can delete their CV
    if (cv.user_id !== req.user.id) {
      return next(new AppError('Access denied', 403));
    }

    await CV.delete(req.params.id);

    res.status(200).json({
      status: 'success',
      message: 'CV deleted successfully'
    });
  } catch (error) {
    next(error);
  }
});

// Download CV
router.get('/:id/download', authenticateToken, async (req, res, next) => {
  try {
    const cv = await CV.findById(req.params.id);

    if (!cv) {
      return next(new AppError('CV not found', 404));
    }

    // Check if user owns the CV or is a recruiter
    if (cv.user_id !== req.user.id && req.user.role !== 'recruiter') {
      return next(new AppError('Access denied', 403))
    }

    const fileData = await CV.downloadCV(req.params.id);

    res.setHeader('Content-Type', fileData.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileData.filename}"`);
    res.send(fileData.buffer);
  } catch (error) {
    next(error);
  }
});

// Get CV file info
router.get('/:id/info', authenticateToken, async (req, res, next) => {
  try {
    const cv = await CV.findById(req.params.id);

    if (!cv) {
      return next(new AppError('CV not found', 404));
    }

    // Check if user owns the CV or is a recruiter
    if (cv.user_id !== req.user.id && req.user.role !== 'recruiter') {
      return next(new AppError('Access denied', 403));
    }

    const fileInfo = await CV.getFileInfo(req.params.id);

    res.status(200).json({
      status: 'success',
      data: {
        file_info: fileInfo
      }
    });
  } catch (error) {
    next(error);
  }
});

// Process CV manually (re-parse with AI)
router.post('/:id/process', authenticateToken, async (req, res, next) => {
  try {
    const cv = await CV.findById(req.params.id);

    if (!cv) {
      return next(new AppError('CV not found', 404));
    }

    // Only the owner can process their CV
    if (cv.user_id !== req.user.id) {
      return next(new AppError('Access denied', 403));
    }

    const processedCV = await CV.processCV(req.params.id);

    res.status(200).json({
      status: 'success',
      message: 'CV processed successfully',
      data: {
        cv: processedCV
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get CV statistics for user
router.get('/stats/my-stats', authenticateToken, requireRole(['job_seeker']), async (req, res, next) => {
  try {
    const stats = await CV.getCVStats(req.user.id);

    res.status(200).json({
      status: 'success',
      data: {
        stats
      }
    });
  } catch (error) {
    next(error);
  }
});

// Search CVs (recruiters only)
router.get('/search/cvs', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    const { q: searchQuery, ...filters } = req.query;

    if (!searchQuery) {
      return next(new AppError('Search query is required', 400));
    }

    const cvs = await CV.searchCVs(searchQuery, filters);

    res.status(200).json({
      status: 'success',
      results: cvs.length,
      data: {
        cvs
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get all CVs (admin only - for management)
router.get('/admin/all-cvs', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const filters = {
      status: req.query.status,
      user_id: req.query.user_id,
      search: req.query.search,
      limit: req.query.limit ? parseInt(req.query.limit) : undefined,
      offset: req.query.offset ? parseInt(req.query.offset) : undefined
    };

    const cvs = await CV.findAll(filters);

    res.status(200).json({
      status: 'success',
      results: cvs.length,
      data: {
        cvs
      }
    });
  } catch (error) {
    next(error);
  }
});

// Validate uploaded file (without saving)
router.post('/validate', authenticateToken, uploadSingle('cv'), async (req, res, next) => {
  try {
    if (!req.file) {
      return next(new AppError('No file uploaded', 400));
    }

    // Validate the file
    await CV.validateCVFile(req.file.path);

    // Clean up the temporary file
    const fs = require('fs').promises;
    await fs.unlink(req.file.path);

    res.status(200).json({
      status: 'success',
      message: 'File is valid',
      data: {
        file_info: {
          original_name: req.file.originalname,
          size: req.file.size,
          mimetype: req.file.mimetype
        }
      }
    });
  } catch (error) {
    // Clean up the temporary file on error
    if (req.file) {
      const fs = require('fs').promises;
      fs.unlink(req.file.path).catch(() => {});
    }
    next(error);
  }
});

module.exports = router;
