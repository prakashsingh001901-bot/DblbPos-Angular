import { Injectable } from '@angular/core';
import { Observable, timer } from 'rxjs';
import { retry, timeout } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';

/**
 * Tax Reconciliation Service — matches Blazor ReconciliationPage.razor
 * (TDS/TCS Reconciliation + Advance Tax Reconciliation).
 * All endpoints map to TaxReconciliationController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class TaxReconciliationService {
  private readonly base = '/TaxReconciliation';

  constructor(private api: ApiService) {}

  // ─── TDS/TCS Reconciliation ───

  /** Lookups: tdsMasters + company */
  getTdsTcsRecoLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/tds-tcs-reco/lookups`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get supplier/customer ledgers by type (TDS=supplier, TCS=customer) */
  getTdsTcsRecoLedgers(type: string): Observable<any> {
    return this.api.get<any>(`${this.base}/tds-tcs-reco/ledgers?type=${encodeURIComponent(type)}`);
  }

  /** Search posted TDS details for reconciliation */
  searchTdsTcsReco(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/tds-tcs-reco/search`, request).pipe(
      timeout(60000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Save TDS/TCS reconciliation */
  saveTdsTcsReco(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/tds-tcs-reco/save`, request).pipe(
      timeout(60000)
    );
  }

  // ─── Advance Tax Reconciliation ───

  /** Lookups: taxAreas + ledgers + company */
  getAdvanceTaxRecoLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/advance-tax-reco/lookups`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Search advance tax ledger data for reconciliation */
  searchAdvanceTaxReco(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/advance-tax-reco/search`, request).pipe(
      timeout(60000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Save advance tax reconciliation */
  saveAdvanceTaxReco(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/advance-tax-reco/save`, request).pipe(
      timeout(60000)
    );
  }
}
