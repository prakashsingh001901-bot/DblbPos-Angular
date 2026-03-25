import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Chart Of Account Service — matches Blazor ChartoflistDetails.razor
 * (AccountLedgerList + AccountGroupList).
 * All endpoints map to ChartOfAccountController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class ChartOfAccountService {
  private readonly base = '/ChartOfAccount';

  constructor(private api: ApiService) {}

  // ═══ Account Ledger ═══

  getAllLedgers(): Observable<any> {
    return this.api.get<any[]>(`${this.base}/ledgers/list`);
  }

  getLedgerById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/ledgers/${id}`);
  }

  getLedgerSerialNo(): Observable<any> {
    return this.api.get<string>(`${this.base}/ledgers/serial-no`);
  }

  saveLedger(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/ledgers`, model);
  }

  updateLedger(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/ledgers`, model);
  }

  deleteLedger(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/ledgers/${id}`);
  }

  // ═══ Account Group ═══

  getAllGroups(): Observable<any> {
    return this.api.get<any[]>(`${this.base}/groups/list`);
  }

  getGroupById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/groups/${id}`);
  }

  getGroupHierarchy(): Observable<any> {
    return this.api.get<any>(`${this.base}/groups/hierarchy`);
  }
}
