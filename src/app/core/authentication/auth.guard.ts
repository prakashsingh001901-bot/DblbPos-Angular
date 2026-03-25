import { inject } from '@angular/core';
import { CanActivateFn, CanActivateChildFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { PermissionService, PermissionAction, ROUTE_PERMISSIONS } from '../services/permission.service';
import { NotificationService } from '../services/notification.service';

/**
 * Auth guard — protects /app/* routes
 * Matches Blazor MainLayout.razor: only non-SuperAdmin users use the main layout
 */
export const authGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isLoggedIn()) {
    router.navigate(['/auth/login'], { queryParams: { returnUrl: state.url } });
    return false;
  }
  return true;
};

/**
 * Tenant guard — protects /app/* from SuperAdmin access.
 * Matches Blazor: if strRole != "SuperAdmin" → show main layout, else show SaaS layout.
 * SuperAdmin must use /saas/* routes.
 */
export const tenantGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isLoggedIn()) {
    router.navigate(['/auth/login'], { queryParams: { returnUrl: state.url } });
    return false;
  }
  if (authService.isSuperAdmin()) {
    router.navigate(['/saas/dashboard']);
    return false;
  }
  return true;
};

/**
 * SuperAdmin guard — protects /saas/* routes.
 * Matches Blazor: else if(strRole=="SuperAdmin") → show SaaS layout.
 * Non-SuperAdmin users must use /app/* routes.
 */
export const superAdminGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (!authService.isLoggedIn()) {
    router.navigate(['/auth/login'], { queryParams: { returnUrl: state.url } });
    return false;
  }
  if (!authService.isSuperAdmin()) {
    router.navigate(['/app/dashboard']);
    return false;
  }
  return true;
};

/**
 * No-auth guard — protects /auth/* routes (redirect if already logged in)
 * Matches Blazor: logged-in users get redirected away from login page
 */
export const noAuthGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isLoggedIn()) {
    const user = authService.getCurrentUser();
    if (user?.roleName === 'SuperAdmin') {
      router.navigate(['/saas/dashboard']);
    } else {
      router.navigate(['/app/dashboard']);
    }
    return false;
  }
  return true;
};

/**
 * Permission guard — checks ROUTE_PERMISSIONS map for the child route's path.
 * Use as canActivateChild on parent /app route. Routes without a mapping pass through.
 *
 * Replaces Blazor's per-page CheckPermission(string isMenu) with a single centralized guard.
 * The ROUTE_PERMISSIONS map lives in permission.service.ts so all FormName bindings are in one place.
 */
export const permissionGuard: CanActivateChildFn = async (childRoute, state) => {
  const path = childRoute.routeConfig?.path;
  if (!path) return true;

  const mapping = ROUTE_PERMISSIONS[path];
  if (!mapping) return true; // No permission requirement for this route

  const permissionService = inject(PermissionService);
  const router = inject(Router);
  const notify = inject(NotificationService);

  await permissionService.loadPermissions();

  let formName: string;
  let action: PermissionAction = 'show';

  if (mapping.includes(':')) {
    const idx = mapping.indexOf(':');
    formName = mapping.substring(0, idx);
    action = mapping.substring(idx + 1) as PermissionAction;
  } else {
    formName = mapping;
  }

  if (permissionService.can(formName, action)) return true;

  // Denied — show professional toast
  const labels: Record<string, string> = {
    show: 'view', add: 'create', edit: 'modify', delete: 'delete'
  };
  notify.warning(
    `You do not have permission to ${labels[action] || action} ${formName}. Please contact your administrator.`,
    'Access Denied'
  );

  // Only redirect to dashboard when user lacks 'show' permission (can't view this section at all)
  // For add/edit/delete denials, just block navigation — user stays on current page
  if (action === 'show') {
    router.navigate(['/app/dashboard']);
  }
  return false;
};
