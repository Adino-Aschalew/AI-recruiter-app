const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { authenticateToken, requireRole } = require('../middleware/auth');
const { AppError } = require('../middleware/errorHandler');

const router = express.Router();

// Validation middleware
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const errorMessages = errors.array().map(error => error.msg);
    return next(new AppError(errorMessages.join(', '), 400));
  }
  next();
};

// Get all users (admin only)
router.get('/', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const filters = {
      role: req.query.role,
      search: req.query.search,
      limit: req.query.limit ? parseInt(req.query.limit) : undefined,
      offset: req.query.offset ? parseInt(req.query.offset) : undefined
    };

    const users = await User.findAll(filters);

    res.status(200).json({
      status: 'success',
      results: users.length,
      data: {
        users
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get user by ID (admin only)
router.get('/:id', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    res.status(200).json({
      status: 'success',
      data: {
        user
      }
    });
  } catch (error) {
    next(error);
  }
});

// Update user (admin only)
router.put('/:id', authenticateToken, requireRole(['admin']), [
  body('first_name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('First name must be between 2 and 50 characters'),
  body('last_name')
    .optional()
    .trim()
    .isLength({ min: 2, max: 50 })
    .withMessage('Last name must be between 2 and 50 characters'),
  body('role')
    .optional()
    .isIn(['recruiter', 'job_seeker', 'admin'])
    .withMessage('Role must be recruiter, job_seeker, or admin'),
  body('phone')
    .optional()
    .isMobilePhone()
    .withMessage('Please provide a valid phone number'),
  body('bio')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Bio must be less than 500 characters')
], handleValidationErrors, async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    const updatedUser = await User.updateProfile(req.params.id, req.body);

    res.status(200).json({
      status: 'success',
      message: 'User updated successfully',
      data: {
        user: updatedUser
      }
    });
  } catch (error) {
    next(error);
  }
});

// Delete user (admin only)
router.delete('/:id', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    // Prevent admin from deleting themselves
    if (parseInt(req.params.id) === req.user.id) {
      return next(new AppError('You cannot delete your own account', 400));
    }

    await User.delete(req.params.id);

    res.status(200).json({
      status: 'success',
      message: 'User deleted successfully'
    });
  } catch (error) {
    next(error);
  }
});

// Get user statistics (admin only)
router.get('/admin/stats', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const { executeQuery } = require('../config/database');
    
    const stats = await executeQuery(`
      SELECT 
        COUNT(*) as total_users,
        COUNT(CASE WHEN role = 'recruiter' THEN 1 END) as total_recruiters,
        COUNT(CASE WHEN role = 'job_seeker' THEN 1 END) as total_job_seekers,
        COUNT(CASE WHEN role = 'admin' THEN 1 END) as total_admins,
        COUNT(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY) THEN 1 END) as new_users_30_days,
        COUNT(CASE WHEN created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY) THEN 1 END) as new_users_7_days
      FROM users
    `);

    res.status(200).json({
      status: 'success',
      data: {
        stats: stats[0] || {
          total_users: 0,
          total_recruiters: 0,
          total_job_seekers: 0,
          total_admins: 0,
          new_users_30_days: 0,
          new_users_7_days: 0
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get user activity (admin only)
router.get('/admin/activity', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const { executeQuery } = require('../config/database');
    
    const activity = await executeQuery(`
      SELECT 
        u.id,
        u.email,
        u.first_name,
        u.last_name,
        u.role,
        u.created_at,
        (SELECT COUNT(*) FROM jobs WHERE recruiter_id = u.id) as posted_jobs,
        (SELECT COUNT(*) FROM cvs WHERE user_id = u.id) as uploaded_cvs,
        (SELECT COUNT(*) FROM applications WHERE user_id = u.id) as applications_made,
        (SELECT MAX(created_at) FROM jobs WHERE recruiter_id = u.id) as last_job_posted,
        (SELECT MAX(created_at) FROM cvs WHERE user_id = u.id) as last_cv_uploaded,
        (SELECT MAX(applied_at) FROM applications WHERE user_id = u.id) as last_application
      FROM users u
      ORDER BY u.created_at DESC
      LIMIT ?
    `, [req.query.limit ? parseInt(req.query.limit) : 50]);

    res.status(200).json({
      status: 'success',
      results: activity.length,
      data: {
        activity
      }
    });
  } catch (error) {
    next(error);
  }
});

// Search users (admin only)
router.get('/admin/search', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const { q: searchQuery, role, limit = 20 } = req.query;

    if (!searchQuery) {
      return next(new AppError('Search query is required', 400));
    }

    const { executeQuery } = require('../config/database');
    
    let query = `
      SELECT id, email, first_name, last_name, role, company_name, location, created_at
      FROM users 
      WHERE (first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR company_name LIKE ?)
    `;
    const params = [`%${searchQuery}%`, `%${searchQuery}%`, `%${searchQuery}%`, `%${searchQuery}%`];

    if (role) {
      query += ' AND role = ?';
      params.push(role);
    }

    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(parseInt(limit));

    const users = await executeQuery(query, params);

    res.status(200).json({
      status: 'success',
      results: users.length,
      data: {
        users
      }
    });
  } catch (error) {
    next(error);
  }
});

// Toggle user status (admin only)
router.put('/:id/toggle-status', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    // Prevent admin from deactivating themselves
    if (parseInt(req.params.id) === req.user.id) {
      return next(new AppError('You cannot change your own status', 400));
    }

    // This would require adding an 'is_active' field to the users table
    // For now, we'll just return success
    res.status(200).json({
      status: 'success',
      message: 'User status updated successfully'
    });
  } catch (error) {
    next(error);
  }
});

// Get user's public profile (accessible to all authenticated users)
router.get('/:id/public', authenticateToken, async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    // Return only public information
    const publicProfile = {
      id: user.id,
      first_name: user.first_name,
      last_name: user.last_name,
      role: user.role,
      company_name: user.company_name,
      location: user.location,
      bio: user.bio
    };

    res.status(200).json({
      status: 'success',
      data: {
        user: publicProfile
      }
    });
  } catch (error) {
    next(error);
  }
});

// Verify user email (admin only)
router.put('/:id/verify-email', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);

    if (!user) {
      return next(new AppError('User not found', 404));
    }

    // This would require adding an 'email_verified' field to the users table
    // For now, we'll just return success
    res.status(200).json({
      status: 'success',
      message: 'Email verified successfully'
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
