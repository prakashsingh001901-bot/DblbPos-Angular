import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Cashier Handover Service — matches Blazor ICashierHandoverService.
 * All endpoints map to CashierHandoverController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class CashierHandoverService {
  private readonly base = '/CashierHandover';

  constructor(private api: ApiService) {}

  /** Pending handovers sent TO current user (for approve/reject) */
  getPending(): Observable<any> {
    return this.api.get<any>(`${this.base}/pending`);
  }

  /** Approved handovers received by current user */
  getApprovedReceived(): Observable<any> {
    return this.api.get<any>(`${this.base}/approved-received`);
  }

  /** "View Send Postings" — 3 tabs: pending, approved, rejected (FROM current user) */
  getMyPostings(): Observable<any> {
    return this.api.get<any>(`${this.base}/my-postings`);
  }

  /** Count of rejected postings for badge */
  getRejectedCount(): Observable<any> {
    return this.api.get<any>(`${this.base}/rejected-count`);
  }

  /** Ledger postings for a specific document number */
  getLedgerPostingsByDocument(documentNo: string): Observable<any> {
    return this.api.get<any>(`${this.base}/ledger-postings`, { documentNo });
  }

  /** Calculate ledger amount for Add form */
  getLedgerAmount(date: string, accountGroupId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/ledger-amount`, { date, accountGroupId });
  }

  /** Calculate ledger amount by doc for re-send after reject */
  getLedgerAmountByDoc(documentNo: string): Observable<any> {
    return this.api.get<any>(`${this.base}/ledger-amount-by-doc`, { documentNo });
  }

  /** Tenant users for Assign To dropdown */
  getUsers(): Observable<any> {
    return this.api.get<any>(`${this.base}/users`);
  }

  /** Save new cashier handover */
  save(payload: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, payload);
  }

  /** Re-send rejected handover for approval */
  resend(payload: any): Observable<any> {
    return this.api.post<any>(`${this.base}/resend`, payload);
  }

  /** Approve a cashier handover */
  approve(documentNo: string): Observable<any> {
    return this.api.post<any>(`${this.base}/approve/${documentNo}`, {});
  }

  /** Reject a cashier handover */
  reject(documentNo: string): Observable<any> {
    return this.api.post<any>(`${this.base}/reject/${documentNo}`, {});
  }
}
