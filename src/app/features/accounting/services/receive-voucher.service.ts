import { Injectable } from '@angular/core';
import { Observable, timer } from 'rxjs';
import { retry, timeout } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';

/**
 * Receive Voucher Service — matches Blazor IPaymentIn for ReceiveVoucher type.
 * All endpoints map to ReceiveVoucherController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class ReceiveVoucherService {
  private readonly base = '/ReceiveVoucher';

  constructor(private api: ApiService) {}

  /** List all receive vouchers */
  getAll(): Observable<any> {
    return this.api.get<any>(`${this.base}/list`);
  }

  /** Get full view data — matches Blazor ReceiveVoucherDetailsPage.razor */
  getViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/view`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get form lookups — cashOrBank, ledgers, company, invoice setting */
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

  /** Delete a receive voucher */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
