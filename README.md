# AI Recruiter Web Application

A production-ready AI-powered recruitment platform that automatically evaluates job seekers by analyzing their CVs against job requirements using artificial intelligence.

## 🚀 Features

### For Recruiters
- **Job Management**: Create, edit, and manage job postings
- **AI-Powered CV Evaluation**: Automatically evaluate CVs against job requirements
- **Candidate Matching**: Get match scores and detailed analysis for each candidate
- **Batch Processing**: Evaluate multiple CVs at once
- **Application Tracking**: Track and manage candidate applications
- **Analytics Dashboard**: Comprehensive insights on recruitment performance

### For Job Seekers
- **CV Upload & Management**: Upload and manage multiple CV versions
- **AI CV Analysis**: Get insights on how your CV performs against job requirements
- **Job Search**: Browse and apply for relevant positions
- **Application Tracking**: Monitor your application status
- **Match Insights**: See how well you match with job requirements

## 🛠️ Tech Stack

### Backend
- **Node.js 20** - Runtime environment
- **Express 4** - Web framework
- **MySQL 8** - Database with connection pooling
- **JWT** - Authentication
- **bcryptjs** - Password hashing
- **Multer** - File uploads
- **pdf-parse** - PDF text extraction
- **OpenAI GPT-4o-mini** - AI analysis
- **Rate limiting & Security** - Production-ready middleware

### Frontend
- **React 18** - UI framework
- **React Router v6** - Client-side routing
- **Tailwind CSS v3** - Styling
- **Axios** - HTTP client
- **React Hook Form** - Form handling
- **React Hot Toast** - Notifications

## 📋 Prerequisites

- Node.js 20 or higher
- MySQL 8.0 or higher
- OpenAI API key
- Git

## 🚀 Quick Start

### 1. Clone the Repository

```bash
git clone <repository-url>
cd ai-recruiter-app
```

### 2. Backend Setup

```bash
cd backend

# Install dependencies
npm install

# Copy environment variables
cp .env.example .env

# Edit .env with your configuration
# Important: Set your OpenAI API key and database credentials
```

#### Environment Variables

```env
# Server Configuration
PORT=5000
NODE_ENV=development

# Database Configuration
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=ai_recruiter
DB_PORT=3306

# JWT Configuration
JWT_SECRET=your_super_secret_jwt_key_here
JWT_EXPIRE=7d

# OpenAI Configuration
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4o-mini

# Email Configuration (optional)
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password

# File Upload Configuration
MAX_FILE_SIZE=10485760
UPLOAD_PATH=./uploads

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

#### Database Setup

```bash
# Create MySQL database
mysql -u root -p
CREATE DATABASE ai_recruiter;

# Start the backend server (will auto-create tables)
npm start
```

### 3. Frontend Setup

```bash
cd frontend

# Install dependencies
npm install

# Create environment file
echo "REACT_APP_API_URL=http://localhost:5000/api" > .env

# Start the frontend
npm start
```

### 4. Access the Application

- Frontend: http://localhost:3000
- Backend API: http://localhost:5000/api
- API Health Check: http://localhost:5000/api/health

## 📁 Project Structure

```
ai-recruiter-app/
├── backend/
│   ├── config/
│   │   └── database.js          # Database configuration
│   ├── controllers/             # Route controllers
│   ├── middleware/
│   │   ├── auth.js             # Authentication middleware
│   │   ├── errorHandler.js     # Error handling
│   │   ├── rateLimiter.js      # Rate limiting
│   │   └── upload.js           # File upload handling
│   ├── models/
│   │   ├── User.js             # User model
│   │   ├── Job.js              # Job model
│   │   ├── CV.js               # CV model
│   │   └── Evaluation.js       # Evaluation model
│   ├── routes/
│   │   ├── auth.js             # Authentication routes
│   │   ├── jobs.js             # Job management routes
│   │   ├── cvs.js              # CV management routes
│   │   ├── evaluations.js      # Evaluation routes
│   │   └── users.js            # User management routes
│   ├── services/
│   │   └── openaiService.js    # OpenAI integration
│   ├── uploads/                # File upload directory
│   ├── .env.example
│   ├── package.json
│   └── server.js               # Main server file
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Layout.js       # Main layout component
│   │   │   ├── ProtectedRoute.js
│   │   │   └── LoadingSpinner.js
│   │   ├── contexts/
│   │   │   └── AuthContext.js  # Authentication context
│   │   ├── pages/
│   │   │   ├── Login.js
│   │   │   ├── Register.js
│   │   │   ├── Dashboard.js
│   │   │   ├── Jobs.js
│   │   │   ├── JobDetail.js
│   │   │   ├── PostJob.js
│   │   │   ├── MyJobs.js
│   │   │   ├── CVs.js
│   │   │   ├── UploadCV.js
│   │   │   ├── MyCVs.js
│   │   │   ├── Evaluations.js
│   │   │   ├── EvaluationDetail.js
│   │   │   ├── Profile.js
│   │   │   ├── Settings.js
│   │   │   └── NotFound.js
│   │   ├── services/
│   │   │   └── api.js          # API service layer
│   │   ├── App.js
│   │   ├── index.css
│   │   └── index.js
│   ├── package.json
│   ├── tailwind.config.js
│   └── postcss.config.js
└── README.md
```

## 🔧 API Documentation

### Authentication

#### Register
```http
POST /api/auth/register
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123",
  "first_name": "John",
  "last_name": "Doe",
  "role": "recruiter" // or "job_seeker"
}
```

#### Login
```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password123"
}
```

### Jobs

#### Get All Jobs
```http
GET /api/jobs?status=active&search=developer&experience_level=mid
Authorization: Bearer <token>
```

#### Create Job
```http
POST /api/jobs
Authorization: Bearer <token>
Content-Type: application/json

