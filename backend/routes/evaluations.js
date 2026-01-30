const express = require('express');
const { body, validationResult } = require('express-validator');
const Evaluation = require('../models/Evaluation');
const CV = require('../models/CV');
const Job = require('../models/Job');
const { authenticateToken, requireRole } = require('../middleware/auth');
// const { aiRateLimit } = require('../middleware/rateLimiter');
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

// Evaluate CV against job (recruiters only)
router.post('/evaluate', authenticateToken, requireRole(['recruiter']), [
  body('cv_id')
    .isInt({ min: 1 })
    .withMessage('CV ID must be a positive integer'),
  body('job_id')
    .isInt({ min: 1 })
    .withMessage('Job ID must be a positive integer')
], handleValidationErrors, async (req, res, next) => {
  try {
    const { cv_id, job_id } = req.body;

    // Check if job belongs to recruiter
    const job = await Job.findById(job_id);
    if (!job) {
      return next(new AppError('Job not found', 404));
    }

    if (job.recruiter_id !== req.user.id) {
      return next(new AppError('You can only evaluate CVs for your own jobs', 403));
    }

    // Check if CV exists and is processed
    const cv = await CV.findById(cv_id);
    if (!cv) {
      return next(new AppError('CV not found', 404));
    }

    if (cv.status !== 'completed') {
      return next(new AppError('CV is not yet processed', 400));
    }

    // Perform evaluation
    const evaluation = await Evaluation.evaluateCV(cv_id, job_id);

    res.status(201).json({
      status: 'success',
      message: 'CV evaluated successfully',
      data: {
        evaluation
      }
    });
  } catch (error) {
    next(error);
  }
});

