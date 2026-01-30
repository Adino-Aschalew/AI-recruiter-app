import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider } from './contexts/AuthContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Layout } from './components/Layout';

// Pages
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { Dashboard } from './pages/Dashboard';
import { Jobs } from './pages/Jobs';
import { JobDetail } from './pages/JobDetail';
import { PostJob } from './pages/PostJob';
import { MyJobs } from './pages/MyJobs';
import { CVs } from './pages/CVs';
import { UploadCV } from './pages/UploadCV';
import { MyCVs } from './pages/MyCVs';
import { Evaluations } from './pages/Evaluations';
import { EvaluationDetail } from './pages/EvaluationDetail';
import { Profile } from './pages/Profile';
import { Settings } from './pages/Settings';
import { NotFound } from './pages/NotFound';

function App() {
  return (
    <Router>
      <AuthProvider>
        <div className="App">
          <Routes>
            {/* Public routes */}
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            
            {/* Protected routes */}
            <Route path="/" element={
              <ProtectedRoute>
                <Layout>
                  <Dashboard />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/jobs" element={
              <ProtectedRoute>
                <Layout>
                  <Jobs />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/jobs/:id" element={
              <ProtectedRoute>
                <Layout>
                  <JobDetail />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/post-job" element={
              <ProtectedRoute requiredRole="recruiter">
                <Layout>
                  <PostJob />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/my-jobs" element={
              <ProtectedRoute requiredRole="recruiter">
                <Layout>
                  <MyJobs />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/cvs" element={
              <ProtectedRoute requiredRole="recruiter">
                <Layout>
                  <CVs />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/upload-cv" element={
              <ProtectedRoute requiredRole="job_seeker">
                <Layout>
                  <UploadCV />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/my-cvs" element={
              <ProtectedRoute requiredRole="job_seeker">
                <Layout>
                  <MyCVs />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/evaluations" element={
              <ProtectedRoute requiredRole="recruiter">
                <Layout>
                  <Evaluations />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/evaluations/:id" element={
              <ProtectedRoute>
                <Layout>
                  <EvaluationDetail />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/profile" element={
              <ProtectedRoute>
                <Layout>
                  <Profile />
                </Layout>
              </ProtectedRoute>
            } />
            
            <Route path="/settings" element={
              <ProtectedRoute>
                <Layout>
                  <Settings />
                </Layout>
              </ProtectedRoute>
            } />
            
            {/* 404 route */}
            <Route path="/404" element={<NotFound />} />
            <Route path="*" element={<Navigate to="/404" replace />} />
          </Routes>
          
          {/* Toast notifications */}
          <Toaster
            position="top-right"
            toastOptions={{
              duration: 4000,
              style: {
                background: '#363636',
                color: '#fff',
              },
              success: {
                duration: 3000,
                iconTheme: {
                  primary: '#22c55e',
                  secondary: '#fff',
                },
              },
              error: {
                duration: 5000,
                iconTheme: {
                  primary: '#ef4444',
                  secondary: '#fff',
                },
              },
            }}
          />
        </div>
      </AuthProvider>
    </Router>
  );
}

export default App;
