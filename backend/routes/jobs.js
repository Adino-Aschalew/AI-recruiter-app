const express = require('express');
const { body, validationResult } = require('express-validator');
const Job = require('../models/Job');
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

// Create a new job (recruiters only)
router.post('/', authenticateToken, requireRole(['recruiter']), [
  body('title')
    .trim()
    .isLength({ min: 5, max: 255 })
    .withMessage('Job title must be between 5 and 255 characters'),
  body('description')
    .trim()
    .isLength({ min: 20, max: 5000 })
    .withMessage('Job description must be between 20 and 5000 characters'),
  body('requirements')
    .trim()
    .isLength({ min: 10, max: 3000 })
    .withMessage('Job requirements must be between 10 and 3000 characters'),
  body('experience_level')
    .isIn(['entry', 'mid', 'senior', 'executive'])
    .withMessage('Experience level must be entry, mid, senior, or executive'),
  body('job_type')
    .isIn(['full_time', 'part_time', 'contract', 'internship', 'remote'])
    .withMessage('Job type must be full_time, part_time, contract, internship, or remote'),
  body('skills')
    .isArray()
    .withMessage('Skills must be an array'),
  body('salary_min')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Minimum salary must be a positive number'),
  body('salary_max')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Maximum salary must be a positive number'),
  body('location')
    .optional()
    .trim()
    .isLength({ max: 255 })
    .withMessage('Location must be less than 255 characters')
], handleValidationErrors, async (req, res, next) => {
  try {
    const jobData = {
      ...req.body,
      recruiter_id: req.user.id
    };

    // Validate salary range
    if (jobData.salary_min && jobData.salary_max) {
      if (parseFloat(jobData.salary_min) > parseFloat(jobData.salary_max)) {
        return next(new AppError('Minimum salary cannot be greater than maximum salary', 400));
      }
    }

    const job = await Job.create(jobData);

    res.status(201).json({
      status: 'success',
      message: 'Job created successfully',
      data: {
        job
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get all jobs with filters
router.get('/', async (req, res, next) => {
  try {
    const filters = {
      status: req.query.status || 'active',
      search: req.query.search,
      experience_level: req.query.experience_level,
      job_type: req.query.job_type,
      location: req.query.location,
      remote: req.query.remote === 'true' ? true : req.query.remote === 'false' ? false : undefined,
      min_salary: req.query.min_salary ? parseFloat(req.query.min_salary) : undefined,
      max_salary: req.query.max_salary ? parseFloat(req.query.max_salary) : undefined,
      skills: req.query.skills ? (Array.isArray(req.query.skills) ? req.query.skills : [req.query.skills]) : undefined,
      sort_by: req.query.sort_by || 'created_at',
      sort_order: req.query.sort_order || 'DESC',
      limit: req.query.limit ? parseInt(req.query.limit) : undefined,
      offset: req.query.offset ? parseInt(req.query.offset) : undefined
    };

    const jobs = await Job.findAll(filters);

    res.status(200).json({
      status: 'success',
      results: jobs.length,
      data: {
        jobs
      }
    });
  } catch (error) {
    next(error);
  }
});

// Search jobs with full-text search
router.get('/search', async (req, res, next) => {
  try {
    const { q: searchQuery, ...filters } = req.query;

    if (!searchQuery) {
      return next(new AppError('Search query is required', 400));
    }

    const jobs = await Job.searchJobs(searchQuery, filters);

    res.status(200).json({
      status: 'success',
      results: jobs.length,
      data: {
        jobs
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get job by ID
router.get('/:id', async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);

    if (!job) {
      return next(new AppError('Job not found', 404));
    }

    res.status(200).json({
      status: 'success',
      data: {
        job
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get similar jobs
router.get('/:id/similar', async (req, res, next) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit) : 5;
    const similarJobs = await Job.getSimilarJobs(req.params.id, limit);

    res.status(200).json({
      status: 'success',
      results: similarJobs.length,
      data: {
        jobs: similarJobs
      }
    });
  } catch (error) {
    next(error);
  }
});

// Update job (recruiters only)
router.put('/:id', authenticateToken, requireRole(['recruiter']), [
  body('title')
    .optional()
    .trim()
    .isLength({ min: 5, max: 255 })
    .withMessage('Job title must be between 5 and 255 characters'),
  body('description')
    .optional()
    .trim()
    .isLength({ min: 20, max: 5000 })
    .withMessage('Job description must be between 20 and 5000 characters'),
  body('requirements')
    .optional()
    .trim()
    .isLength({ min: 10, max: 3000 })
    .withMessage('Job requirements must be between 10 and 3000 characters'),
  body('experience_level')
    .optional()
    .isIn(['entry', 'mid', 'senior', 'executive'])
    .withMessage('Experience level must be entry, mid, senior, or executive'),
  body('job_type')
    .optional()
    .isIn(['full_time', 'part_time', 'contract', 'internship', 'remote'])
    .withMessage('Job type must be full_time, part_time, contract, internship, or remote'),
  body('skills')
    .optional()
    .isArray()
    .withMessage('Skills must be an array'),
  body('salary_min')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Minimum salary must be a positive number'),
  body('salary_max')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('Maximum salary must be a positive number'),
  body('location')
    .optional()
    .trim()
    .isLength({ max: 255 })
    .withMessage('Location must be less than 255 characters'),
  body('status')
    .optional()
    .isIn(['active', 'inactive', 'closed'])
    .withMessage('Status must be active, inactive, or closed')
], handleValidationErrors, async (req, res, next) => {
  try {
    // Check if job exists and belongs to recruiter
    const existingJob = await Job.findById(req.params.id);
    
    if (!existingJob) {
      return next(new AppError('Job not found', 404));
    }

    if (existingJob.recruiter_id !== req.user.id) {
      return next(new AppError('You can only update your own jobs', 403));
    }

    // Validate salary range if both are provided
    const { salary_min, salary_max } = req.body;
    if (salary_min && salary_max) {
      if (parseFloat(salary_min) > parseFloat(salary_max)) {
        return next(new AppError('Minimum salary cannot be greater than maximum salary', 400));
      }
    }

    const updatedJob = await Job.update(req.params.id, req.body);

    res.status(200).json({
      status: 'success',
      message: 'Job updated successfully',
      data: {
        job: updatedJob
      }
    });
  } catch (error) {
    next(error);
  }
});

// Delete job (recruiters only)
router.delete('/:id', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    // Check if job exists and belongs to recruiter
    const existingJob = await Job.findById(req.params.id);
    
    if (!existingJob) {
      return next(new AppError('Job not found', 404));
    }

    if (existingJob.recruiter_id !== req.user.id) {
      return next(new AppError('You can only delete your own jobs', 403));
    }

    await Job.delete(req.params.id);

    res.status(200).json({
      status: 'success',
      message: 'Job deleted successfully'
    });
  } catch (error) {
    next(error);
  }
});

// Get job applications (recruiters only)
router.get('/:id/applications', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    // Check if job exists and belongs to recruiter
    const existingJob = await Job.findById(req.params.id);
    
    if (!existingJob) {
      return next(new AppError('Job not found', 404));
    }

    if (existingJob.recruiter_id !== req.user.id) {
      return next(new AppError('You can only view applications for your own jobs', 403));
    }

    const applications = await Job.getApplications(req.params.id);

    res.status(200).json({
      status: 'success',
      results: applications.length,
      data: {
        applications
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get recruiter's jobs
router.get('/recruiter/my-jobs', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    const filters = {
      recruiter_id: req.user.id,
      status: req.query.status,
      search: req.query.search,
      experience_level: req.query.experience_level,
      job_type: req.query.job_type,
      limit: req.query.limit ? parseInt(req.query.limit) : undefined,
      offset: req.query.offset ? parseInt(req.query.offset) : undefined,
      sort_by: req.query.sort_by || 'created_at',
      sort_order: req.query.sort_order || 'DESC'
    };

    const jobs = await Job.findAll(filters);

    res.status(200).json({
      status: 'success',
      results: jobs.length,
      data: {
        jobs
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get job statistics for recruiter
router.get('/recruiter/stats', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    const stats = await Job.getStats(req.user.id);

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

module.exports = router;
