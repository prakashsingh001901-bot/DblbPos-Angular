export const environment = {
  production: false,
  apiUrl: 'http://localhost:5018',
  apiVersion: 'api',
  timeout: 30000,
  // Localization
  defaultLanguage: 'en-US',
  supportedLanguages: ['en-US', 'ar-AE'],
  // Features
  features: {
    enablePrinting: true,
    enableNotifications: true,
    enableSignalR: true,
    enableReports: true,
    enableInventory: true,
    enableAccounting: true,
    enableHR: true,
    enableCRM: true,
    enableERP: true
  },
  // JWT Token
  jwtTokenName: 'auth_token',
  jwtTokenExpiry: 'auth_expires',
  refreshTokenName: 'auth_refresh_token',
  // Pagination
  defaultPageSize: 10,
  defaultPageSizeOptions: [5, 10, 25, 50, 100],
  // Currency
  defaultCurrency: 'USD',
  // Logging
  enableLogging: true,
  logLevel: 'info'
};
