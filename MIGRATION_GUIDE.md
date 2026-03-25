# DBLB POS - Angular Migration Guide

## ?? Overview

This document provides comprehensive guidance for the complete migration from Blazor to Angular 21 frontend while maintaining the existing .NET 8 API and shared business logic.

## ??? Architecture

### Current Setup (Post-Migration)

```
???????????????????????????????????????????????????????
?                  Angular 21 Frontend                 ?
?            (DblbPos-Angular Project)                 ?
?     • Modern UI with Bootstrap 5                     ?
?     • Standalone Components                          ?
?     • RxJS/Observables for state                    ?
?     • JWT Authentication                            ?
???????????????????????????????????????????????????????
                     ?
                     ? (HTTP REST API Calls)
???????????????????????????????????????????????????????
?          ASP.NET Core 8 API Layer                    ?
?              (DblbPos.Api Project)                   ?
?     • API Controllers                               ?
?     • JWT Authentication/Authorization              ?
?     • CORS Configuration                            ?
???????????????????????????????????????????????????????
                     ?
                     ? (Business Logic)
???????????????????????????????????????????????????????
?     Shared Business Layer (DblbPos.Shared)          ?
?     • Repository Interfaces                         ?
?     • Service Implementations                       ?
?     • Data Models & Entities                        ?
?     • Entity Framework DbContext                    ?
???????????????????????????????????????????????????????
                     ?
                     ? (Database Access)
???????????????????????????????????????????????????????
?              SQL Server Database                     ?
?                (POS_STAG_MULTI)                      ?
???????????????????????????????????????????????????????
```

## ?? Getting Started

### Prerequisites

- **Node.js**: v18 or higher
- **npm**: v9 or higher
- **.NET 8**: Latest version
- **SQL Server**: For database access
- **Git**: For version control

### Initial Setup

#### 1. Clone/Access the Repository

```bash
cd DblbPos-Angular
```

#### 2. Install Dependencies

```bash
npm install
```

#### 3. Configure Environment

Update `src/environments/environment.ts`:

```typescript
export const environment = {
  production: false,
  apiUrl: 'http://localhost:5000',  // Your API port
  apiVersion: 'api',
  timeout: 30000,
  defaultLanguage: 'en-US',
  supportedLanguages: ['en-US', 'ar-AE'],
  // ... other settings
};
```

#### 4. Start Development Server

```bash
npm start
```

Access application at: `http://localhost:4200`

## ?? Project Structure

### Frontend (DblbPos-Angular)

```
src/
??? app/
?   ??? core/                          # Core functionality
?   ?   ??? authentication/
?   ?   ?   ??? auth.service.ts
?   ?   ?   ??? auth.guard.ts
?   ?   ?   ??? jwt.interceptor.ts
?   ?   ?   ??? auth.models.ts
?   ?   ??? models/                   # Shared models
?   ?   ?   ??? auth.models.ts
?   ?   ?   ??? sales.models.ts
?   ?   ?   ??? product.models.ts
?   ?   ?   ??? master.models.ts
?   ?   ??? services/
?   ?       ??? api.service.ts
?   ?       ??? notification.service.ts
?   ?
?   ??? features/                      # Feature modules
?   ?   ??? sales/
?   ?   ?   ??? services/
?   ?   ?   ?   ??? sales-invoice.service.ts
?   ?   ?   ??? pages/
?   ?   ?       ??? sales-list/
?   ?   ?       ??? sales-add/
?   ?   ?       ??? sales-edit/
?   ?   ?       ??? sales-view/
?   ?   ??? inventory/
?   ?   ??? accounting/
?   ?   ??? dashboard/
?   ?   ??? settings/
?   ?   ??? auth/
?   ?
?   ??? layout/
?   ?   ??? main-layout/
?   ?
?   ??? shared/
?   ?   ??? components/
?   ?   ??? directives/
?   ?   ??? pipes/
?   ?   ??? pages/
?   ?
?   ??? app.component.ts
?   ??? app.routes.ts
?
??? styles/
?   ??? global.scss
?
??? environments/
?   ??? environment.ts
?   ??? environment.prod.ts
?
??? index.html
```

### Backend (API Controllers)

#### Created Controllers

1. **SalesInvoiceController** (`/api/salesinvoice`)
   - GET: `/list` - Get all sales invoices
   - GET: `/{id}` - Get sales invoice by ID
   - GET: `/{id}/details` - Get sales invoice with details
   - POST: `/` - Create sales invoice
   - PUT: `/{id}` - Update sales invoice
   - DELETE: `/{id}` - Delete sales invoice
   - POST: `/{id}/approve` - Approve sales invoice

