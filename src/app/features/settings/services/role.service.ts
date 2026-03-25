import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { ApiResponse } from '@core/models/auth.models';

export interface RoleItem {
  id: string;
  name: string;
  moduleCount: number;
}

export interface PrivilegeItem {
  privilegeId: number;
  formName: string;
  settingType: string;
  addAction: boolean;
  editAction: boolean;
  deleteAction: boolean;
  showAction: boolean;
  roleName: string;
}

export interface RolePermissionData {
  roleId: string;
  roleName: string;
  privileges: PrivilegeItem[];
}

@Injectable({
  providedIn: 'root'
})
export class RoleService {
  private readonly endpoint = '/Role';

  constructor(private api: ApiService) {}

  getRoles(): Observable<ApiResponse<RoleItem[]>> {
    return this.api.get<RoleItem[]>(`${this.endpoint}/list`);
  }

  createRole(name: string): Observable<ApiResponse<any>> {
    return this.api.post<any>(this.endpoint, { name });
  }

  deleteRole(id: string): Observable<ApiResponse<any>> {
    return this.api.delete<any>(`${this.endpoint}/${id}`);
  }

  getPermissions(roleName: string): Observable<ApiResponse<RolePermissionData>> {
    return this.api.get<RolePermissionData>(`${this.endpoint}/permissions/${encodeURIComponent(roleName)}`);
  }

  savePermissions(roleName: string, privileges: PrivilegeItem[]): Observable<ApiResponse<any>> {
    return this.api.post<any>(
      `${this.endpoint}/permissions/${encodeURIComponent(roleName)}`,
      { privileges }
    );
  }
}
