const { executeQuery } = require('../config/database');
const { AppError } = require('../middleware/errorHandler');
const { evaluateCV } = require('../services/openaiService');

class Evaluation {
  static async create(evaluationData) {
    try {
      const {
        job_id,
        cv_id,
        score,
        match_percentage,
        strengths,
        weaknesses,
        recommendations,
        skill_match,
        experience_match,
        ai_analysis,
        recruiter_notes
      } = evaluationData;

      const result = await executeQuery(
        `INSERT INTO evaluations (job_id, cv_id, score, match_percentage, strengths, weaknesses, recommendations, skill_match, experience_match, ai_analysis, recruiter_notes) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          job_id,
          cv_id,
          score,
          match_percentage,
          JSON.stringify(strengths || []),
          JSON.stringify(weaknesses || []),
          JSON.stringify(recommendations || []),
          JSON.stringify(skill_match || {}),
          JSON.stringify(experience_match || {}),
          ai_analysis,
          recruiter_notes
        ]
      );

      return await this.findById(result.insertId);
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new AppError('Evaluation already exists for this job and CV combination', 400);
      }
      throw error;
    }
  }

  static async findById(id) {
    const evaluations = await executeQuery(
      `SELECT e.*, j.title as job_title, cv.original_name as cv_filename,
              u.first_name, u.last_name, u.email as candidate_email
       FROM evaluations e
       JOIN jobs j ON e.job_id = j.id
       JOIN cvs cv ON e.cv_id = cv.id
       JOIN users u ON cv.user_id = u.id
       WHERE e.id = ?`,
      [id]
    );

    if (evaluations.length === 0) {
      return null;
    }

    const evaluation = evaluations[0];
    // Parse JSON fields
    evaluation.strengths = JSON.parse(evaluation.strengths || '[]');
    evaluation.weaknesses = JSON.parse(evaluation.weaknesses || '[]');
    evaluation.recommendations = JSON.parse(evaluation.recommendations || '[]');
    evaluation.skill_match = JSON.parse(evaluation.skill_match || '{}');
    evaluation.experience_match = JSON.parse(evaluation.experience_match || '{}');
    
    return evaluation;
  }

  static async findByJobAndCV(jobId, cvId) {
    const evaluations = await executeQuery(
      'SELECT * FROM evaluations WHERE job_id = ? AND cv_id = ?',
      [jobId, cvId]
    );

    if (evaluations.length === 0) {
      return null;
    }

    const evaluation = evaluations[0];
    // Parse JSON fields
    evaluation.strengths = JSON.parse(evaluation.strengths || '[]');
    evaluation.weaknesses = JSON.parse(evaluation.weaknesses || '[]');
    evaluation.recommendations = JSON.parse(evaluation.recommendations || '[]');
    evaluation.skill_match = JSON.parse(evaluation.skill_match || '{}');
    evaluation.experience_match = JSON.parse(evaluation.experience_match || '{}');
    
    return evaluation;
  }

  static async findAll(filters = {}) {
    let query = `
      SELECT e.*, j.title as job_title, cv.original_name as cv_filename,
             u.first_name, u.last_name, u.email as candidate_email,
             comp.name as company_name
      FROM evaluations e
      JOIN jobs j ON e.job_id = j.id
      JOIN cvs cv ON e.cv_id = cv.id
      JOIN users u ON cv.user_id = u.id
      JOIN users comp ON j.recruiter_id = comp.id
    `;
    const params = [];
    const conditions = [];

    if (filters.job_id) {
      conditions.push('e.job_id = ?');
      params.push(filters.job_id);
    }

    if (filters.cv_id) {
      conditions.push('e.cv_id = ?');
      params.push(filters.cv_id);
    }

    if (filters.recruiter_id) {
      conditions.push('j.recruiter_id = ?');
      params.push(filters.recruiter_id);
    }

    if (filters.candidate_id) {
      conditions.push('cv.user_id = ?');
      params.push(filters.candidate_id);
    }

    if (filters.status) {
      conditions.push('e.status = ?');
      params.push(filters.status);
    }

    if (filters.min_score) {
      conditions.push('e.score >= ?');
      params.push(filters.min_score);
    }

    if (filters.max_score) {
      conditions.push('e.score <= ?');
      params.push(filters.max_score);
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    // Sorting
    const sortBy = filters.sort_by || 'created_at';
    const sortOrder = filters.sort_order || 'DESC';
    query += ` ORDER BY e.${sortBy} ${sortOrder}`;

    // Pagination
    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(parseInt(filters.limit));
      
      if (filters.offset) {
        query += ' OFFSET ?';
        params.push(parseInt(filters.offset));
      }
    }

    const evaluations = await executeQuery(query, params);
    
    return evaluations.map(evaluation => ({
      ...evaluation,
      strengths: JSON.parse(evaluation.strengths || '[]'),
      weaknesses: JSON.parse(evaluation.weaknesses || '[]'),
      recommendations: JSON.parse(evaluation.recommendations || '[]'),
      skill_match: JSON.parse(evaluation.skill_match || '{}'),
      experience_match: JSON.parse(evaluation.experience_match || '{}')
    }));
  }

  static async update(id, updateData) {
    try {
      const allowedFields = [
        'score', 'match_percentage', 'strengths', 'weaknesses', 
        'recommendations', 'skill_match', 'experience_match', 
        'ai_analysis', 'recruiter_notes', 'status'
      ];
      const updates = [];
      const values = [];

      Object.keys(updateData).forEach(key => {
        if (allowedFields.includes(key) && updateData[key] !== undefined) {
          if (['strengths', 'weaknesses', 'recommendations', 'skill_match', 'experience_match'].includes(key)) {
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
        `UPDATE evaluations SET ${updates.join(', ')} WHERE id = ?`,
        values
      );

      return await this.findById(id);
    } catch (error) {
      throw error;
    }
  }

  static async delete(id) {
    const result = await executeQuery('DELETE FROM evaluations WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async evaluateCV(cvId, jobId) {
    try {
      // Check if evaluation already exists
      const existing = await this.findByJobAndCV(jobId, cvId);
      if (existing) {
        return existing;
      }

      // Get CV and Job details
      const cvData = await executeQuery(`
        SELECT cv.*, u.first_name, u.last_name, u.email
        FROM cvs cv
        JOIN users u ON cv.user_id = u.id
        WHERE cv.id = ?
      `, [cvId]);

      const jobData = await executeQuery(`
        SELECT j.*, u.first_name, u.last_name, u.company_name
        FROM jobs j
        JOIN users u ON j.recruiter_id = u.id
        WHERE j.id = ?
      `, [jobId]);

      if (cvData.length === 0 || jobData.length === 0) {
        throw new AppError('CV or Job not found', 404);
      }

      const cv = cvData[0];
      const job = jobData[0];

      // Use AI to evaluate CV
      const evaluation = await evaluateCV(cv.content, job);

      // Create evaluation record
      const evaluationData = {
        job_id: jobId,
        cv_id: cvId,
        score: evaluation.overall_score,
        match_percentage: evaluation.match_percentage,
        strengths: evaluation.strengths,
        weaknesses: evaluation.weaknesses,
        recommendations: evaluation.recommendations,
        skill_match: evaluation.skill_match,
        experience_match: evaluation.experience_match,
        ai_analysis: evaluation.detailed_analysis
      };

      return await this.create(evaluationData);
    } catch (error) {
      console.error('CV evaluation error:', error);
      throw new AppError('Failed to evaluate CV', 500);
    }
  }

  static async getJobEvaluations(jobId, filters = {}) {
    let query = `
      SELECT e.*, cv.original_name as cv_filename,
             u.first_name, u.last_name, u.email as candidate_email,
             a.status as application_status, a.applied_at
      FROM evaluations e
      JOIN cvs cv ON e.cv_id = cv.id
      JOIN users u ON cv.user_id = u.id
      LEFT JOIN applications a ON e.cv_id = a.cv_id AND e.job_id = a.job_id
      WHERE e.job_id = ?
    `;
    const params = [jobId];

    if (filters.status) {
      query += ' AND e.status = ?';
      params.push(filters.status);
    }

    if (filters.min_score) {
      query += ' AND e.score >= ?';
      params.push(filters.min_score);
    }

    query += ' ORDER BY e.score DESC, e.created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(parseInt(filters.limit));
    }

    const evaluations = await executeQuery(query, params);
    
    return evaluations.map(evaluation => ({
      ...evaluation,
      strengths: JSON.parse(evaluation.strengths || '[]'),
      weaknesses: JSON.parse(evaluation.weaknesses || '[]'),
      recommendations: JSON.parse(evaluation.recommendations || '[]'),
      skill_match: JSON.parse(evaluation.skill_match || '{}'),
      experience_match: JSON.parse(evaluation.experience_match || '{}')
    }));
  }

  static async getCandidateEvaluations(candidateId, filters = {}) {
    let query = `
      SELECT e.*, j.title as job_title, j.company_name,
             comp.first_name as recruiter_first_name, comp.last_name as recruiter_last_name,
             a.status as application_status, a.applied_at
      FROM evaluations e
      JOIN jobs j ON e.job_id = j.id
      JOIN cvs cv ON e.cv_id = cv.id
      JOIN users comp ON j.recruiter_id = comp.id
      LEFT JOIN applications a ON e.cv_id = a.cv_id AND e.job_id = a.job_id
      WHERE cv.user_id = ?
    `;
    const params = [candidateId];

    if (filters.status) {
      query += ' AND e.status = ?';
      params.push(filters.status);
    }

    query += ' ORDER BY e.created_at DESC';

    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(parseInt(filters.limit));
    }

    const evaluations = await executeQuery(query, params);
    
    return evaluations.map(evaluation => ({
      ...evaluation,
      strengths: JSON.parse(evaluation.strengths || '[]'),
      weaknesses: JSON.parse(evaluation.weaknesses || '[]'),
      recommendations: JSON.parse(evaluation.recommendations || '[]'),
      skill_match: JSON.parse(evaluation.skill_match || '{}'),
      experience_match: JSON.parse(evaluation.experience_match || '{}')
    }));
  }

  static async getEvaluationStats(jobId) {
    const stats = await executeQuery(`
      SELECT 
        COUNT(*) as total_evaluations,
        AVG(score) as avg_score,
        AVG(match_percentage) as avg_match_percentage,
        MIN(score) as min_score,
        MAX(score) as max_score,
        COUNT(CASE WHEN status = 'shortlisted' THEN 1 END) as shortlisted_count,
        COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected_count,
        COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_count
      FROM evaluations 
      WHERE job_id = ?
    `, [jobId]);

    return stats[0] || {
      total_evaluations: 0,
      avg_score: 0,
      avg_match_percentage: 0,
      min_score: 0,
      max_score: 0,
      shortlisted_count: 0,
      rejected_count: 0,
      pending_count: 0
    };
  }

  static async batchEvaluate(jobId, cvIds) {
    const results = [];
    
    for (const cvId of cvIds) {
      try {
        const evaluation = await this.evaluateCV(cvId, jobId);
        results.push({ cvId, evaluation, success: true });
      } catch (error) {
        results.push({ cvId, error: error.message, success: false });
      }
    }

    return results;
  }

  static async getTopCandidates(jobId, limit = 10) {
    const evaluations = await executeQuery(`
      SELECT e.*, cv.original_name as cv_filename,
             u.first_name, u.last_name, u.email as candidate_email,
             a.status as application_status, a.applied_at
      FROM evaluations e
      JOIN cvs cv ON e.cv_id = cv.id
      JOIN users u ON cv.user_id = u.id
      LEFT JOIN applications a ON e.cv_id = a.cv_id AND e.job_id = a.job_id
      WHERE e.job_id = ?
      ORDER BY e.score DESC, e.match_percentage DESC
      LIMIT ?
    `, [jobId, limit]);

    return evaluations.map(evaluation => ({
      ...evaluation,
      strengths: JSON.parse(evaluation.strengths || '[]'),
      weaknesses: JSON.parse(evaluation.weaknesses || '[]'),
      recommendations: JSON.parse(evaluation.recommendations || '[]'),
      skill_match: JSON.parse(evaluation.skill_match || '{}'),
      experience_match: JSON.parse(evaluation.experience_match || '{}')
    }));
  }
}

module.exports = Evaluation;
