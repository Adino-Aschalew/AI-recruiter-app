const jwt = require('jsonwebtoken');
const { executeQuery } = require('../config/database');

// Authentication middleware
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1]; // Bearer TOKEN

    if (!token) {
      return res.status(401).json({ error: 'Access token required' });
    }

    // Verify JWT token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Get user from database
    const users = await executeQuery(
      'SELECT id, email, first_name, last_name, role, company_name FROM users WHERE id = ?',
      [decoded.userId]
    );

    if (users.length === 0) {
      return res.status(401).json({ error: 'Invalid token - user not found' });
    }

    req.user = users[0];
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError') {
      return res.status(403).json({ error: 'Invalid token' });
    } else if (error.name === 'TokenExpiredError') {
      return res.status(403).json({ error: 'Token expired' });
    }
    console.error('Auth middleware error:', error);
    return res.status(500).json({ error: 'Authentication failed' });
  }
};

// Role-based access control
const requireRole = (roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    next();
  };
};

// Check if user owns the resource
const checkResourceOwnership = async (req, res, next) => {
  try {
    const { resourceId, resourceType } = req.params;
    const userId = req.user.id;

    let query = '';
    let params = [];

    switch (resourceType) {
      case 'job':
        query = 'SELECT recruiter_id FROM jobs WHERE id = ?';
        params = [resourceId];
        break;
      case 'cv':
        query = 'SELECT user_id FROM cvs WHERE id = ?';
        params = [resourceId];
        break;
      case 'evaluation':
        query = `
          SELECT j.recruiter_id 
          FROM evaluations e 
          JOIN jobs j ON e.job_id = j.id 
          WHERE e.id = ?
        `;
        params = [resourceId];
        break;
      default:
        return res.status(400).json({ error: 'Invalid resource type' });
    }

    const results = await executeQuery(query, params);

    if (results.length === 0) {
      return res.status(404).json({ error: 'Resource not found' });
    }

    const resourceOwnerId = results[0].recruiter_id || results[0].user_id;

    if (resourceOwnerId !== userId && req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied - resource ownership required' });
    }

    next();
  } catch (error) {
    console.error('Resource ownership check error:', error);
    return res.status(500).json({ error: 'Failed to verify resource ownership' });
  }
};

// Optional authentication (doesn't fail if no token)
const optionalAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const users = await executeQuery(
        'SELECT id, email, first_name, last_name, role, company_name FROM users WHERE id = ?',
        [decoded.userId]
      );

      if (users.length > 0) {
        req.user = users[0];
      }
    }

    next();
  } catch (error) {
    // Don't fail the request, just continue without user context
    next();
  }
};

module.exports = {
  authenticateToken,
  requireRole,
  checkResourceOwnership,
  optionalAuth
};