// Batch evaluate multiple CVs (recruiters only)
router.post('/batch-evaluate', authenticateToken, requireRole(['recruiter']), [
  body('job_id')
    .isInt({ min: 1 })
    .withMessage('Job ID must be a positive integer'),
  body('cv_ids')
    .isArray({ min: 1, max: 10 })
    .withMessage('CV IDs must be an array with 1-10 items'),
  body('cv_ids.*')
    .isInt({ min: 1 })
    .withMessage('Each CV ID must be a positive integer')
], handleValidationErrors, async (req, res, next) => {
  try {
    const { job_id, cv_ids } = req.body;

    // Check if job belongs to recruiter
    const job = await Job.findById(job_id);
    if (!job) {
      return next(new AppError('Job not found', 404));
    }

    if (job.recruiter_id !== req.user.id) {
      return next(new AppError('You can only evaluate CVs for your own jobs', 403));
    }

    // Perform batch evaluation
    const results = await Evaluation.batchEvaluate(job_id, cv_ids);

    res.status(200).json({
      status: 'success',
      message: 'Batch evaluation completed',
      data: {
        results,
        total_processed: results.length,
        successful: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get evaluation by ID
router.get('/:id', authenticateToken, async (req, res, next) => {
  try {
    const evaluation = await Evaluation.findById(req.params.id);

    if (!evaluation) {
      return next(new AppError('Evaluation not found', 404));
    }

    // Check access permissions
    const job = await Job.findById(evaluation.job_id);
    const cv = await CV.findById(evaluation.cv_id);

    if (job.recruiter_id !== req.user.id && cv.user_id !== req.user.id) {
      return next(new AppError('Access denied', 403));
    }

    res.status(200).json({
      status: 'success',
      data: {
        evaluation
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get evaluations for a job (recruiters only)
router.get('/job/:jobId', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    // Check if job belongs to recruiter
    const job = await Job.findById(req.params.jobId);
    if (!job) {
      return next(new AppError('Job not found', 404));
    }

    if (job.recruiter_id !== req.user.id) {
      return next(new AppError('You can only view evaluations for your own jobs', 403));
    }

    const filters = {
      status: req.query.status,
      min_score: req.query.min_score ? parseFloat(req.query.min_score) : undefined,
      limit: req.query.limit ? parseInt(req.query.limit) : undefined
    };

    const evaluations = await Evaluation.getJobEvaluations(req.params.jobId, filters);

    res.status(200).json({
      status: 'success',
      results: evaluations.length,
      data: {
        evaluations
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get evaluations for a candidate (job seekers only)
router.get('/candidate/:candidateId', authenticateToken, async (req, res, next) => {
  try {
    // Users can only view their own evaluations
    if (parseInt(req.params.candidateId) !== req.user.id) {
      return next(new AppError('Access denied', 403));
    }

    const filters = {
      status: req.query.status,
      limit: req.query.limit ? parseInt(req.query.limit) : undefined
    };

    const evaluations = await Evaluation.getCandidateEvaluations(req.params.candidateId, filters);

    res.status(200).json({
      status: 'success',
      results: evaluations.length,
      data: {
        evaluations
      }
    });
  } catch (error) {
    next(error);
  }
});

// Update evaluation (recruiters only)
router.put('/:id', authenticateToken, requireRole(['recruiter']), [
  body('recruiter_notes')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('Recruiter notes must be less than 2000 characters'),
  body('status')
    .optional()
    .isIn(['pending', 'reviewed', 'shortlisted', 'rejected'])
    .withMessage('Status must be pending, reviewed, shortlisted, or rejected')
], handleValidationErrors, async (req, res, next) => {
  try {
    const evaluation = await Evaluation.findById(req.params.id);

    if (!evaluation) {
      return next(new AppError('Evaluation not found', 404));
    }

    // Check if job belongs to recruiter
    const job = await Job.findById(evaluation.job_id);
    if (!job) {
      return next(new AppError('Job not found', 404));
    }

    if (job.recruiter_id !== req.user.id) {
      return next(new AppError('You can only update evaluations for your own jobs', 403));
    }

    const updatedEvaluation = await Evaluation.update(req.params.id, req.body);

    res.status(200).json({
      status: 'success',
      message: 'Evaluation updated successfully',
      data: {
        evaluation: updatedEvaluation
      }
    });
  } catch (error) {
    next(error);
  }
});

// Delete evaluation (recruiters only)
router.delete('/:id', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    const evaluation = await Evaluation.findById(req.params.id);

    if (!evaluation) {
      return next(new AppError('Evaluation not found', 404));
    }

    // Check if job belongs to recruiter
    const job = await Job.findById(evaluation.job_id);
    if (!job) {
      return next(new AppError('Job not found', 404));
    }

    if (job.recruiter_id !== req.user.id) {
      return next(new AppError('You can only delete evaluations for your own jobs', 403));
    }

    await Evaluation.delete(req.params.id);

    res.status(200).json({
      status: 'success',
      message: 'Evaluation deleted successfully'
    });
  } catch (error) {
    next(error);
  }
});

// Get top candidates for a job (recruiters only)
router.get('/job/:jobId/top-candidates', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    // Check if job belongs to recruiter
    const job = await Job.findById(req.params.jobId);
    if (!job) {
      return next(new AppError('Job not found', 404));
    }

    if (job.recruiter_id !== req.user.id) {
      return next(new AppError('You can only view candidates for your own jobs', 403));
    }

    const limit = req.query.limit ? parseInt(req.query.limit) : 10;
    const topCandidates = await Evaluation.getTopCandidates(req.params.jobId, limit);

    res.status(200).json({
      status: 'success',
      results: topCandidates.length,
      data: {
        candidates: topCandidates
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get evaluation statistics for a job (recruiters only)
router.get('/job/:jobId/stats', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    // Check if job belongs to recruiter
    const job = await Job.findById(req.params.jobId);
    if (!job) {
      return next(new AppError('Job not found', 404));
    }

    if (job.recruiter_id !== req.user.id) {
      return next(new AppError('You can only view statistics for your own jobs', 403));
    }

    const stats = await Evaluation.getEvaluationStats(req.params.jobId);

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

// Get all evaluations with filters (admin only)
router.get('/admin/all-evaluations', authenticateToken, requireRole(['admin']), async (req, res, next) => {
  try {
    const filters = {
      job_id: req.query.job_id,
      cv_id: req.query.cv_id,
      recruiter_id: req.query.recruiter_id,
      candidate_id: req.query.candidate_id,
      status: req.query.status,
      min_score: req.query.min_score ? parseFloat(req.query.min_score) : undefined,
      max_score: req.query.max_score ? parseFloat(req.query.max_score) : undefined,
      sort_by: req.query.sort_by || 'created_at',
      sort_order: req.query.sort_order || 'DESC',
      limit: req.query.limit ? parseInt(req.query.limit) : undefined,
      offset: req.query.offset ? parseInt(req.query.offset) : undefined
    };

    const evaluations = await Evaluation.findAll(filters);

    res.status(200).json({
      status: 'success',
      results: evaluations.length,
      data: {
        evaluations
      }
    });
  } catch (error) {
    next(error);
  }
});

// Search evaluations (recruiters only)
router.get('/search/evaluations', authenticateToken, requireRole(['recruiter']), async (req, res, next) => {
  try {
    const filters = {
      recruiter_id: req.user.id,
      status: req.query.status,
      min_score: req.query.min_score ? parseFloat(req.query.min_score) : undefined,
      max_score: req.query.max_score ? parseFloat(req.query.max_score) : undefined,
      sort_by: req.query.sort_by || 'created_at',
      sort_order: req.query.sort_order || 'DESC',
      limit: req.query.limit ? parseInt(req.query.limit) : undefined,
      offset: req.query.offset ? parseInt(req.query.offset) : undefined
    };

    const evaluations = await Evaluation.findAll(filters);

    res.status(200).json({
      status: 'success',
      results: evaluations.length,
      data: {
        evaluations
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
