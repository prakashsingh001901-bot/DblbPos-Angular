import { Injectable } from '@angular/core';
import { Observable, timer } from 'rxjs';
import { retry, timeout } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';

/**
 * Budget Details Service — matches Blazor BudgetMasterPage.razor + BudgetDetailsPage.razor
 * All endpoints map to BudgetDetailsController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class BudgetDetailsService {
  private readonly base = '/BudgetDetails';

  constructor(private api: ApiService) {}

  // ─── Master List ───

  getAllMasters(): Observable<any> {
    return this.api.get<any>(`${this.base}/masters`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  getMasterById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/masters/${id}`);
  }

  getDimensionCategories(): Observable<any> {
    return this.api.get<any>(`${this.base}/dimension-categories`);
  }

  saveMaster(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/masters`, model);
  }

  updateMaster(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/masters`, model);
  }

  deleteMaster(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/masters/${id}`);
  }

  checkHasDetails(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/masters/${id}/has-details`);
  }

  checkDimensionExists(attributeCategoryNameId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/check-dimension/${attributeCategoryNameId}`);
  }

  getUserPermissions(email: string): Observable<any> {
    return this.api.get<any>(`${this.base}/user-permissions?email=${encodeURIComponent(email)}`);
  }

  // ─── Detail Page ───

  loadBudgetDetails(budgetMasterId: number, attributeCategoryNameId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/load/${budgetMasterId}/${attributeCategoryNameId}`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  saveBulk(details: any[], masterStatus: string): Observable<any> {
    return this.api.post<any>(`${this.base}/save-bulk`, { details, masterStatus });
  }

  changeStatus(budgetMasterId: number, newStatus: string, userEmail: string): Observable<any> {
    return this.api.post<any>(`${this.base}/change-status`, { budgetMasterId, newStatus, userEmail });
  }
}
