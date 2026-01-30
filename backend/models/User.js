const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { executeQuery } = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

class User {
  static async create(userData) {
    try {
      const {
        email,
        password,
        first_name,
        last_name,
        role,
        company_name,
        phone,
        location,
        bio
      } = userData;

      // Hash password
      const saltRounds = 12;
      const hashedPassword = await bcrypt.hash(password, saltRounds);

      // Insert user into database
      const result = await executeQuery(
        `INSERT INTO users (email, password, first_name, last_name, role, company_name, phone, location, bio) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [email, hashedPassword, first_name, last_name, role, company_name, phone, location, bio]
      );

      // Return user without password
      return await this.findById(result.insertId);
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new AppError('Email already exists', 400);
      }
      throw error;
    }
  }

  static async findById(id) {
    const users = await executeQuery(
      'SELECT id, email, first_name, last_name, role, company_name, phone, location, bio, created_at FROM users WHERE id = ?',
      [id]
    );
    return users[0] || null;
  }

  static async findByEmail(email) {
    const users = await executeQuery(
      'SELECT * FROM users WHERE email = ?',
      [email]
    );
    return users[0] || null;
  }

  static async authenticate(email, password) {
    const user = await this.findByEmail(email);
    
    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    const isPasswordValid = await bcrypt.compare(password, user.password);
    
    if (!isPasswordValid) {
      throw new AppError('Invalid email or password', 401);
    }

    // Remove password from user object
    delete user.password;
    return user;
  }

  static async generateToken(user) {
    const payload = {
      userId: user.id,
      email: user.email,
      role: user.role
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRE || '7d'
    });

    return token;
  }

  static async updateProfile(id, updateData) {
    try {
      const allowedFields = ['first_name', 'last_name', 'company_name', 'phone', 'location', 'bio'];
      const updates = [];
      const values = [];

      // Build dynamic update query
      Object.keys(updateData).forEach(key => {
        if (allowedFields.includes(key) && updateData[key] !== undefined) {
          updates.push(`${key} = ?`);
          values.push(updateData[key]);
        }
      });

      if (updates.length === 0) {
        throw new AppError('No valid fields to update', 400);
      }

      values.push(id);

      await executeQuery(
        `UPDATE users SET ${updates.join(', ')} WHERE id = ?`,
        values
      );

      return await this.findById(id);
    } catch (error) {
      throw error;
    }
  }

  static async updatePassword(id, currentPassword, newPassword) {
    try {
      // Get user with password
      const user = await executeQuery('SELECT * FROM users WHERE id = ?', [id]);
      
      if (!user[0]) {
        throw new AppError('User not found', 404);
      }

      // Verify current password
      const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user[0].password);
      
      if (!isCurrentPasswordValid) {
        throw new AppError('Current password is incorrect', 400);
      }

      // Hash new password
      const saltRounds = 12;
      const hashedNewPassword = await bcrypt.hash(newPassword, saltRounds);

      // Update password
      await executeQuery(
        'UPDATE users SET password = ? WHERE id = ?',
        [hashedNewPassword, id]
      );

      return true;
    } catch (error) {
      throw error;
    }
  }

  static async delete(id) {
    const result = await executeQuery('DELETE FROM users WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async findAll(filters = {}) {
    let query = 'SELECT id, email, first_name, last_name, role, company_name, location, created_at FROM users';
    const params = [];
    const conditions = [];

    if (filters.role) {
      conditions.push('role = ?');
      params.push(filters.role);
    }

    if (filters.search) {
      conditions.push('(first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR company_name LIKE ?)');
      const searchTerm = `%${filters.search}%`;
      params.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    // Add pagination
    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(parseInt(filters.limit));
      
      if (filters.offset) {
        query += ' OFFSET ?';
        params.push(parseInt(filters.offset));
      }
    }

    // Add ordering
    query += ' ORDER BY created_at DESC';

    const users = await executeQuery(query, params);
    return users;
  }

  static async getStats(id) {
    const stats = await executeQuery(`
      SELECT 
        (SELECT COUNT(*) FROM jobs WHERE recruiter_id = ?) as posted_jobs,
        (SELECT COUNT(*) FROM cvs WHERE user_id = ?) as uploaded_cvs,
        (SELECT COUNT(*) FROM applications WHERE user_id = ?) as applications_made,
        (SELECT COUNT(*) FROM jobs j JOIN applications a ON j.id = a.job_id WHERE j.recruiter_id = ?) as applications_received
    `, [id, id, id, id]);

    return stats[0] || {
      posted_jobs: 0,
      uploaded_cvs: 0,
      applications_made: 0,
      applications_received: 0
    };
  }

  static async verifyToken(token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await this.findById(decoded.userId);
      
      if (!user) {
        throw new AppError('User not found', 401);
      }

      return user;
    } catch (error) {
      if (error.name === 'JsonWebTokenError') {
        throw new AppError('Invalid token', 401);
      } else if (error.name === 'TokenExpiredError') {
        throw new AppError('Token expired', 401);
      }
      throw error;
    }
  }

  static async refreshToken(token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET, { ignoreExpiration: true });
      const user = await this.findById(decoded.userId);
      
      if (!user) {
        throw new AppError('User not found', 401);
      }

      // Generate new token
      return await this.generateToken(user);
    } catch (error) {
      throw new AppError('Failed to refresh token', 401);
    }
  }
}

module.exports = User;