2. **ProductController** (`/api/product`)
   - GET: `/list` - Get all products (paginated)
   - GET: `/{id}` - Get product by ID
   - GET: `/code/{code}` - Get product by code
   - POST: `/` - Create product
   - PUT: `/{id}` - Update product
   - DELETE: `/{id}` - Delete product
   - GET: `/categories/list` - Get all categories
   - GET: `/units/list` - Get all units
   - GET: `/brands/list` - Get all brands

3. **MasterDataController** (`/api/masterdata`)
   - GET: `/companies/list` - Get all companies
   - GET: `/companies/current` - Get current company
   - GET: `/warehouses/list` - Get all warehouses
   - GET: `/customers-suppliers/list` - Get customers and suppliers
   - GET: `/account-groups/list` - Get account groups
   - GET: `/taxes/list` - Get all taxes
   - GET: `/currencies/list` - Get all currencies
   - GET: `/financial-years/list` - Get financial years
   - GET: `/invoice-settings/list` - Get invoice settings
   - GET: `/common-master/list` - Get common master data

4. **PurchaseInvoiceController** (`/api/purchaseinvoice`)
   - Similar structure to SalesInvoiceController

5. **InventoryController** (`/api/inventory`)
   - GET: `/stock-transfers` - Get stock transfers
   - POST: `/stock-transfers` - Create stock transfer
   - GET: `/stock-adjustments` - Get stock adjustments
   - POST: `/stock-adjustments` - Create stock adjustment
   - GET: `/bins/{warehouseId}` - Get bins for warehouse

## ?? Authentication Flow

### Login Process

1. User enters credentials at Login page
2. Angular calls `AuthService.login(credentials)`
3. API validates credentials via `ApiValidationService`
4. If valid, API generates JWT token
5. Token is stored in localStorage
6. User redirected to Dashboard

### Request Flow with JWT

```
1. User clicks an API call
   ?
2. JwtInterceptor intercepts the request
   ?
3. Interceptor adds:
   - Authorization: Bearer {token}
   - X-Tenant-Id: {tenantId}
   - X-Company-Guid: {companyGuid}
   ?
4. Request sent to API
   ?
5. API validates token
   ?
6. If valid ? Process request
   If invalid ? Return 401 ? User logged out
```

## ?? Key Services

### AuthService

```typescript
// Login
authService.login(credentials).subscribe(response => {
  if (response.success) {
    // Token stored automatically
    // User redirected to dashboard
  }
});

// Check login status
if (authService.isLoggedIn()) {
  // User is logged in
}

// Get current user
const user = authService.getCurrentUser();

// Get tenant ID
const tenantId = authService.getTenantId();

// Get company GUID
const companyGuid = authService.getCompanyGuid();

// Logout
authService.logout();
```

### ApiService

```typescript
// GET request
apiService.get<T>(endpoint, params).subscribe(response => {
  console.log(response.data);
});

// POST request
apiService.post<T>(endpoint, data).subscribe(response => {
  console.log(response.data);
});

// Paginated GET
apiService.getPaginated<T>(endpoint, pageNumber, pageSize, filters).subscribe(response => {
  console.log(response.data);        // Array of items
  console.log(response.totalCount);  // Total number of records
  console.log(response.pageNumber);  // Current page
  console.log(response.pageSize);    // Items per page
});
```

### SalesInvoiceService

```typescript
// Get all sales invoices
salesService.getAll().subscribe(response => {
  const invoices = response.data;
});

// Get paginated sales invoices
salesService.getPaginated(1, 10).subscribe(response => {
  const invoices = response.data;
  const total = response.totalCount;
});

// Get single invoice
salesService.getById(id).subscribe(response => {
  const invoice = response.data;
});

// Create invoice
salesService.create(invoiceData).subscribe(response => {
  const newId = response.data;
});

// Update invoice
salesService.update(id, updatedData).subscribe(response => {
  // Update successful
});

// Delete invoice
salesService.delete(id).subscribe(response => {
  // Delete successful
});

// Approve invoice
salesService.approve(id, data).subscribe(response => {
  // Approval successful
});
```

## ?? UI Components

### Common Components