{
  "title": "Senior React Developer",
  "description": "Job description...",
  "requirements": "Job requirements...",
  "skills": ["React", "Node.js", "TypeScript"],
  "experience_level": "senior",
  "job_type": "full_time",
  "salary_min": 80000,
  "salary_max": 120000
}
```

### CVs

#### Upload CV
```http
POST /api/cvs/upload
Authorization: Bearer <token>
Content-Type: multipart/form-data

cv: <file>
```

#### Get User CVs
```http
GET /api/cvs/my-cvs
Authorization: Bearer <token>
```

### Evaluations

#### Evaluate CV
```http
POST /api/evaluations/evaluate
Authorization: Bearer <token>
Content-Type: application/json

{
  "cv_id": 1,
  "job_id": 1
}
```

## 🤖 AI Integration

The application uses OpenAI GPT-4o-mini for:

1. **CV Parsing**: Extract structured information from CV text
2. **Job Analysis**: Enhance and structure job descriptions
3. **CV Evaluation**: Compare CVs against job requirements
4. **Match Scoring**: Generate detailed match scores and insights

### AI Evaluation Process

1. **Text Extraction**: PDF content is extracted using `pdf-parse`
2. **AI Analysis**: Content is sent to OpenAI for structured analysis
3. **Score Calculation**: Match percentage and detailed scores are generated
4. **Result Storage**: Results are stored in the database for future reference

## 🔒 Security Features

- **JWT Authentication**: Secure token-based authentication
- **Rate Limiting**: Configurable rate limits for API endpoints
- **Input Validation**: Comprehensive validation using express-validator
- **File Upload Security**: PDF-only uploads with size limits
- **SQL Injection Prevention**: Parameterized queries
- **CORS Configuration**: Proper cross-origin resource sharing setup
- **Helmet.js**: Security headers and protections

## 📊 Database Schema

### Users Table
- Authentication and profile information
- Role-based access control (recruiter/job_seeker)

### Jobs Table
- Job postings with detailed requirements
- Skills and experience level specifications

### CVs Table
- Uploaded CV files and metadata
- Parsed content and structured data

### Evaluations Table
- AI evaluation results
- Match scores and detailed analysis

## 🚀 Deployment

### Production Environment

1. **Environment Setup**
   ```bash
   export NODE_ENV=production
   export PORT=5000
   ```

2. **Database Setup**
   - Use MySQL with connection pooling
   - Set up proper indexes for performance
   - Configure backup strategy

3. **Process Management**
   ```bash
   # Using PM2
   npm install -g pm2
   pm2 start server.js --name "ai-recruiter-api"
   ```

4. **Frontend Build**
   ```bash
   cd frontend
   npm run build
   ```

### Docker Deployment

```dockerfile
# Dockerfile for backend
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 5000
CMD ["npm", "start"]
```

## 🧪 Testing

### Backend Tests
```bash
cd backend
npm test
```

### Frontend Tests
```bash
cd frontend
npm test
```

## 📈 Performance Optimization

- **Database Indexing**: Optimized queries with proper indexes
- **Connection Pooling**: Efficient database connection management
- **Caching**: Redis integration for frequently accessed data
- **CDN**: Static assets served via CDN
- **Image Optimization**: Compressed images and lazy loading

## 🔄 Monitoring & Logging

- **Winston**: Structured logging
- **Morgan**: HTTP request logging
- **Error Tracking**: Comprehensive error handling and reporting
- **Performance Monitoring**: Response time and resource usage tracking

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests for new functionality
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For support and questions:

- Create an issue in the repository
- Email: support@airecruiter.com
- Documentation: [Link to docs]

## 🗺️ Roadmap

- [ ] Mobile application
- [ ] Advanced analytics dashboard
- [ ] Integration with ATS systems
- [ ] Video interview features
- [ ] AI-powered interview questions
- [ ] Skill assessment tests
- [ ] Reference checking automation

---

**Built with ❤️ using modern web technologies**
