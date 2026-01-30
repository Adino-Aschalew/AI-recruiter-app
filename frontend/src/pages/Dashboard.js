import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { usersAPI, jobsAPI, cvsAPI, evaluationsAPI } from '../services/api';
import { LoadingSpinner } from '../components/LoadingSpinner';

export const Dashboard = () => {
  const { user, hasRole } = useAuth();
  const [stats, setStats] = useState(null);
  const [recentActivity, setRecentActivity] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        
        // Fetch user stats
        const userStatsResponse = await usersAPI.getStats();
        setStats(userStatsResponse.data.data.stats);

        // Fetch recent activity based on user role
        if (hasRole('recruiter')) {
          // Get recent jobs and evaluations
          const [jobsResponse, evaluationsResponse] = await Promise.all([
            jobsAPI.getMyJobs({ limit: 5 }),
            evaluationsAPI.search({ limit: 5 })
          ]);
          
          const activity = [
            ...jobsResponse.data.data.jobs.map(job => ({
              id: job.id,
              type: 'job',
              title: job.title,
              description: `Posted new job: ${job.title}`,
              date: job.created_at,
              status: job.status
            })),
            ...evaluationsResponse.data.data.evaluations.map(evaluation => ({
              id: evaluation.id,
              type: 'evaluation',
              title: evaluation.job_title,
              description: `Evaluated CV for ${evaluation.job_title}`,
              date: evaluation.created_at,
              score: evaluation.score
            }))
          ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
          
          setRecentActivity(activity);
        } else if (hasRole('job_seeker')) {
          // Get recent CVs and evaluations
          const [cvsResponse, evaluationsResponse] = await Promise.all([
            cvsAPI.getMyCVs({ limit: 5 }),
            evaluationsAPI.getByCandidate(user.id, { limit: 5 })
          ]);
          
          const activity = [
            ...cvsResponse.data.data.cvs.map(cv => ({
              id: cv.id,
              type: 'cv',
              title: cv.original_name,
              description: `Uploaded CV: ${cv.original_name}`,
              date: cv.created_at,
              status: cv.status
            })),
            ...evaluationsResponse.data.data.evaluations.map(evaluation => ({
              id: evaluation.id,
              type: 'evaluation',
              title: evaluation.job_title,
              description: `Evaluated for ${evaluation.job_title}`,
              date: evaluation.created_at,
              score: evaluation.score
            }))
          ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
          
          setRecentActivity(activity);
        }
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [user, hasRole]);

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffTime = Math.abs(now - date);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return 'Today';
    } else if (diffDays === 1) {
      return 'Yesterday';
    } else if (diffDays < 7) {
      return `${diffDays} days ago`;
    } else {
      return date.toLocaleDateString();
    }
  };

  const getActivityIcon = (type) => {
    switch (type) {
      case 'job':
        return '💼';
      case 'cv':
        return '📄';
      case 'evaluation':
        return '🔍';
      default:
        return '📊';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">
          Welcome back, {user?.first_name}!
        </h1>
        <p className="text-gray-600 mt-1">
          Here's what's happening with your {hasRole('recruiter') ? 'recruitment' : 'job search'} activity.
        </p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {hasRole('recruiter') ? (
          <>
            {/* Posted Jobs */}
            <div className="card-hover">
              <div className="flex items-center">
                <div className="flex-shrink-0 bg-blue-100 rounded-lg p-3">
                  <span className="text-2xl">💼</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Posted Jobs</p>
                  <p className="text-2xl font-bold text-gray-900">{stats?.posted_jobs || 0}</p>
                </div>
              </div>
            </div>

            {/* Applications Received */}
            <div className="card-hover">
              <div className="flex items-center">
                <div className="flex-shrink-0 bg-green-100 rounded-lg p-3">
                  <span className="text-2xl">📥</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Applications</p>
                  <p className="text-2xl font-bold text-gray-900">{stats?.applications_received || 0}</p>
                </div>
              </div>
            </div>

            {/* Uploaded CVs */}
            <div className="card-hover">
              <div className="flex items-center">
                <div className="flex-shrink-0 bg-purple-100 rounded-lg p-3">
                  <span className="text-2xl">📄</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">CVs Processed</p>
                  <p className="text-2xl font-bold text-gray-900">{stats?.uploaded_cvs || 0}</p>
                </div>
              </div>
            </div>

            {/* Active Jobs */}
            <div className="card-hover">
              <div className="flex items-center">
                <div className="flex-shrink-0 bg-yellow-100 rounded-lg p-3">
                  <span className="text-2xl">🔥</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Active Jobs</p>
                  <p className="text-2xl font-bold text-gray-900">{stats?.posted_jobs || 0}</p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Uploaded CVs */}
            <div className="card-hover">
              <div className="flex items-center">
                <div className="flex-shrink-0 bg-blue-100 rounded-lg p-3">
                  <span className="text-2xl">📄</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">My CVs</p>
                  <p className="text-2xl font-bold text-gray-900">{stats?.uploaded_cvs || 0}</p>
                </div>
              </div>
            </div>

            {/* Applications Made */}
            <div className="card-hover">
              <div className="flex items-center">
                <div className="flex-shrink-0 bg-green-100 rounded-lg p-3">
                  <span className="text-2xl">📤</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Applications</p>
                  <p className="text-2xl font-bold text-gray-900">{stats?.applications_made || 0}</p>
                </div>
              </div>
            </div>

            {/* Evaluations */}
            <div className="card-hover">
              <div className="flex items-center">
                <div className="flex-shrink-0 bg-purple-100 rounded-lg p-3">
                  <span className="text-2xl">🔍</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Evaluations</p>
                  <p className="text-2xl font-bold text-gray-900">{stats?.applications_made || 0}</p>
                </div>
              </div>
            </div>

            {/* Profile Completion */}
            <div className="card-hover">
              <div className="flex items-center">
                <div className="flex-shrink-0 bg-yellow-100 rounded-lg p-3">
                  <span className="text-2xl">⭐</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Profile Score</p>
                  <p className="text-2xl font-bold text-gray-900">85%</p>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Activity List */}
        <div className="card">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Recent Activity</h2>
          </div>
          
          {recentActivity.length > 0 ? (
            <div className="space-y-4">
              {recentActivity.map((activity) => (
                <div key={activity.id} className="flex items-start space-x-3 p-3 rounded-lg hover:bg-gray-50">
                  <div className="flex-shrink-0 text-2xl">
                    {getActivityIcon(activity.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900">
                      {activity.title}
                    </p>
                    <p className="text-sm text-gray-600">
                      {activity.description}
                    </p>
                    <div className="flex items-center mt-1 space-x-4">
                      <span className="text-xs text-gray-500">
                        {formatDate(activity.date)}
                      </span>
                      {activity.score && (
                        <span className="text-xs font-medium text-blue-600">
                          Score: {activity.score}%
                        </span>
                      )}
                      {activity.status && (
                        <span className={`badge badge-${activity.status === 'active' ? 'success' : 'gray'}`}>
                          {activity.status}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <div className="text-4xl text-gray-300 mb-2">📊</div>
              <p className="text-gray-500">No recent activity</p>
              <p className="text-sm text-gray-400 mt-1">
                Start by {hasRole('recruiter') ? 'posting a job' : 'uploading your CV'}
              </p>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="card">
          <div className="mb-4">
            <h2 className="text-lg font-semibold text-gray-900">Quick Actions</h2>
          </div>
          
          <div className="space-y-3">
            {hasRole('recruiter') ? (
              <>
                    <button className="w-full btn-primary text-left flex items-center justify-between">
                      <span>Post New Job</span>
                      <span>➕</span>
                    </button>
                    <button className="w-full btn-secondary text-left flex items-center justify-between">
                      <span>View All Jobs</span>
                      <span>📋</span>
                    </button>
                    <button className="w-full btn-secondary text-left flex items-center justify-between">
                      <span>Browse CVs</span>
                      <span>📄</span>
                    </button>
                    <button className="w-full btn-secondary text-left flex items-center justify-between">
                      <span>View Evaluations</span>
                      <span>🔍</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button className="w-full btn-primary text-left flex items-center justify-between">
                      <span>Upload CV</span>
                      <span>📤</span>
                    </button>
                    <button className="w-full btn-secondary text-left flex items-center justify-between">
                      <span>Browse Jobs</span>
                      <span>💼</span>
                    </button>
                    <button className="w-full btn-secondary text-left flex items-center justify-between">
                      <span>My CVs</span>
                      <span>📁</span>
                    </button>
                    <button className="w-full btn-secondary text-left flex items-center justify-between">
                      <span>Edit Profile</span>
                      <span>⚙️</span>
                    </button>
                  </>
                )}
          </div>
        </div>
      </div>

      {/* Tips Section */}
      <div className="card bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
        <div className="flex items-start space-x-3">
          <div className="flex-shrink-0 text-2xl">💡</div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">
              {hasRole('recruiter') ? 'Pro Tip for Recruiters' : 'Pro Tip for Job Seekers'}
            </h3>
            <p className="text-gray-700">
              {hasRole('recruiter') 
                ? 'Use our AI-powered evaluation system to quickly identify the best candidates for your job openings. The system analyzes CVs against your job requirements and provides detailed match scores and insights.'
                : 'Make sure your CV is up-to-date and tailored to the jobs you\'re applying for. Our AI system will evaluate your CV against job requirements and provide you with a match score to help you understand your fit.'
              }
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
