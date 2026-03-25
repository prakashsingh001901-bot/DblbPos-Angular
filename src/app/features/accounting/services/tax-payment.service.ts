import { Injectable } from '@angular/core';
import { Observable, timer } from 'rxjs';
import { retry, timeout } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';

/**
 * Tax Payment Service — matches Blazor PaymentPage.razor (TDS/TCS + Advance Tax).
 * All endpoints map to TaxPaymentController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class TaxPaymentService {
  private readonly base = '/TaxPayment';

  constructor(private api: ApiService) {}

  // ─── TDS/TCS Payment ───

  /** Lookups: warehouses, cashOrBank, defaultWarehouseId, company */
  getTdsTcsLookups(email: string): Observable<any> {
    return this.api.get<any>(`${this.base}/tds-tcs/lookups?email=${encodeURIComponent(email)}`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get supplier/customer ledgers by type (TDS or TCS) */
  getTdsTcsLedgers(type: string): Observable<any> {
    return this.api.get<any>(`${this.base}/tds-tcs/ledgers?type=${encodeURIComponent(type)}`);
  }

  /** Get charge ledgers for warehouse */
  getChargeLedgers(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/tds-tcs/charge-ledgers?warehouseId=${warehouseId}`);
  }

  /** Search posted TDS details */
  searchTdsTcs(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/tds-tcs/search`, request).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Save TDS/TCS payment */
  saveTdsTcs(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/tds-tcs/save`, request);
  }

  // ─── Advance Tax Reconciliation ───

  /** Lookups: ledgers, taxAreas, company */
  getAdvanceTaxLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/advance-tax/lookups`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Search advance tax ledger data */
  searchAdvanceTax(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/advance-tax/search`, request).pipe(
      timeout(60000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Save advance tax reconciliation */
  saveAdvanceTax(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/advance-tax/save`, request).pipe(
      timeout(60000)
    );
  }
}
