# DBLB POS - Angular 21 Frontend

Modern, responsive Angular 21 application for Point of Sale Management System.

## Project Structure

```
DblbPos-Angular/
??? src/
?   ??? app/
?   ?   ??? core/                      # Core services and utilities
?   ?   ?   ??? authentication/        # Auth service, guards, interceptors
?   ?   ?   ??? models/                # TypeScript interfaces and models
?   ?   ?   ??? services/              # API, notification services
?   ?   ??? features/                  # Feature modules
?   ?   ?   ??? sales/                 # Sales invoice management
?   ?   ?   ??? inventory/             # Products and stock management
?   ?   ?   ??? accounting/            # Customer and payments
?   ?   ?   ??? dashboard/             # Dashboard
?   ?   ?   ??? settings/              # Master data and settings
?   ?   ?   ??? auth/                  # Authentication pages
?   ?   ??? layout/                    # Main layout components
?   ?   ??? shared/                    # Shared components and utilities
?   ?   ??? app.component.ts           # Root component
?   ?   ??? app.routes.ts              # Route configuration
?   ??? environments/                  # Environment configurations
?   ??? styles/                        # Global styles
?   ??? assets/                        # Static assets
?   ??? main.ts                        # Application entry point
?   ??? index.html                     # HTML template
??? package.json                       # Dependencies
??? angular.json                       # Angular CLI configuration
??? tsconfig.json                      # TypeScript configuration
??? README.md                          # This file
```

## Features

### ? Implemented
- Modern responsive UI with Bootstrap 5
- JWT Authentication with automatic token refresh
- API interceptors for JWT and error handling
- Standalone components (Angular 14+)
- Lazy-loaded feature modules
- Type-safe API services
- Dashboard with key metrics
- Multi-language support ready (i18n)
- Toast notifications
- Loading spinners

### ?? In Development
- Sales Invoice management (List, Add, Edit, View)
- Product management
- Customer management
- Inventory and warehouse operations
- Accounting and payment processing
- Settings and master data management
- Reports and analytics

## Installation & Setup

### Prerequisites
- Node.js 18+
- npm 9+
- Angular CLI 21

### Installation Steps

1. **Clone the repository**
   ```bash
   cd DblbPos-Angular
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Set up environment configuration**
   
   Update `src/environments/environment.ts` with your API URL:
   ```typescript
   export const environment = {
     production: false,
     apiUrl: 'http://localhost:5000',
     apiVersion: 'api',
     // ... other settings
   };
   ```

4. **Start development server**
   ```bash
   npm start
   ```
   
   Application will be available at `http://localhost:4200`

## Development Commands

```bash
# Start development server
npm start

# Build for production
npm run build:prod

# Build for development
npm build

# Run tests
npm test

# Run linting
npm lint

# Fix linting issues
npm run lint:fix

# Format code
npm run format
```

## API Integration

### Authentication Flow
1. User enters credentials (email, password, tenantId, companyGuid)
2. AuthService sends POST request to `/api/auth/token`
3. API returns JWT token with expiration time
4. Token is stored in localStorage
5. JwtInterceptor automatically adds token to all requests
6. Token is automatically refreshed if 1 minute or less remains

### API Services

#### AuthService
```typescript
// Login
authService.login(credentials).subscribe(response => {
  // Logged in successfully
});

// Check if logged in
const isLoggedIn = authService.isLoggedIn();

// Get current user
const user = authService.getCurrentUser();

// Logout
authService.logout();
```

#### ApiService (Base Service)
```typescript
// GET request
apiService.get<T>(endpoint, params).subscribe(response => {
  // Handle response
});

// POST request
apiService.post<T>(endpoint, data).subscribe(response => {
  // Handle response
});

// PUT request
apiService.put<T>(endpoint, data).subscribe(response => {
  // Handle response
});

// DELETE request
apiService.delete<T>(endpoint).subscribe(response => {
  // Handle response
});

// Paginated GET request
apiService.getPaginated<T>(endpoint, pageNumber, pageSize, filters).subscribe(response => {
  // Handle paginated response
});
```

#### SalesInvoiceService
```typescript
// Get all sales invoices
salesService.getAll().subscribe(response => {
  // Handle response
});

// Get paginated sales invoices
salesService.getPaginated(1, 10).subscribe(response => {
  // Handle paginated response
});

// Get sales invoice by ID
salesService.getById(id).subscribe(response => {
  // Handle response
});

// Create sales invoice
salesService.create(data).subscribe(response => {
  // Handle response
});

// Update sales invoice
salesService.update(id, data).subscribe(response => {
  // Handle response
});

// Delete sales invoice
salesService.delete(id).subscribe(response => {
  // Handle response
});
```

