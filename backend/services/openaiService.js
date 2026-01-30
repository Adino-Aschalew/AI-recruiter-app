const OpenAI = require('openai');
const { AppError } = require('../middleware/errorHandler');

// Initialize OpenAI client
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// CV evaluation prompt template
const CV_EVALUATION_PROMPT = `
You are an expert HR recruiter and AI analyst. Analyze the following CV against the job requirements and provide a comprehensive evaluation.

JOB DETAILS:
- Title: {jobTitle}
- Description: {jobDescription}
- Requirements: {jobRequirements}
- Required Skills: {jobSkills}
- Experience Level: {experienceLevel}
- Salary Range: {salaryRange}

CV CONTENT:
{cvContent}

Please provide a detailed analysis in the following JSON format:
{
  "overall_score": 85.5,
  "match_percentage": 78.2,
  "strengths": [
    "Strong experience in relevant technologies",
    "Good educational background",
    "Relevant project experience"
  ],
  "weaknesses": [
    "Limited experience in specific required skill",
    "Missing certifications"
  ],
  "recommendations": [
    "Consider for technical interview",
    "Assess practical skills in coding test",
    "Verify experience through reference check"
  ],
  "skill_match": {
    "matched_skills": ["JavaScript", "React", "Node.js"],
    "missing_skills": ["Python", "Docker"],
    "skill_score": 75.0
  },
  "experience_match": {
    "years_experience": 5,
    "required_years": 3,
    "relevance_score": 85.0,
    "level_match": "senior"
  },
  "education_match": {
    "has_degree": true,
    "degree_relevance": 80.0,
    "field_match": "Computer Science"
  },
  "detailed_analysis": "Comprehensive analysis of the candidate's suitability..."
}

Important guidelines:
1. Score from 0-100 for overall_score and match_percentage
2. Be objective and data-driven
3. Consider both hard skills and soft skills
4. Account for experience level requirements
5. Provide actionable recommendations
6. Ensure JSON is valid and properly formatted
`;

// CV parsing prompt template
const CV_PARSING_PROMPT = `
Extract structured information from the following CV content. Return the result as valid JSON.

CV CONTENT:
{cvContent}

Please extract and structure the following information:
{
  "personal_info": {
    "name": "Full Name",
    "email": "email@example.com",
    "phone": "+1234567890",
    "location": "City, Country",
    "linkedin": "linkedin.com/in/username",
    "portfolio": "website.com"
  },
  "summary": "Professional summary or objective statement",
  "experience": [
    {
      "company": "Company Name",
      "position": "Job Title",
      "duration": "Jan 2020 - Present",
      "description": "Job responsibilities and achievements",
      "technologies": ["Tech1", "Tech2"]
    }
  ],
  "education": [
    {
      "institution": "University Name",
      "degree": "Bachelor of Science",
      "field": "Computer Science",
      "duration": "2016-2020",
      "gpa": "3.8"
    }
  ],
  "skills": {
    "technical": ["JavaScript", "React", "Node.js"],
    "soft": ["Leadership", "Communication"],
    "certifications": ["AWS Certified", "Google Cloud"]
  },
  "projects": [
    {
      "name": "Project Name",
      "description": "Project description",
      "technologies": ["Tech1", "Tech2"],
      "duration": "2020-2021"
    }
  ],
  "languages": [
    {"language": "English", "proficiency": "Fluent"},
    {"language": "Spanish", "proficiency": "Intermediate"}
  ],
  "total_experience_years": 5.5
}

Important:
- Return valid JSON only
- Handle missing information gracefully (use null or empty arrays)
- Extract dates and durations accurately
- Identify technologies and skills from descriptions
- Be thorough but accurate
`;

