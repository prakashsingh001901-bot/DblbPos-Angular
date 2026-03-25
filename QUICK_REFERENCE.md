# DBLB POS - Quick Reference Guide

## 🚀 Quick Start Commands

```bash
# Navigate to Angular project
cd DblbPos-Angular

# Install dependencies (first time only)
npm install

# Start development server
npm start

# Build for production
npm run build:prod

# Run tests
npm test

# Format code
npm run format

# Fix linting issues
npm run lint:fix
```

## 📁 Key File Locations

| Feature | File Location |
|---------|---------------|
| **Login** | `src/app/features/auth/pages/login/` |
| **Dashboard** | `src/app/features/dashboard/pages/dashboard/` |
| **Sales** | `src/app/features/sales/` |
| **Products** | `src/app/features/inventory/` |
| **Customers** | `src/app/features/accounting/` |
| **Auth Service** | `src/app/core/authentication/auth.service.ts` |
| **API Service** | `src/app/core/services/api.service.ts` |
| **Routes** | `src/app/app.routes.ts` |
| **Global Styles** | `src/styles/global.scss` |
| **Environment** | `src/environments/environment.ts` |

## 🔐 Authentication

### Login Credentials
```
Email: admin@example.com
Password: your-password
Tenant ID: tenant-id
Company GUID: company-guid
```

### Token Management
- Token stored in: `localStorage['auth_token']`
- Expires in: 60 minutes (configurable)
- Auto-refreshes when 1 minute or less remains
- Automatically cleared on logout

## 📡 API Endpoints Reference

### Authentication
```
POST /api/auth/token
{
  "email": "user@example.com",
  "password": "password",
  "tenantId": "tenant-id",
  "companyGuid": "company-guid"
}
```

### Sales Invoices
```
GET    /api/salesinvoice/list              # Get all
GET    /api/salesinvoice/{id}              # Get one
POST   /api/salesinvoice                   # Create
PUT    /api/salesinvoice/{id}              # Update
DELETE /api/salesinvoice/{id}              # Delete
POST   /api/salesinvoice/{id}/approve      # Approve
```

### Products
```
GET    /api/product/list                   # Get all
GET    /api/product/{id}                   # Get one
POST   /api/product                        # Create
PUT    /api/product/{id}                   # Update
DELETE /api/product/{id}                   # Delete
GET    /api/product/categories/list        # Get categories
GET    /api/product/units/list             # Get units
```

### Master Data
```
GET /api/masterdata/companies/list
GET /api/masterdata/warehouses/list
GET /api/masterdata/customers-suppliers/list
GET /api/masterdata/account-groups/list
GET /api/masterdata/taxes/list
GET /api/masterdata/currencies/list
```

## 🎨 UI Components

### Page Layout
```typescript
<div class="container-fluid">
  <div class="page-header mb-4">
    <h1 class="page-title">Page Title</h1>
  </div>
  
  <div class="card">
    <div class="card-body">
      <!-- Content -->
    </div>
  </div>
</div>
```

### Buttons
```html
<button class="btn btn-primary">Primary</button>
<button class="btn btn-secondary">Secondary</button>
<button class="btn btn-success">Success</button>
<button class="btn btn-danger">Danger</button>
<button class="btn btn-warning">Warning</button>
<button class="btn btn-info">Info</button>
<button class="btn btn-light">Light</button>
```

### Forms
```typescript
<form [formGroup]="form" (ngSubmit)="onSubmit()">
  <div class="form-group">
    <label class="form-label">Field Name</label>
    <input type="text" class="form-control" formControlName="fieldName" />
    <div class="invalid-feedback" *ngIf="form.get('fieldName')?.hasError('required')">
      This field is required
    </div>
  </div>
  
  <button type="submit" class="btn btn-primary">Submit</button>
</form>
```

### Tables
```html
<table class="table">
  <thead>
    <tr>
      <th>Header 1</th>
      <th>Header 2</th>
    </tr>
  </thead>
  <tbody>
    <tr *ngFor="let item of items">
      <td>{{ item.field1 }}</td>
      <td>{{ item.field2 }}</td>
    </tr>
  </tbody>
</table>
```

### Badges
```html
<span class="badge bg-success">Active</span>
<span class="badge bg-danger">Inactive</span>
<span class="badge bg-warning">Pending</span>
<span class="badge bg-info">Info</span>
```

## 🔧 Common Development Tasks

### Creating a New Component
```bash
ng generate component features/my-module/pages/my-component
```

### Creating a New Service
```bash
ng generate service features/my-module/services/my-service
```

### Adding a New Route
```typescript
// src/app/app.routes.ts
{
  path: 'my-route',
  loadComponent: () => import('./features/my-module/my.component').then(m => m.MyComponent)
}
```

