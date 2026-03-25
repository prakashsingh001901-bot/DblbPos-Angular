/**
 * Authentication Models — matches DblbPos.Api AuthController DTOs
 */

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  success: boolean;
  message: string;
  token: string;
  expires: string;
  refreshToken: string;
  requiresPasswordReset?: boolean;
  user: UserInfo;
}

export interface UserInfo {
  email: string;
  firstName: string;
  lastName: string;
  roleName: string;
  dashboardId: number;
  tenantId: string;
  mainTenantId: string;
  phoneNumber: string;
}

export interface User {
  email: string;
  firstName: string;
  lastName: string;
  roleName: string;
  dashboardId: number;
  tenantId: string;
  mainTenantId: string;
  phoneNumber: string;
}

export interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  error: string | null;
  isLoggedIn: boolean;
}

export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
}

export interface PaginatedResponse<T> {
  success: boolean;
  message: string;
  data: T[];
  totalCount: number;
  pageNumber: number;
  pageSize: number;
}

export interface ErrorResponse {
  success: boolean;
  message: string;
  errors?: { [key: string]: string };
  statusCode?: number;
}

// Privilege / Permission models — matches Blazor NavMenu.razor
export interface PrivilegeItem {
  privilegeId: number;
  formName: string;
  addAction: boolean;
  editAction: boolean;
  deleteAction: boolean;
  showAction: boolean;
  url: string;
}

export interface PrivilegeGroup {
  settingType: string;
  items: PrivilegeItem[];
}

// Company/Warehouse for header
export interface CompanyInfo {
  companyId: number;
  companyName: string;
}

export interface WarehouseInfo {
  warehouseId: number;
  name: string;
}
