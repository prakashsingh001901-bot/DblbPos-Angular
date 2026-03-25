# DBLB POS - Complete Setup & Installation Guide

## ✅ Prerequisites

### System Requirements
- **OS**: Windows 10+, macOS 10.14+, or Linux (Ubuntu 18+)
- **RAM**: Minimum 8GB
- **Storage**: Minimum 10GB free space

### Required Software

1. **Node.js & npm**
   - Download from: https://nodejs.org/ (LTS version 18+)
   - Verify installation:
     ```bash
     node --version  # v18.x.x or higher
     npm --version   # v9.x.x or higher
     ```

2. **.NET 8 SDK**
   - Download from: https://dotnet.microsoft.com/download/dotnet/8.0
   - Verify installation:
     ```bash
     dotnet --version  # 8.0.x
     ```

3. **SQL Server**
   - SQL Server 2019+ or Azure SQL Database
   - Connection string configured: `Data Source=127.0.0.1;Initial Catalog=POS_STAG_MULTI;...`

4. **Git**
   - Download from: https://git-scm.com/
   - Configure:
     ```bash
     git config --global user.name "Your Name"
     git config --global user.email "your.email@example.com"
     ```

5. **Code Editor**
   - Visual Studio Code (recommended for Angular development)
   - Visual Studio 2022 (for .NET backend development)

### Optional Tools

- **Postman** or **Thunder Client** - API testing
- **Azure Data Studio** - Database management
- **Git GUI** - Visual git management

## 🚀 Quick Start (5 minutes)

### 1. Clone Repository

```bash
# Navigate to your projects directory
cd your-projects-folder

# Clone the repository
git clone https://dev.azure.com/DBLB/DBLB_Projects/_git/POS

# Navigate to Angular project
cd DblbPos-Angular
```

### 2. Install Dependencies

```bash
# Install npm packages
npm install
```

### 3. Configure API URL

Edit `src/environments/environment.ts`:
```typescript
export const environment = {
  production: false,
  apiUrl: 'http://localhost:5000',  // Change to your API port
  // ... rest of config
};
```

### 4. Start Development Server

```bash
npm start
```

Application will open automatically at `http://localhost:4200`

### 5. Login with Test Credentials

```
Email: admin@example.com
Password: your-password
Tenant ID: tenant-id
Company GUID: company-guid
```

## 📋 Detailed Setup Instructions

### Frontend Setup (Angular)

#### Step 1: Install Angular CLI (Optional but Recommended)

```bash
npm install -g @angular/cli@21
```

#### Step 2: Install Project Dependencies

```bash
cd DblbPos-Angular
npm install
```

**Installation takes 2-5 minutes depending on internet speed**

#### Step 3: Verify Installation

```bash
ng version
```

Should show:
```
Angular CLI: 21.x.x
Node: 18.x.x
```

#### Step 4: Start Development Server

```bash
npm start
```

Or with Angular CLI:
```bash
ng serve --open
```

**Output should show:**
```
✔ Compiled successfully.
✔ Built successfully.

Application bundle generation complete. [X.XXX seconds]

Watch mode enabled. Watching for file changes...
```

### Backend Setup (.NET API)

#### Step 1: Restore NuGet Packages

```bash
cd DblbPos.Api
dotnet restore
```

#### Step 2: Update Database Connection

Edit `appsettings.json`:
```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Data Source=YOUR_SERVER;Initial Catalog=POS_STAG_MULTI;User ID=sa;Password=YOUR_PASSWORD;TrustServerCertificate=true;"
  }
}
```

#### Step 3: Apply Migrations

```bash
dotnet ef database update
```

#### Step 4: Start API Server

```bash
dotnet run
```

**Output should show:**
```
Now listening on: http://localhost:5000
Now listening on: https://localhost:5001
```

## 🔧 Configuration

### Environment Variables

Create `.env` file in `DblbPos-Angular/`:

```env
API_URL=http://localhost:5000
API_VERSION=api
NODE_ENV=development
```

