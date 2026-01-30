const { executeQuery } = require('../config/database');
const { AppError } = require('../middleware/errorHandler');

class Job {
  static async create(jobData) {
    try {
      const {
        recruiter_id,
        title,
        description,
        requirements,
        skills,
        experience_level,
        job_type,
        salary_min,
        salary_max,
        location,
        remote
      } = jobData;

      const result = await executeQuery(
        `INSERT INTO jobs (recruiter_id, title, description, requirements, skills, experience_level, job_type, salary_min, salary_max, location, remote) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          recruiter_id,
          title,
          description,
          requirements,
          JSON.stringify(skills || []),
          experience_level,
          job_type,
          salary_min,
          salary_max,
          location,
          remote || false
        ]
      );

      return await this.findById(result.insertId);
    } catch (error) {
      throw error;
    }
  }

  static async findById(id) {
    const jobs = await executeQuery(
      `SELECT j.*, u.first_name, u.last_name, u.company_name, u.email as recruiter_email
       FROM jobs j 
       JOIN users u ON j.recruiter_id = u.id 
       WHERE j.id = ?`,
      [id]
    );

    if (jobs.length === 0) {
      return null;
    }

    const job = jobs[0];
    // Parse JSON fields
    job.skills = JSON.parse(job.skills || '[]');
    
    return job;
  }

  static async findAll(filters = {}) {
    let query = `
      SELECT j.*, u.first_name, u.last_name, u.company_name,
             (SELECT COUNT(*) FROM applications WHERE job_id = j.id) as application_count
      FROM jobs j 
      JOIN users u ON j.recruiter_id = u.id
    `;
    const params = [];
    const conditions = [];

    // Filter by status (default to active jobs)
    if (filters.status) {
      conditions.push('j.status = ?');
      params.push(filters.status);
    } else {
      conditions.push('j.status = ?');
      params.push('active');
    }

    // Filter by recruiter
    if (filters.recruiter_id) {
      conditions.push('j.recruiter_id = ?');
      params.push(filters.recruiter_id);
    }

    // Filter by experience level
    if (filters.experience_level) {
      conditions.push('j.experience_level = ?');
      params.push(filters.experience_level);
    }

    // Filter by job type
    if (filters.job_type) {
      conditions.push('j.job_type = ?');
      params.push(filters.job_type);
    }

    // Filter by remote
    if (filters.remote !== undefined) {
      conditions.push('j.remote = ?');
      params.push(filters.remote);
    }

    // Salary range filter
    if (filters.min_salary) {
      conditions.push('j.salary_max >= ?');
      params.push(filters.min_salary);
    }

    if (filters.max_salary) {
      conditions.push('j.salary_min <= ?');
      params.push(filters.max_salary);
    }

    // Location filter
    if (filters.location) {
      conditions.push('(j.location LIKE ? OR j.remote = 1)');
      params.push(`%${filters.location}%`);
    }

    // Search functionality
    if (filters.search) {
      conditions.push('(j.title LIKE ? OR j.description LIKE ? OR j.requirements LIKE ?)');
      const searchTerm = `%${filters.search}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }

    // Skills filter
    if (filters.skills && filters.skills.length > 0) {
      const skillConditions = filters.skills.map(skill => `JSON_CONTAINS(j.skills, ?)`);
      conditions.push(`(${skillConditions.join(' OR ')})`);
      filters.skills.forEach(skill => {
        params.push(JSON.stringify(skill));
      });
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    // Sorting
    const sortBy = filters.sort_by || 'created_at';
    const sortOrder = filters.sort_order || 'DESC';
    query += ` ORDER BY j.${sortBy} ${sortOrder}`;

    // Pagination
    if (filters.limit) {
      query += ' LIMIT ?';
      params.push(parseInt(filters.limit));
      
      if (filters.offset) {
        query += ' OFFSET ?';
        params.push(parseInt(filters.offset));
      }
    }

    const jobs = await executeQuery(query, params);
    
    // Parse JSON fields for each job
    return jobs.map(job => ({
      ...job,
      skills: JSON.parse(job.skills || '[]')
    }));
  }

  static async update(id, updateData) {
    try {
      const allowedFields = [
        'title', 'description', 'requirements', 'skills', 
        'experience_level', 'job_type', 'salary_min', 'salary_max', 
        'location', 'remote', 'status'
      ];
      const updates = [];
      const values = [];

      // Build dynamic update query
      Object.keys(updateData).forEach(key => {
        if (allowedFields.includes(key) && updateData[key] !== undefined) {
          if (key === 'skills') {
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
        `UPDATE jobs SET ${updates.join(', ')} WHERE id = ?`,
        values
      );

      return await this.findById(id);
    } catch (error) {
      throw error;
    }
  }

  static async delete(id) {
    // Check if job exists and get recruiter_id
    const job = await this.findById(id);
    if (!job) {
      throw new AppError('Job not found', 404);
    }

    const result = await executeQuery('DELETE FROM jobs WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  static async getApplications(jobId) {
    const applications = await executeQuery(`
      SELECT a.*, u.first_name, u.last_name, u.email,
             e.score, e.match_percentage, e.status as evaluation_status
      FROM applications a
      JOIN users u ON a.user_id = u.id
      LEFT JOIN evaluations e ON a.evaluation_id = e.id
      WHERE a.job_id = ?
      ORDER BY a.applied_at DESC
    `, [jobId]);

    return applications;
  }

  static async getStats(recruiterId) {
    const stats = await executeQuery(`
      SELECT 
        COUNT(*) as total_jobs,
        COUNT(CASE WHEN status = 'active' THEN 1 END) as active_jobs,
        COUNT(CASE WHEN status = 'closed' THEN 1 END) as closed_jobs,
        (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.recruiter_id = ?) as total_applications,
        (SELECT COUNT(*) FROM applications a JOIN jobs j ON a.job_id = j.id WHERE j.recruiter_id = ? AND a.status = 'shortlisted') as shortlisted_applications
      FROM jobs WHERE recruiter_id = ?
    `, [recruiterId, recruiterId, recruiterId]);

    return stats[0] || {
      total_jobs: 0,
      active_jobs: 0,
      closed_jobs: 0,
      total_applications: 0,
      shortlisted_applications: 0
    };
  }

  static async searchJobs(searchQuery, filters = {}) {
    try {
      let query = `
        SELECT j.*, u.company_name,
               MATCH(j.title, j.description, j.requirements) AGAINST(? IN NATURAL LANGUAGE MODE) as relevance_score
        FROM jobs j 
        JOIN users u ON j.recruiter_id = u.id
        WHERE j.status = 'active'
        AND MATCH(j.title, j.description, j.requirements) AGAINST(? IN NATURAL LANGUAGE MODE)
      `;
      
      const params = [searchQuery, searchQuery];

      // Add additional filters
      if (filters.experience_level) {
        query += ' AND j.experience_level = ?';
        params.push(filters.experience_level);
      }

      if (filters.job_type) {
        query += ' AND j.job_type = ?';
        params.push(filters.job_type);
      }

      if (filters.remote !== undefined) {
        query += ' AND j.remote = ?';
        params.push(filters.remote);
      }

      query += ' ORDER BY relevance_score DESC, j.created_at DESC';

      if (filters.limit) {
        query += ' LIMIT ?';
        params.push(parseInt(filters.limit));
      }

      const jobs = await executeQuery(query, params);
      
      return jobs.map(job => ({
        ...job,
        skills: JSON.parse(job.skills || '[]')
      }));
    } catch (error) {
      console.error('Job search error:', error);
      // Fallback to basic search if full-text search fails
      return this.findAll({ ...filters, search: searchQuery });
    }
  }

  static async getSimilarJobs(jobId, limit = 5) {
    const job = await this.findById(jobId);
    if (!job) {
      return [];
    }

    try {
      const similarJobs = await executeQuery(`
        SELECT j.*, u.company_name,
               (CASE 
                 WHEN j.experience_level = ? THEN 30
                 WHEN j.job_type = ? THEN 20
                 WHEN j.remote = ? THEN 15
                 WHEN JSON_CONTAINS(j.skills, ?) THEN 25
                 ELSE 0
               END) as similarity_score
        FROM jobs j
        JOIN users u ON j.recruiter_id = u.id
        WHERE j.id != ? AND j.status = 'active'
        ORDER BY similarity_score DESC, j.created_at DESC
        LIMIT ?
      `, [
        job.experience_level,
        job.job_type,
        job.remote,
        JSON.stringify(job.skills[0] || ''),
        jobId,
        limit
      ]);

      return similarJobs.map(job => ({
        ...job,
        skills: JSON.parse(job.skills || '[]')
      }));
    } catch (error) {
      console.error('Similar jobs error:', error);
      return [];
    }
  }
}

module.exports = Job;
