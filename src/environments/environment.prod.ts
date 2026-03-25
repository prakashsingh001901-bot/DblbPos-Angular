export const environment = {
  production: true,
  apiUrl: 'https://your-production-api.com',
  apiVersion: 'api',
  timeout: 30000,
  defaultLanguage: 'en-US',
  supportedLanguages: ['en-US', 'ar-AE'],
  jwtTokenName: 'auth_token',
  jwtTokenExpiry: 'auth_expires',
  refreshTokenName: 'auth_refresh_token',
  defaultPageSize: 10,
  defaultPageSizeOptions: [5, 10, 25, 50, 100],
  enableLogging: false
};