### API Configuration

Edit `DblbPos.Api/appsettings.json`:

```json
{
  "ConnectionStrings": {
    "DefaultConnection": "Data Source=127.0.0.1;Initial Catalog=POS_STAG_MULTI;..."
  },
  "Logging": {
    "LogLevel": {
      "Default": "Information",
      "Microsoft.AspNetCore": "Warning"
    }
  },
  "AllowedHosts": "*",
  "Jwt": {
    "Key": "YOUR_SECRET_KEY_MIN_32_CHARS",
    "Issuer": "DblbPos",
    "ExpiryMinutes": "60"
  },
  "Cors": {
    "AllowedOrigins": ["http://localhost:4200", "https://yourdomain.com"]
  }
}
```

### CORS Configuration (API)

In `DblbPos.Api/Program.cs`:

```csharp
builder.Services.AddCors(options =>
{
    options.AddPolicy("AllowAngularApp", policy =>
    {
        policy.WithOrigins("http://localhost:4200", "https://yourdomain.com")
              .AllowAnyHeader()
              .AllowAnyMethod()
              .AllowCredentials();
    });
});

app.UseCors("AllowAngularApp");
```

## 🧪 Verification Checklist

### Frontend Verification

- [ ] `npm install` completed successfully
- [ ] No console errors in browser
- [ ] Login page loads at `http://localhost:4200`
- [ ] Can navigate to different pages
- [ ] API calls are visible in Network tab (F12)

### Backend Verification

- [ ] `dotnet restore` completed
- [ ] Database connection successful
- [ ] API running on `http://localhost:5000`
- [ ] Swagger documentation at `http://localhost:5000/swagger`
- [ ] Can call `/api/auth/token` endpoint

### Database Verification

- [ ] Can connect to SQL Server
- [ ] `POS_STAG_MULTI` database exists
- [ ] All tables created successfully
- [ ] Test data exists

## 🔗 Connecting Frontend & Backend

### Step 1: Ensure Backend is Running

```bash
# Terminal 1: Backend
cd DblbPos.Api
dotnet run
# Output: Now listening on: http://localhost:5000
```

### Step 2: Ensure Frontend is Running

```bash
# Terminal 2: Frontend
cd DblbPos-Angular
npm start
# Output: ✔ Compiled successfully.
```

### Step 3: Test Connection

1. Open browser to `http://localhost:4200`
2. Open DevTools (F12 → Network tab)
3. Try to login
4. Should see POST request to `http://localhost:5000/api/auth/token`
5. If successful, you'll be redirected to dashboard

### Step 4: Test API Endpoints

Use Postman or Thunder Client:

```
POST http://localhost:5000/api/auth/token
Content-Type: application/json

{
  "email": "admin@example.com",
  "password": "password",
  "tenantId": "tenant-id",
  "companyGuid": "company-guid"
}
```

Response should be:
```json
{
  "success": true,
  "message": "Login successful",
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "expires": "2026-01-15T10:00:00Z"
}
```

## 🐛 Troubleshooting

### Issue: Port Already in Use

```bash
# Frontend (port 4200)
ng serve --port 4300

# Backend (port 5000)
dotnet run --urls "http://localhost:5001"
```

### Issue: CORS Errors

**Error:** `Access to XMLHttpRequest blocked by CORS policy`

**Solution:**
1. Ensure API has CORS enabled
2. Check `AllowedOrigins` includes frontend URL
3. Check request headers in Network tab

### Issue: npm install Fails

```bash
# Clear npm cache
npm cache clean --force

# Delete node_modules and package-lock.json
rm -rf node_modules package-lock.json

# Reinstall
npm install
```

### Issue: Database Connection Failed

```bash
# Verify connection string
# Test with Azure Data Studio
# Ensure SQL Server is running
# Check firewall settings

# From command line
sqlcmd -S 127.0.0.1 -U sa -P your_password
```

### Issue: Angular Compilation Error

