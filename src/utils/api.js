import axios from 'axios';

// Environment-based API URLs
const API_URL = process.env.REACT_APP_API_URL || 'http://localhost:8080/api';
const AI_URL = process.env.REACT_APP_AI_SERVICE_URL || 'http://localhost:8001';
const JWT_EXPIRY = parseInt(process.env.REACT_APP_JWT_EXPIRY || '86400000');

// Main API Client
const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

// Request Interceptor: Attach JWT token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor: Handle 401 and token refresh
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // Handle 401 Unauthorized - Token expired
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      
      try {
        const refreshToken = localStorage.getItem('refreshToken');
        
        if (!refreshToken) {
          throw new Error('No refresh token available');
        }

        // Try to refresh the token
        const response = await api.post('/auth/refresh', { refreshToken });
        
        if (response.data.token) {
          // Update tokens
          localStorage.setItem('token', response.data.token);
          if (response.data.refreshToken) {
            localStorage.setItem('refreshToken', response.data.refreshToken);
          }
          
          // Update Authorization header
          originalRequest.headers.Authorization = `Bearer ${response.data.token}`;
          
          // Retry original request
          return api(originalRequest);
        }
      } catch (refreshError) {
        // Refresh failed - clear session and redirect to login
        localStorage.removeItem('token');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('userMeta');
        window.location.href = '/login';
        return Promise.reject(refreshError);
      }
    }

    // Handle other errors
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('refreshToken');
      localStorage.removeItem('userMeta');
      window.location.href = '/login';
    }

    return Promise.reject(error);
  }
);

export default api;

// AI Service API Client (with fallback support)
export const aiApi = axios.create({
  baseURL: AI_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
});

// AI API Response Interceptor with Fallback
aiApi.interceptors.response.use(
  (response) => response,
  (error) => {
    console.warn('AI service unavailable:', error.message);
    // Don't throw error - allow fallback logic in components
    return Promise.reject(error);
  }
);