#### Page Header
```typescript
<div class="page-header mb-4">
  <h1 class="page-title">Sales Invoices</h1>
  <p class="page-subtitle">Manage your sales invoices</p>
</div>
```

#### Stat Card
```typescript
<div class="stat-card">
  <div class="stat-icon bg-primary-light">
    <i class="fas fa-receipt text-primary"></i>
  </div>
  <div class="stat-content">
    <p class="stat-label">Total Sales</p>
    <h3 class="stat-value">{{ totalSales }}</h3>
    <p class="stat-change text-success"><i class="fas fa-arrow-up"></i> 12% increase</p>
  </div>
</div>
```

#### Data Table
```typescript
<div class="table-responsive">
  <table class="table">
    <thead>
      <tr>
        <th>Serial No</th>
        <th>Customer</th>
        <th>Amount</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>
      <tr *ngFor="let item of items">
        <td>{{ item.serialNo }}</td>
        <td>{{ item.ledgerName }}</td>
        <td>{{ item.amount | currency }}</td>
        <td>
          <span class="badge bg-success">{{ item.status }}</span>
        </td>
      </tr>
    </tbody>
  </table>
</div>
```

## ?? Data Flow Example: Creating a Sales Invoice

### Frontend (Angular)
```typescript
// 1. Component prepares data
const salesData = {
  serialNo: 'SAL-001',
  ledgerId: 1,
  transDate: new Date(),
  // ... other fields
};

// 2. Call service method
this.salesService.create(salesData).subscribe({
  next: (response) => {
    if (response.success) {
      // 3. Handle success
      this.notificationService.success('Invoice created successfully');
      this.router.navigate(['/app/sales/list']);
    }
  },
  error: (error) => {
    // 4. Handle error
    this.notificationService.error(error.message);
  }
});
```

### Backend (.NET)
```csharp
[HttpPost]
public async Task<IActionResult> Create([FromBody] SalesMaster model)
{
    try
    {
        // 1. Validate input
        if (model == null)
            return BadRequest(new { success = false, message = "Data required" });

        // 2. Call business logic
        var result = await _salesService.Save(model);
        
        // 3. Return response
        return Ok(new { 
            success = true, 
            message = "Invoice created successfully", 
            data = result 
        });
    }
    catch (Exception ex)
    {
        return StatusCode(500, new { success = false, message = ex.Message });
    }
}
```

### Shared Business Logic (.NET)
```csharp
// DblbPos.Shared/Repository/Repository/SalesInvoiceService.cs

public async Task<int> Save(SalesMaster model)
{
    try
    {
        // 1. Generate serial number if not provided
        if (string.IsNullOrEmpty(model.SerialNo))
        {
            model.SerialNo = await GetNextSerialNumber();
        }

        // 2. Calculate totals
        model.GrossTotal = model.SalesDetails.Sum(x => x.Amount);
        model.NetTotal = model.GrossTotal - model.DiscountAmount;

        // 3. Add audit fields
        model.CreatedDate = DateTime.Now;
        model.CreatedBy = _tenantService.GetUser();

        // 4. Save to database
        _context.SalesMaster.Add(model);
        await _context.SaveChangesAsync();

        return model.SalesMasterId;
    }
    catch (Exception ex)
    {
        throw new Exception("Error saving sales invoice", ex);
    }
}
```

## ?? Development Workflow

### Adding a New Feature

#### 1. Create Models
```typescript
// src/app/core/models/my-feature.models.ts
export interface MyEntity {
  id: number;
  name: string;
  // ... fields
}
```

#### 2. Create Service
```typescript
// src/app/features/my-feature/services/my-feature.service.ts
@Injectable({ providedIn: 'root' })
export class MyFeatureService {
  private endpoint = '/my-feature';

  constructor(private apiService: ApiService) {}

  getAll() {
    return this.apiService.get(`${this.endpoint}/list`);
  }

  // ... other methods
}
```

#### 3. Create Component
```typescript
// src/app/features/my-feature/pages/my-feature-list/my-feature-list.component.ts
@Component({
  selector: 'app-my-feature-list',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './my-feature-list.component.html',
  styleUrls: ['./my-feature-list.component.scss']
})
export class MyFeatureListComponent implements OnInit {
  items: MyEntity[] = [];
  isLoading = false;

  constructor(
    private myFeatureService: MyFeatureService,
    private notificationService: NotificationService
  ) {}

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.isLoading = true;
    this.myFeatureService.getAll().subscribe({
      next: (response) => {
        if (response.success) {
          this.items = response.data;
        }
      },
      error: (error) => {
        this.notificationService.error(error.message);
      },
      complete: () => {
        this.isLoading = false;
      }
    });
  }
}
```

