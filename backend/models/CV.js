const fs = require('fs').promises;
const path = require('path');
const pdf = require('pdf-parse');
const { executeQuery } = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { parseCV } = require('../services/openaiService');

class CV {
  static async create(cvData) {
    try {
      const {
        user_id,
        filename,
        original_name,
        file_path,
        file_size,
        content,
        parsed_data
      } = cvData;

      const result = await executeQuery(
        `INSERT INTO cvs (user_id, filename, original_name, file_path, file_size, content, parsed_data, status) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          user_id,
          filename,
          original_name,
          file_path,
          file_size,
          content,
          JSON.stringify(parsed_data || {}),
          content ? 'completed' : 'processing'
        ]
      );

      return await this.findById(result.insertId);
    } catch (error) {
      throw error;
    }
  }

  static async findById(id) {
    const cvs = await executeQuery(
      `SELECT cv.*, u.first_name, u.last_name, u.email
       FROM cvs cv 
       JOIN users u ON cv.user_id = u.id 
       WHERE cv.id = ?`,
      [id]
    );

    if (cvs.length === 0) {
      return null;
    }

    const cv = cvs[0];
    // Parse JSON fields
    cv.parsed_data = JSON.parse(cv.parsed_data || '{}');
    
    return cv;
  }

  static async findByUserId(userId, filters = {}) {
    let query = `
      SELECT cv.*, 
             (SELECT COUNT(*) FROM applications WHERE cv_id = cv.id) as application_count
      FROM cvs cv 
      WHERE cv.user_id = ?
    `;
    const params = [userId];

    if (filters.status) {
      query += ' AND cv.status = ?';
      params.push(filters.status);
    }

    query += ' ORDER BY cv.created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(parseInt(filters.limit));
    }

    const cvs = await executeQuery(query, params);
    
    return cvs.map(cv => ({
      ...cv,
      parsed_data: JSON.parse(cv.parsed_data || '{}')
    }));
  }

  static async findAll(filters = {}) {
    let query = `
      SELECT cv.*, u.first_name, u.last_name, u.email
      FROM cvs cv 
      JOIN users u ON cv.user_id = u.id
    `;
    const params = [];
    const conditions = [];

    if (filters.status) {
      conditions.push('cv.status = ?');
      params.push(filters.status);
    }

    if (filters.user_id) {
      conditions.push('cv.user_id = ?');
      params.push(filters.user_id);
    }

    if (filters.search) {
      conditions.push('(cv.original_name LIKE ? OR cv.content LIKE ? OR u.first_name LIKE ? OR u.last_name LIKE ?)');
      const searchTerm = `%${filters.search}%`;
      params.push(searchTerm, searchTerm, searchTerm, searchTerm);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' ORDER BY cv.created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(parseInt(filters.limit));
      
      if (filters.offset) {
        query += ' OFFSET ?';
        params.push(parseInt(filters.offset));
      }
    }

    const cvs = await executeQuery(query, params);
    
    return cvs.map(cv => ({
      ...cv,
      parsed_data: JSON.parse(cv.parsed_data || '{}')
    }));
  }

  static async update(id, updateData) {
    try {
      const allowedFields = ['status', 'content', 'parsed_data'];
      const updates = [];
      const values = [];

      Object.keys(updateData).forEach(key => {
        if (allowedFields.includes(key) && updateData[key] !== undefined) {
          if (key === 'parsed_data') {
            updates.push(`${key} = ?`);
            values.push(JSON.stringify(updateData[key]));
          } else {
            updates.push(`${key} = ?`);
            values.push(updateData[key]);
          }
        }
      });

      if (updates.length === 0) {
        throw new AppError('No valid fields to update', 400);
      }

      values.push(id);

      await executeQuery(
        `UPDATE cvs SET ${updates.join(', ')} WHERE id = ?`,
        values
      );

      return await this.findById(id);
    } catch (error) {
      throw error;
    }
  }

  static async delete(id) {
    // Get CV info before deletion to remove file
    const cv = await this.findById(id);
    if (!cv) {
      throw new AppError('CV not found', 404);
    }

    // Delete file from filesystem
    try {
      await fs.unlink(cv.file_path);
    } catch (fileError) {
      console.warn('Failed to delete CV file:', fileError.message);
    }

    // Delete from database
    const result = await executeQuery('DELETE FROM cvs WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async extractTextFromPDF(filePath) {
    try {
      const dataBuffer = await fs.readFile(filePath);
      const data = await pdf(dataBuffer);
      return data.text;
    } catch (error) {
      console.error('PDF parsing error:', error);
      throw new AppError('Failed to extract text from PDF', 500);
    }
  }

  static async processCV(cvId) {
    try {
      const cv = await this.findById(cvId);
      if (!cv) {
        throw new AppError('CV not found', 404);
      }

      // Extract text from PDF if not already done
      if (!cv.content) {
        const content = await this.extractTextFromPDF(cv.file_path);
        await this.update(cvId, { content });
        cv.content = content;
      }

      // Parse CV content using AI
      try {
        const parsedData = await parseCV(cv.content);
        await this.update(cvId, { 
          parsed_data: parsedData,
          status: 'completed'
        });
        return await this.findById(cvId);
      } catch (aiError) {
        console.error('AI parsing failed:', aiError);
        // Mark as completed but without AI parsing
        await this.update(cvId, { status: 'completed' });
        return await this.findById(cvId);
      }
    } catch (error) {
      // Mark as failed
      await this.update(cvId, { status: 'failed' });
      throw error;
    }
  }

  static async getFileInfo(id) {
    const cv = await this.findById(id);
    if (!cv) {
      throw new AppError('CV not found', 404);
    }

    try {
      const stats = await fs.stat(cv.file_path);
      return {
        id: cv.id,
        filename: cv.original_name,
        size: stats.size,
        created: stats.birthtime,
        modified: stats.mtime,
        path: cv.file_path
      };
    } catch (error) {
      throw new AppError('Failed to get file info', 500);
    }
  }

  static async downloadCV(id) {
    const cv = await this.findById(id);
    if (!cv) {
      throw new AppError('CV not found', 404);
    }

    try {
      const fileBuffer = await fs.readFile(cv.file_path);
      return {
        buffer: fileBuffer,
        filename: cv.original_name,
        mimeType: 'application/pdf'
      };
    } catch (error) {
      throw new AppError('Failed to read CV file', 500);
    }
  }

  static async getCVStats(userId) {
    const stats = await executeQuery(`
      SELECT 
        COUNT(*) as total_cvs,
        COUNT(CASE WHEN status = 'completed' THEN 1 END) as processed_cvs,
        COUNT(CASE WHEN status = 'processing' THEN 1 END) as processing_cvs,
        COUNT(CASE WHEN status = 'failed' THEN 1 END) as failed_cvs,
        SUM(file_size) as total_size,
        AVG(file_size) as avg_size,
        MAX(created_at) as last_upload
      FROM cvs 
      WHERE user_id = ?
    `, [userId]);

    return stats[0] || {
      total_cvs: 0,
      processed_cvs: 0,
      processing_cvs: 0,
      failed_cvs: 0,
      total_size: 0,
      avg_size: 0,
      last_upload: null
    };
  }

  static async searchCVs(searchQuery, filters = {}) {
    let query = `
      SELECT cv.*, u.first_name, u.last_name, u.email,
             MATCH(cv.content) AGAINST(? IN NATURAL LANGUAGE MODE) as relevance_score
      FROM cvs cv 
      JOIN users u ON cv.user_id = u.id
      WHERE cv.status = 'completed'
      AND MATCH(cv.content) AGAINST(? IN NATURAL LANGUAGE MODE)
    `;
    
    const params = [searchQuery, searchQuery];

    if (filters.user_id) {
      query += ' AND cv.user_id = ?';
      params.push(filters.user_id);
    }

    query += ' ORDER BY relevance_score DESC, cv.created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(parseInt(filters.limit));
    }

    const cvs = await executeQuery(query, params);
    
    return cvs.map(cv => ({
      ...cv,
      parsed_data: JSON.parse(cv.parsed_data || '{}')
    }));
  }

  static async validateCVFile(filePath) {
    try {
      // Check if file exists
      const stats = await fs.stat(filePath);
      
      // Check file size (max 10MB)
      const maxSize = 10 * 1024 * 1024; // 10MB in bytes
      if (stats.size > maxSize) {
        throw new AppError('File size exceeds 10MB limit', 400);
      }

      // Check if it's a valid PDF by trying to parse it
      const dataBuffer = await fs.readFile(filePath);
      await pdf(dataBuffer);

      return true;
    } catch (error) {
      if (error instanceof AppError) {
        throw error;
      }
      throw new AppError('Invalid or corrupted PDF file', 400);
    }
  }
}

module.exports = CV;