### Making API Call
```typescript
// In component
this.apiService.get<T>('/endpoint').subscribe({
  next: (response) => {
    console.log(response.data);
  },
  error: (error) => {
    console.error(error);
  }
});
```

### Adding Toast Notification
```typescript
// Success
this.notificationService.success('Operation successful');

// Error
this.notificationService.error('Operation failed');

// Info
this.notificationService.info('Information message');

// Warning
this.notificationService.warning('Warning message');
```

## 🐛 Debugging Tips

### Enable Console Logging
Edit `src/environments/environment.ts`:
```typescript
enableLogging: true,
logLevel: 'debug'
```

### Check Network Requests
1. Open DevTools (F12)
2. Go to Network tab
3. Look for API calls
4. Check headers and response

### View Stored Data
1. Open DevTools (F12)
2. Go to Application → Local Storage
3. Look for `auth_token`, `tenant_id`, `company_guid`

### Common Error Messages
| Error | Solution |
|-------|----------|
| **401 Unauthorized** | Token invalid or expired, login again |
| **CORS Error** | API CORS not configured, check appsettings.json |
| **404 Not Found** | API endpoint doesn't exist or wrong URL |
| **500 Server Error** | API error, check server logs |

## 📊 Color Palette

```scss
Primary:    #667eea
Secondary:  #764ba2
Success:    #2ecc71
Danger:     #e74c3c
Warning:    #f39c12
Info:       #3498db
Muted:      #6c757d
Dark:       #2c3e50
Light:      #ecf0f1
```

## 🎯 Routing Quick Reference

```
/auth/login              Login page
/auth/register          Register page
/app/dashboard          Dashboard
/app/sales/list         Sales list
/app/sales/add          Create sales
/app/sales/edit/1       Edit sales (ID=1)
/app/products/list      Products list
/app/customers/list     Customers list
/app/inventory          Inventory
/app/accounting         Accounting
/app/settings           Settings
```

## 📦 Installed Packages

### Frontend Dependencies
- `@angular/core`: 21.0.0
- `@angular/router`: 21.0.0
- `@angular/forms`: 21.0.0
- `bootstrap`: 5.3.0
- `rxjs`: 7.8.0
- `ngx-toastr`: 17.0.0
- `@ng-bootstrap/ng-bootstrap`: 16.0.0

### Development Dependencies
- `@angular/cli`: 21.0.0
- `typescript`: 5.3.2
- `prettier`: 3.0.0
- `eslint`: 8.0.0

## 🚨 Port Configuration

| Service | Port | URL |
|---------|------|-----|
| **Frontend** | 4200 | http://localhost:4200 |
| **Backend API** | 5000 | http://localhost:5000 |
| **API Swagger** | 5000 | http://localhost:5000/swagger |
| **Https Frontend** | 4201 | https://localhost:4201 |
| **Https Backend** | 5001 | https://localhost:5001 |

## 📝 Environment Variables

### Development (`src/environments/environment.ts`)
```typescript
apiUrl: 'http://localhost:5000'
production: false
enableLogging: true
```

### Production (`src/environments/environment.prod.ts`)
```typescript
apiUrl: 'https://api.yourdomain.com'
production: true
enableLogging: false
```

## 🔄 Workflow Example: Adding a Feature

1. **Create Component**
   ```bash
   ng generate component features/my-feature/pages/my-page
   ```

2. **Create Service**
   ```bash
   ng generate service features/my-feature/services/my-service
   ```

3. **Create API Endpoint** (in DblbPos.Api)
   ```csharp
   [ApiController]
   [Route("api/[controller]")]
   public class MyFeatureController : ControllerBase { }
   ```

4. **Add Route**
   ```typescript
   // app.routes.ts
   { path: 'my-feature', loadComponent: () => import(...) }
   ```

5. **Implement Component**
   - Add HTML template
   - Add TypeScript logic
   - Add SCSS styles

6. **Test**
   ```bash
   npm start
   ```

## ⚡ Performance Tips

- Use OnPush change detection
- Unsubscribe using takeUntil
- Lazy load modules
- Use trackBy in *ngFor
- Implement virtual scrolling for large lists

## 📞 Quick Help

### Reset Everything
```bash
# Clear cache
npm cache clean --force

# Delete node_modules
rm -rf node_modules

# Reinstall
npm install
npm start
```

### Build Issues
```bash
# Clear build cache
rm -rf dist
rm -rf .angular

# Rebuild
ng build
```

### Port Already in Use
```bash
# Use different port
ng serve --port 4300
```

---

**Version**: 1.0.0
**Last Updated**: January 2026
**Keep this handy while developing!**
