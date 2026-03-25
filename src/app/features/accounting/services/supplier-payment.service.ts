import { Injectable } from '@angular/core';
import { Observable, timer } from 'rxjs';
import { retry, timeout } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';

/**
 * Supplier Payment Service — matches Blazor IPaymentOut for Angular.
 * All endpoints map to PaymentOutController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class SupplierPaymentService {
  private readonly base = '/PaymentOut';

  constructor(private api: ApiService) {}

  /** List all supplier payments */
  getAll(): Observable<any> {
    return this.api.get<any>(`${this.base}/list`);
  }

  /** Get payment master by ID */
  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  /** Get full view data — matches Blazor SupplierPaymentDetailsPage.razor */
  getViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/view`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get form lookups — suppliers, cash/bank, payment types, invoice setting, company */
  getFormLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/form-lookups`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get payment allocations for a supplier — for supplier change */
  getPaymentAllocationsSupplier(ledgerId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/payment-allocations-supplier/${ledgerId}`);
  }

  /** Get payment allocations for a specific purchase invoice — from-invoice mode */
  getPaymentAllocations(purchaseMasterId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/payment-allocations/${purchaseMasterId}`);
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

  /** Check if payment no already exists */
  checkPaymentNoExists(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/check-payment-no`, model);
  }

  /** Delete a payment */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  /** Get invoice setting for a specific date */
  getInvoiceSetting(date?: string): Observable<any> {
    const params: any = {};
    if (date) params.date = date;
    return this.api.get<any>(`${this.base}/invoice-setting`, params);
  }

  /** Get ledger posting data for view modal */
  getLedgerPosting(voucherNo: string, voucherTypeId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/posting-data`, { voucherNo, voucherTypeId });
  }

  // ═══ Advance Payment Methods ═══

  /** List all advance payments */
  getAdvanceList(): Observable<any> {
    return this.api.get<any>(`${this.base}/advance/list`);
  }

  /** Get advance payment form lookups (suppliers with TDS info, cashBank, paymentTypes, tdsMasters, company) */
  getAdvanceFormLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/advance/form-lookups`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Save and approve advance payment */
  saveAdvanceApproved(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/advance/approve`, model);
  }

  /** Get advance payment view data */
  getAdvanceViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/advance/${id}/view`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Approve an existing advance payment draft */
  approveAdvanceDraft(id: number): Observable<any> {
    return this.api.post<any>(`${this.base}/advance/${id}/approve-draft`, {});
  }

  /** Get allocation data for link-invoice page */
  getAdvanceAllocationData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/advance/${id}/allocation-data`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Save advance payment invoice allocations */
  saveAdvanceLinkInvoices(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/advance/link-invoices`, model);
  }
}
