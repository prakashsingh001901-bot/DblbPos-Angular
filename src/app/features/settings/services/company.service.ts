import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { ApiResponse } from '@core/models/auth.models';
import { Company, TaxAreaMaster, PrivilegePageMaster } from '@core/models/master.models';

@Injectable({ providedIn: 'root' })
export class CompanyService {
  private base = '/Company';

  constructor(private api: ApiService) {}

  // ── List ──
  getAll(): Observable<ApiResponse<Company[]>> {
    return this.api.get<Company[]>(`${this.base}/list-main`);
  }

  getById(id: number): Observable<ApiResponse<Company>> {
    return this.api.get<Company>(`${this.base}/edit/${id}`);
  }

  getByCompanyId(companyId: number): Observable<ApiResponse<Company>> {
    return this.api.get<Company>(`${this.base}/by-id/${companyId}`);
  }

  update(model: Company): Observable<ApiResponse<any>> {
    return this.api.put<any>(`${this.base}/update`, model);
  }

  save(model: any): Observable<ApiResponse<any>> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  checkNameExists(model: Company): Observable<ApiResponse<boolean>> {
    return this.api.post<boolean>(`${this.base}/check-name-exists`, model);
  }

  checkName(name: string): Observable<ApiResponse<boolean>> {
    return this.api.get<boolean>(`${this.base}/check-name/${encodeURIComponent(name)}`);
  }

  // ── Lookups ──
  getLedgersForTenant(): Observable<ApiResponse<any[]>> {
    return this.api.get<any[]>(`${this.base}/ledgers-for-tenant`);
  }

  getTaxAreas(): Observable<ApiResponse<TaxAreaMaster[]>> {
    return this.api.get<TaxAreaMaster[]>(`${this.base}/tax-areas`);
  }

  getPrivilegePagesMultiCompany(): Observable<ApiResponse<PrivilegePageMaster[]>> {
    return this.api.get<PrivilegePageMaster[]>(`${this.base}/privilege-pages-multi-company`);
  }

  getEditLookups(): Observable<ApiResponse<any>> {
    return this.api.get<any>(`${this.base}/edit-lookups`);
  }

  // ── Copy Company ──
  generateGuid(): Observable<ApiResponse<string>> {
    return this.api.get<string>(`${this.base}/generate-guid`);
  }

  registerNewCompany(request: any): Observable<ApiResponse<any>> {
    return this.api.post<any>(`${this.base}/register-new`, request);
  }

  copyMasters(request: any): Observable<ApiResponse<any>> {
    return this.api.post<any>(`${this.base}/copy-masters`, request);
  }

  // ── General Setting ──
  getGeneralSetting(): Observable<ApiResponse<any>> {
    return this.api.get<any>(`${this.base}/general-setting`);
  }

  updateGeneralSetting(model: any): Observable<ApiResponse<any>> {
    return this.api.put<any>(`${this.base}/general-setting`, model);
  }

  // ── Email Setting ──
  getEmailSetting(): Observable<ApiResponse<any>> {
    return this.api.get<any>(`${this.base}/email-setting`);
  }

  updateEmailSetting(model: any): Observable<ApiResponse<any>> {
    return this.api.put<any>(`${this.base}/email-setting`, model);
  }

  // ── Term Conditions ──
  getTermConditions(): Observable<ApiResponse<any[]>> {
    return this.api.get<any[]>(`${this.base}/term-conditions`);
  }

  saveTermConditions(items: any[], documentType: string): Observable<ApiResponse<any>> {
    return this.api.post<any>(`${this.base}/term-conditions`, { items, documentType });
  }

  deleteTermCondition(documentType: string): Observable<ApiResponse<any>> {
    return this.api.delete<any>(`${this.base}/term-conditions/${encodeURIComponent(documentType)}`);
  }

  // ── Employee Leave Allocation ──
  employeeLeaveAction(actionType: string): Observable<ApiResponse<any>> {
    return this.api.post<any>(`${this.base}/employee-leave-action`, { actionType });
  }
}
