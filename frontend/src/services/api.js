import axios from 'axios';

// Base API configuration
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// Create axios instance
const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor
api.interceptors.request.use(
  (config) => {
    // Add auth token if available
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // Add request timestamp for debugging
    config.metadata = { startTime: new Date() };
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor
api.interceptors.response.use(
  (response) => {
    // Calculate request duration
    const duration = new Date() - response.config.metadata.startTime;
    console.log(`API Request: ${response.config.method?.toUpperCase()} ${response.config.url} - ${duration}ms`);
    
    return response;
  },
  (error) => {
    // Handle common error scenarios
    if (error.response) {
      // Server responded with error status
      const { status, data } = error.response;
      
      switch (status) {
        case 401:
          // Unauthorized - token expired or invalid
          localStorage.removeItem('token');
          window.location.href = '/login';
          break;
        case 403:
          // Forbidden - insufficient permissions
          console.error('Access forbidden:', data.error);
          break;
        case 404:
          // Not found
          console.error('Resource not found:', data.error);
          break;
        case 429:
          // Rate limit exceeded
          console.error('Rate limit exceeded:', data.error);
          break;
        case 500:
          // Server error
          console.error('Server error:', data.error);
          break;
        default:
          console.error('API error:', data.error);
      }
    } else if (error.request) {
      // Network error
      console.error('Network error:', error.message);
    } else {
      // Other error
      console.error('Request error:', error.message);
    }
    
    return Promise.reject(error);
  }
);

// API service modules
export const authAPI = api;

export const jobsAPI = {
  // Get all jobs with filters
  getAll: (filters = {}) => {
    const params = new URLSearchParams();
    Object.keys(filters).forEach(key => {
      if (filters[key] !== undefined && filters[key] !== '') {
        if (Array.isArray(filters[key])) {
          filters[key].forEach(value => params.append(key, value));
        } else {
          params.append(key, filters[key]);
        }
      }
    });
    return api.get(`/jobs?${params}`);
  },
  
  // Search jobs
  search: (query, filters = {}) => {
    const params = new URLSearchParams({ q: query, ...filters });
    return api.get(`/jobs/search?${params}`);
  },
  
  // Get job by ID
  getById: (id) => api.get(`/jobs/${id}`),
  
  // Get similar jobs
  getSimilar: (id, limit = 5) => api.get(`/jobs/${id}/similar?limit=${limit}`),
  
  // Create new job
  create: (jobData) => api.post('/jobs', jobData),
  
  // Update job
  update: (id, jobData) => api.put(`/jobs/${id}`, jobData),
  
  // Delete job
  delete: (id) => api.delete(`/jobs/${id}`),
  
  // Get job applications
  getApplications: (id) => api.get(`/jobs/${id}/applications`),
  
  // Get recruiter's jobs
  getMyJobs: (filters = {}) => {
    const params = new URLSearchParams(filters);
    return api.get(`/jobs/recruiter/my-jobs?${params}`);
  },
  
  // Get job statistics
  getStats: () => api.get('/jobs/recruiter/stats'),
};

export const cvsAPI = {
  // Upload CV
  upload: (formData) => {
    const config = {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    };
    return api.post('/cvs/upload', formData, config);
  },
  
  // Get user's CVs
  getMyCVs: (filters = {}) => {
    const params = new URLSearchParams(filters);
    return api.get('/cvs/my-cvs', { params });
  },
  
  // Get CV by ID
  getById: (id) => api.get(`/cvs/${id}`),
  
  // Update CV
  update: (id, data) => api.put(`/cvs/${id}`, data),
  
  // Delete CV
  delete: (id) => api.delete(`/cvs/${id}`),
  
  // Download CV
  download: (id) => api.get(`/cvs/${id}/download`, { responseType: 'blob' }),
  
  // Get CV file info
  getInfo: (id) => api.get(`/cvs/${id}/info`),
  
  // Process CV manually
  process: (id) => api.post(`/cvs/${id}/process`),
  
  // Get CV statistics
  getStats: () => api.get('/cvs/stats/my-stats'),
  
  // Search CVs (recruiters only)
  search: (query, filters = {}) => {
    const params = new URLSearchParams({ q: query, ...filters });
    return api.get(`/cvs/search/cvs?${params}`);
  },
  
  // Validate file
  validate: (formData) => {
    const config = {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    };
    return api.post('/cvs/validate', formData, config);
  },
};

export const evaluationsAPI = {
  // Evaluate CV against job
  evaluate: (data) => api.post('/evaluations/evaluate', data),
  
  // Batch evaluate CVs
  batchEvaluate: (data) => api.post('/evaluations/batch-evaluate', data),
  
  // Get evaluation by ID
  getById: (id) => api.get(`/evaluations/${id}`),
  
  // Get evaluations for a job
  getByJob: (jobId, filters = {}) => {
    const params = new URLSearchParams(filters);
    return api.get(`/evaluations/job/${jobId}?${params}`);
  },
  
  // Get evaluations for a candidate
  getByCandidate: (candidateId, filters = {}) => {
    const params = new URLSearchParams(filters);
    return api.get(`/evaluations/candidate/${candidateId}?${params}`);
  },
  
  // Update evaluation
  update: (id, data) => api.put(`/evaluations/${id}`, data),
  
  // Delete evaluation
  delete: (id) => api.delete(`/evaluations/${id}`),
  
  // Get top candidates for a job
  getTopCandidates: (jobId, limit = 10) => 
    api.get(`/evaluations/job/${jobId}/top-candidates?limit=${limit}`),
  
  // Get evaluation statistics for a job
  getStats: (jobId) => api.get(`/evaluations/job/${jobId}/stats`),
  
  // Search evaluations
  search: (filters = {}) => {
    const params = new URLSearchParams(filters);
    return api.get('/evaluations/search/evaluations', { params });
  },
};

export const usersAPI = {
  // Get user statistics
  getStats: () => api.get('/auth/stats'),
  
  // Update profile
  updateProfile: (data) => api.put('/auth/profile', data),
  
  // Change password
  changePassword: (data) => api.put('/auth/password', data),
  
  // Refresh token
  refreshToken: () => api.post('/auth/refresh'),
  
  // Logout
  logout: () => api.post('/auth/logout'),
  
  // Get public profile
  getPublicProfile: (id) => api.get(`/users/${id}/public`),
};

// Utility functions
export const apiUtils = {
  // Handle API errors
  handleError: (error) => {
    if (error.response) {
      return error.response.data.error || 'An error occurred';
    } else if (error.request) {
      return 'Network error. Please check your connection.';
    } else {
      return error.message || 'An unexpected error occurred';
    }
  },
  
  // Format file size
  formatFileSize: (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  },
  
  // Create FormData for file uploads
  createFormData: (data, file) => {
    const formData = new FormData();
    
    // Add file
    if (file) {
      formData.append('cv', file);
    }
    
    // Add other data
    Object.keys(data).forEach(key => {
      if (data[key] !== undefined && data[key] !== null) {
        if (Array.isArray(data[key])) {
          data[key].forEach(item => formData.append(key, item));
        } else {
          formData.append(key, data[key]);
        }
      }
    });
    
    return formData;
  },
  
  // Download file
  downloadFile: async (url, filename) => {
    try {
      const response = await api.get(url, { responseType: 'blob' });
      const blob = new Blob([response.data]);
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      console.error('Download error:', error);
      throw error;
    }
  },
};

export default api;
