import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { ApiResponse } from '@core/models/auth.models';

export interface BusinessPostingGroupItem {
  financialBusinessPostingGroupId: number;
  financialBusinessPostingGroupName: string;
  attributeCategoryNameId: number;
  isActive: boolean;
}

@Injectable({ providedIn: 'root' })
export class FinancialBusinessPostingGroupService {
  private base = '/FinancialBusinessPostingGroup';

  constructor(private api: ApiService) {}

  getAll(): Observable<ApiResponse<any[]>> {
    return this.api.get<any[]>(`${this.base}/list`);
  }

  getById(id: number): Observable<ApiResponse<any>> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  getLookups(): Observable<ApiResponse<any>> {
    return this.api.get<any>(`${this.base}/lookups`);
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
}
