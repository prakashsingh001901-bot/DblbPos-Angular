import { Injectable } from '@angular/core';
import { Observable, timer } from 'rxjs';
import { retry, timeout } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';

/**
 * Journal Voucher Service — matches Blazor IJournalVoucher for Angular.
 * All endpoints map to JournalVoucherController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class JournalVoucherService {
  private readonly base = '/JournalVoucher';

  constructor(private api: ApiService) {}

  /** List all journal vouchers */
  getAll(): Observable<any> {
    return this.api.get<any>(`${this.base}/list`);
  }

  /** Get journal master by ID */
  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  /** Get full view data — matches Blazor JournalVoucherDetailsPage.razor */
  getViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/view`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get form lookups — ledgers, company, invoice setting, negativeCash */
  getFormLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/form-lookups`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get edit data — master + details + lookups */
  getEditData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/edit`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Check ledger balance */
  checkBalance(ledgerId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/check-balance/${ledgerId}`);
  }

  /** Save as draft */
  saveDraft(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/draft`, model);
  }

  /** Save and approve */
  saveAndApprove(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/approve`, model);
  }

  /** Approve an existing draft */
  approveDraft(id: number): Observable<any> {
    return this.api.post<any>(`${this.base}/${id}/approve-draft`, {});
  }

  /** Update draft */
  updateDraft(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update-draft`, model);
  }

  /** Update and approve */
  updateAndApprove(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update-approve`, model);
  }

  /** Delete a journal voucher */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  }