// Job description enhancement prompt
const JOB_ENHANCEMENT_PROMPT = `
Enhance and structure the following job description to make it more comprehensive and attractive to candidates.

ORIGINAL JOB DESCRIPTION:
{jobDescription}

Please provide an enhanced version with:
1. Clear role summary
2. Detailed responsibilities
3. Required qualifications
4. Preferred qualifications
5. Technical skills breakdown
6. Soft skills requirements
7. Company culture fit
8. Growth opportunities

Return as structured JSON:
{
  "enhanced_description": "Complete enhanced job description",
  "key_responsibilities": ["Responsibility 1", "Responsibility 2"],
  "required_qualifications": ["Qualification 1", "Qualification 2"],
  "preferred_qualifications": ["Qualification 1", "Qualification 2"],
  "technical_skills": {
    "required": ["Skill 1", "Skill 2"],
    "preferred": ["Skill 3", "Skill 4"]
  },
  "soft_skills": ["Communication", "Leadership"],
  "experience_level": "senior",
  "salary_insights": "Market salary insights",
  "company_culture": "Culture description",
  "growth_opportunities": "Career growth description"
}
`;

// Evaluate CV against job requirements
const evaluateCV = async (cvContent, jobDetails) => {
  try {
    const prompt = CV_EVALUATION_PROMPT
      .replace('{jobTitle}', jobDetails.title || '')
      .replace('{jobDescription}', jobDetails.description || '')
      .replace('{jobRequirements}', jobDetails.requirements || '')
      .replace('{jobSkills}', JSON.stringify(jobDetails.skills || []))
      .replace('{experienceLevel}', jobDetails.experience_level || '')
      .replace('{salaryRange}', `${jobDetails.salary_min || 0} - ${jobDetails.salary_max || 0}`)
      .replace('{cvContent}', cvContent);

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an expert HR recruiter and AI analyst. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 2000,
      temperature: 0.3,
      response_format: { type: 'json_object' }
    });

    const result = JSON.parse(response.choices[0].message.content);
    return result;
  } catch (error) {
    console.error('OpenAI CV evaluation error:', error);
    throw new AppError('Failed to evaluate CV with AI', 500);
  }
};

// Parse CV content into structured data
const parseCV = async (cvContent) => {
  try {
    const prompt = CV_PARSING_PROMPT.replace('{cvContent}', cvContent);

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an expert CV parser. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 2000,
      temperature: 0.1,
      response_format: { type: 'json_object' }
    });

    const result = JSON.parse(response.choices[0].message.content);
    return result;
  } catch (error) {
    console.error('OpenAI CV parsing error:', error);
    throw new AppError('Failed to parse CV with AI', 500);
  }
};

// Enhance job description
const enhanceJobDescription = async (jobDescription) => {
  try {
    const prompt = JOB_ENHANCEMENT_PROMPT.replace('{jobDescription}', jobDescription);

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an expert job description writer. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 2000,
      temperature: 0.5,
      response_format: { type: 'json_object' }
    });

    const result = JSON.parse(response.choices[0].message.content);
    return result;
  } catch (error) {
    console.error('OpenAI job enhancement error:', error);
    throw new AppError('Failed to enhance job description with AI', 500);
  }
};

// Generate interview questions based on CV and job
const generateInterviewQuestions = async (cvContent, jobDetails) => {
  try {
    const prompt = `
Based on the CV and job details, generate relevant interview questions.

CV CONTENT:
${cvContent}

JOB DETAILS:
- Title: ${jobDetails.title}
- Requirements: ${jobDetails.requirements}

Generate 10-15 interview questions covering:
1. Technical skills assessment
2. Experience verification
3. Problem-solving abilities
4. Cultural fit
5. Career goals

Return as JSON:
{
  "technical_questions": ["Question 1", "Question 2"],
  "experience_questions": ["Question 1", "Question 2"],
  "behavioral_questions": ["Question 1", "Question 2"],
  "situational_questions": ["Question 1", "Question 2"],
  "cultural_fit_questions": ["Question 1", "Question 2"]
}
`;

    const response = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are an expert interviewer. Always respond with valid JSON.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 1500,
      temperature: 0.4,
      response_format: { type: 'json_object' }
    });

    const result = JSON.parse(response.choices[0].message.content);
    return result;
  } catch (error) {
    console.error('OpenAI question generation error:', error);
    throw new AppError('Failed to generate interview questions', 500);
  }
};

// Check OpenAI API availability
const checkOpenAIAvailability = async () => {
  try {
    const response = await openai.models.list();
    return response.data.length > 0;
  } catch (error) {
    console.error('OpenAI API check failed:', error);
    return false;
  }
};

module.exports = {
  evaluateCV,
  parseCV,
  enhanceJobDescription,
  generateInterviewQuestions,
  checkOpenAIAvailability
};
