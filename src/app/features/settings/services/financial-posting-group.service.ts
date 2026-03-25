import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { ApiResponse } from '@core/models/auth.models';

@Injectable({ providedIn: 'root' })
export class FinancialPostingGroupService {
  private base = '/FinancialPostingGroup';

  constructor(private api: ApiService) {}

  // ── Master CRUD ──
  getAll(): Observable<ApiResponse<any[]>> {
    return this.api.get<any[]>(`${this.base}/list`);
  }

  getById(id: number): Observable<ApiResponse<any>> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  save(model: any): Observable<ApiResponse<any>> {
    return this.api.post<any>(this.base, model);
  }

  update(model: any): Observable<ApiResponse<any>> {
    return this.api.put<any>(this.base, model);
  }

  delete(id: number): Observable<ApiResponse<any>> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  // ── Warehouse Mapping ──
  getMappingLookups(): Observable<ApiResponse<any>> {
    return this.api.get<any>(`${this.base}/mapping/lookups`);
  }

  getWarehouseMapping(warehouseId: number): Observable<ApiResponse<any[]>> {
    return this.api.get<any[]>(`${this.base}/mapping/${warehouseId}`);
  }

  saveWarehouseMapping(warehouseId: number, rows: any[]): Observable<ApiResponse<any>> {
    return this.api.post<any>(`${this.base}/mapping/save/${warehouseId}`, rows);
  }

  toggleActive(model: any): Observable<ApiResponse<any>> {
    return this.api.put<any>(`${this.base}/mapping/toggle-active`, model);
  }

  deleteMapping(id: number): Observable<ApiResponse<any>> {
    return this.api.delete<any>(`${this.base}/mapping/${id}`);
  }
}