#### 4. Create API Endpoint
```csharp
// DblbPos.Api/Controllers/MyFeatureController.cs
[ApiController]
[Route("api/[controller]")]
[Authorize(AuthenticationSchemes = "Bearer")]
public class MyFeatureController : ControllerBase
{
    private readonly IMyFeature _service;

    public MyFeatureController(IMyFeature service)
    {
        _service = service;
    }

    [HttpGet("list")]
    public async Task<IActionResult> GetAll()
    {
        try
        {
            var result = await _service.GetAll();
            return Ok(new { success = true, data = result });
        }
        catch (Exception ex)
        {
            return StatusCode(500, new { success = false, message = ex.Message });
        }
    }

    // ... other endpoints
}
```

#### 5. Update Routes
```typescript
// src/app/app.routes.ts
{
  path: 'my-feature',
  children: [
    {
      path: 'list',
      loadComponent: () => import('./features/my-feature/pages/my-feature-list/my-feature-list.component')
        .then(m => m.MyFeatureListComponent)
    }
  ]
}
```

## ?? Testing

### Unit Tests Example

```typescript
describe('SalesInvoiceService', () => {
  let service: SalesInvoiceService;
  let apiService: jasmine.SpyObj<ApiService>;

  beforeEach(() => {
    const spy = jasmine.createSpyObj('ApiService', ['get', 'post']);
    TestBed.configureTestingModule({
      providers: [
        SalesInvoiceService,
        { provide: ApiService, useValue: spy }
      ]
    });
    service = TestBed.inject(SalesInvoiceService);
    apiService = TestBed.inject(ApiService) as jasmine.SpyObj<ApiService>;
  });

  it('should fetch sales invoices', () => {
    const mockData = { success: true, data: [] };
    apiService.get.and.returnValue(of(mockData));

    service.getAll().subscribe(response => {
      expect(response.data).toEqual([]);
    });
  });
});
```

## ?? Performance Considerations

### Best Practices

1. **Lazy Loading Modules**
   - Features are lazy-loaded by default
   - Reduces initial bundle size

2. **OnPush Change Detection**
   ```typescript
   @Component({
     changeDetection: ChangeDetectionStrategy.OnPush
   })
   ```

3. **Unsubscribe Pattern**
   ```typescript
   private destroy$ = new Subject<void>();

   ngOnInit() {
     this.service.getData()
       .pipe(takeUntil(this.destroy$))
       .subscribe(data => { ... });
   }

   ngOnDestroy() {
     this.destroy$.next();
     this.destroy$.complete();
   }
   ```

4. **Pagination**
   - Always paginate large lists
   - Use virtual scrolling for very large lists

## ?? Debugging

### Enable Console Logging

Update `src/environments/environment.ts`:
```typescript
export const environment = {
  // ...
  enableLogging: true,
  logLevel: 'debug'
};
```

### Browser DevTools

- **Network Tab**: Monitor API calls
- **Console Tab**: Check for errors
- **Application Tab**: View localStorage tokens

### API Testing

Use Postman or Thunder Client to test API endpoints:

```
POST /api/auth/token
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "password",
  "tenantId": "tenant-id",
  "companyGuid": "company-guid"
}
```

## ?? Additional Resources

- [Angular Documentation](https://angular.io/docs)
- [RxJS Documentation](https://rxjs.dev/)
- [Bootstrap 5 Documentation](https://getbootstrap.com/docs/)
- [TypeScript Handbook](https://www.typescriptlang.org/docs/)

## ? Checklist for New Features

- [ ] Models created in `core/models/`
- [ ] Service created in `features/*/services/`
- [ ] API endpoint created in `DblbPos.Api/Controllers/`
- [ ] Business logic implemented in `DblbPos.Shared`
- [ ] Component created and registered
- [ ] Routes updated in `app.routes.ts`
- [ ] Error handling implemented
- [ ] Notification service used for user feedback
- [ ] Unit tests written
- [ ] Code formatted (`npm run format`)
- [ ] Linting passes (`npm run lint`)

## ?? Support

For issues and questions:
1. Check existing documentation
2. Review similar features for patterns
3. Contact development team

---

**Last Updated**: 2026
**Version**: Angular 21.0.0