## Models and Types

### Auth Models
```typescript
interface LoginRequest {
  email: string;
  password: string;
  tenantId: string;
  companyGuid: string;
}

interface User {
  email: string;
  tenantId: string;
  companyGuid: string;
  role?: string;
  permissions?: string[];
}
```

### Sales Models
```typescript
interface SalesMaster {
  salesMasterId?: number;
  serialNo?: string;
  transDate?: Date;
  ledgerId?: number;
  // ... more fields
}

interface SalesMasterView {
  salesMasterId: number;
  serialNo: string;
  ledgerName: string;
  // ... more fields
}
```

## Styling

### Global Styles
- Located in `src/styles/global.scss`
- Uses CSS variables for theming
- Responsive design utilities
- Bootstrap 5 integration

### Component Styles
- Each component has its own `.scss` file
- Scoped styles (not global)
- Uses CSS variables from global styles

### Color Palette
```
Primary: #667eea
Secondary: #764ba2
Success: #2ecc71
Danger: #e74c3c
Warning: #f39c12
Info: #3498db
```

## Routing

### Route Structure
```
/
??? auth/
?   ??? login
?   ??? register
??? app/ (Protected)
    ??? dashboard
    ??? sales/
    ?   ??? list
    ?   ??? add
    ?   ??? edit/:id
    ?   ??? view/:id
    ??? products/
    ?   ??? list
    ?   ??? add
    ?   ??? edit/:id
    ??? customers/
    ?   ??? list
    ?   ??? add
    ?   ??? edit/:id
    ??? inventory/
    ?   ??? stock-list
    ?   ??? warehouse-list
    ??? accounting/
    ?   ??? payment-in
    ?   ??? payment-out
    ??? settings/
        ??? company
        ??? user
        ??? general
```

## Guards & Interceptors

### Auth Guard
- Protects routes that require authentication
- Redirects to login if not authenticated
- Supports role-based access control

### No-Auth Guard
- Prevents access to login/register if already authenticated
- Redirects to dashboard if already logged in

### JWT Interceptor
- Automatically adds JWT token to request headers
- Adds tenant ID and company GUID headers
- Handles 401 responses by logging out user

## State Management

Currently using Angular Services for state management. For future enhancements:
- Can integrate NgRx for complex state management
- Can use Angular Signals (new feature)
- Can implement RxJS Subject-based state

## Deployment

### Build for Production
```bash
npm run build:prod
```

Output files will be in `dist/dblbpos-angular/`

### Environment Configuration for Production
Update `src/environments/environment.prod.ts`:
```typescript
export const environment = {
  production: true,
  apiUrl: 'https://your-api-domain.com',
  // ... other settings
};
```

### Deployment Options
1. **Azure Static Web Apps**
2. **AWS S3 + CloudFront**
3. **Traditional Web Server** (Apache, Nginx)
4. **Docker Container**

## Testing

### Unit Tests
```bash
ng test
```

### E2E Tests
```bash
ng e2e
```

## Contributing

1. Create a feature branch
2. Make your changes
3. Follow the existing code style
4. Test your changes
5. Create a pull request

## Code Style

- Use TypeScript strict mode
- Follow Angular style guide
- Use standalone components
- Implement proper error handling
- Add proper type annotations

## Troubleshooting

### CORS Issues
Make sure your API has CORS enabled for the Angular app origin.

### Token Expiration
- Token is automatically validated on app initialization
- Automatically refreshed if 1 minute or less remains
- User is logged out if token expires

### API Errors
All API errors are caught and displayed as toast notifications. Check browser console for detailed error information.

## Performance Optimization

- Lazy loading of feature modules
- OnPush change detection strategy (recommended for components)
- Tree-shaking enabled in production build
- Angular Universal ready for SSR

## Browser Support

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## Technologies

- **Angular 21** - Frontend framework
- **TypeScript 5.3** - Programming language
- **Bootstrap 5** - CSS framework
- **RxJS 7.8** - Reactive programming
- **NgRx 18** - State management (optional)
- **Ng-Bootstrap** - Angular Bootstrap components

## License

© 2026 DBLB Technologies. All rights reserved.

## Support

For issues and support, please contact the development team.