```bash
# Check TypeScript version
ng version

# Update Angular CLI
npm install -g @angular/cli@latest

# Rebuild
ng build
```

### Issue: API Returns 401 Unauthorized

1. Ensure token is being sent in headers
2. Check token expiration in localStorage
3. Verify JWT secret matches in appsettings.json
4. Check Authorization header format: `Bearer {token}`

## 📦 Build for Production

### Frontend Build

```bash
# Production build
npm run build:prod

# Output in: dist/dblbpos-angular/
# File size should be < 500KB (gzipped)
```

### Backend Build

```bash
# Publish for production
dotnet publish -c Release -o ./publish

# Output in: ./publish/
```

## 🚀 Deployment

### Azure Deployment

#### Frontend - Static Web Apps

```bash
# Create resource
az staticwebapp create --name dblbpos --resource-group mygroup --location westus --source "https://github.com/yourrepo" --branch main --build-folder "dist/dblbpos-angular"

# Deploy
npm run build:prod
az staticwebapp upload --name dblbpos --app-location "dist/dblbpos-angular"
```

#### Backend - App Service

```bash
# Create resource
az appservice plan create --name dblbpos-plan --resource-group mygroup --sku B2
az webapp create --name dblbpos-api --resource-group mygroup --plan dblbpos-plan --runtime "dotnet|8.0"

# Deploy
dotnet publish -c Release
az webapp deployment source config-zip --name dblbpos-api --resource-group mygroup --src "publish.zip"
```

### Docker Deployment

#### Frontend Dockerfile

```dockerfile
FROM node:18 AS builder
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build:prod

FROM nginx:latest
COPY --from=builder /app/dist/dblbpos-angular /usr/share/nginx/html
EXPOSE 80
```

#### Backend Dockerfile

```dockerfile
FROM mcr.microsoft.com/dotnet/sdk:8.0 AS builder
WORKDIR /src
COPY . .
RUN dotnet build "DblbPos.Api/DblbPos.Api.csproj" -c Release
RUN dotnet publish "DblbPos.Api/DblbPos.Api.csproj" -c Release -o /app

FROM mcr.microsoft.com/dotnet/aspnet:8.0
WORKDIR /app
COPY --from=builder /app .
EXPOSE 5000
ENTRYPOINT ["dotnet", "DblbPos.Api.dll"]
```

## 📚 Development Commands Reference

### Angular Commands

```bash
npm start                    # Start dev server
npm run build               # Development build
npm run build:prod          # Production build
npm test                    # Run unit tests
npm run lint                # Run linter
npm run lint:fix            # Fix linting issues
npm run format              # Format code with Prettier
ng generate component name  # Generate component
ng generate service name    # Generate service
```

### .NET Commands

```bash
dotnet build                # Build solution
dotnet run                  # Run API
dotnet test                 # Run tests
dotnet ef migrations add    # Add migration
dotnet ef database update   # Apply migrations
dotnet publish              # Publish for release
```

## ✨ Best Practices

1. **Always run backend before frontend**
2. **Use separate terminals for each service**
3. **Keep environment configs separate**
4. **Commit to git frequently**
5. **Test API endpoints with Postman before using**
6. **Monitor browser console for errors**
7. **Check Network tab for failed requests**
8. **Keep dependencies updated**
9. **Use meaningful commit messages**
10. **Document your changes**

## 📞 Getting Help

### Resources
- [Angular Docs](https://angular.io/docs)
- [.NET Docs](https://docs.microsoft.com/dotnet)
- [Bootstrap Docs](https://getbootstrap.com/docs)
- [TypeScript Handbook](https://www.typescriptlang.org/docs)

### Common Issues Repository
See `TROUBLESHOOTING.md` for detailed solutions to common issues.

### Contact Support
For setup assistance, contact the development team or create an issue in the repository.

---

**Setup Version**: 1.0.0
**Last Updated**: January 2026
**Maintained By**: DBLB Technologies
