import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { ApiResponse } from '@core/models/auth.models';

export interface UserPartyMappingItem {
  id: number;
  userId: string;
  userEmail: string;
  userName: string;
  partyType: string;
  partyId: number;
  partyName: string;
  isActive: boolean;
  accountGroupId: number;
  tenantId: string;
  addedDate: string;
  addedBy: string;
  modifyDate: string | null;
  modifyBy: string | null;
}

export interface PartyItem {
  ledgerId: number;
  ledgerName: string;
  accountGroupId: number;
}

export interface UserItem {
  email: string;
  firstName: string;
  lastName: string;
  userType: string;
  isSingleVendorMappingOnly: boolean;
}

@Injectable({ providedIn: 'root' })
export class UserPartyMappingService {
  private base = '/UserPartyMapping';

  constructor(private api: ApiService) {}

  getUsers(): Observable<ApiResponse<UserItem[]>> {
    return this.api.get<UserItem[]>(`${this.base}/users`);
  }

  getVendorMappingCount(userEmail: string): Observable<ApiResponse<{ count: number }>> {
    return this.api.get<{ count: number }>(`${this.base}/vendor-mapping-count/${encodeURIComponent(userEmail)}`);
  }

  getParties(partyType: string): Observable<ApiResponse<PartyItem[]>> {
    return this.api.get<PartyItem[]>(`${this.base}/parties/${partyType}`);
  }

  getDefaultDates(): Observable<ApiResponse<{ fromDate: string; toDate: string }>> {
    return this.api.get<{ fromDate: string; toDate: string }>(`${this.base}/default-dates`);
  }

  getAll(filter: any): Observable<ApiResponse<UserPartyMappingItem[]>> {
    return this.api.post<UserPartyMappingItem[]>(`${this.base}/list`, filter);
  }

  getById(id: number): Observable<ApiResponse<UserPartyMappingItem>> {
    return this.api.get<UserPartyMappingItem>(`${this.base}/${id}`);
  }

  save(model: any): Observable<ApiResponse<any>> {
    return this.api.post<any>(this.base, model);
  }

  update(model: any): Observable<ApiResponse<any>> {
    return this.api.put<any>(this.base, model);
  }

  toggleStatus(id: number): Observable<ApiResponse<any>> {
    return this.api.put<any>(`${this.base}/${id}/toggle-status`, {});
  }

  delete(id: number): Observable<ApiResponse<any>> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
