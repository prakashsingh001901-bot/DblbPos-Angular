import { Injectable, NgZone, OnDestroy } from '@angular/core';
import { Subject } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class TenantStateService implements OnDestroy {
  private warehouseChanged$ = new Subject<void>();
  private companyChanged$ = new Subject<void>();
  private financialYearChanged$ = new Subject<void>();

  /** Fires when another browser tab changes the default company/warehouse */
  private crossTabCompanyChanged$ = new Subject<void>();
  private crossTabWarehouseChanged$ = new Subject<void>();
  private crossTabFinancialYearChanged$ = new Subject<void>();

  /** BroadcastChannel for cross-tab tenant change notifications */
  private channel: BroadcastChannel | null = null;

  /** Observable that fires when warehouse mappings change (add/remove/set-default) — same tab only */
  readonly onWarehouseChanged = this.warehouseChanged$.asObservable();

  /** Observable that fires when the current user's default company changes — same tab only */
  readonly onCompanyChanged = this.companyChanged$.asObservable();

  /** Observable that fires when ANOTHER tab changes the default company */
  readonly onCrossTabCompanyChanged = this.crossTabCompanyChanged$.asObservable();

  /** Observable that fires when ANOTHER tab changes the default warehouse */
  readonly onCrossTabWarehouseChanged = this.crossTabWarehouseChanged$.asObservable();

  /** Observable that fires when the active financial year changes — same tab only */
  readonly onFinancialYearChanged = this.financialYearChanged$.asObservable();

  /** Observable that fires when ANOTHER tab changes the active financial year */
  readonly onCrossTabFinancialYearChanged = this.crossTabFinancialYearChanged$.asObservable();

  constructor(private ngZone: NgZone) {
    this.initBroadcastChannel();
  }

  ngOnDestroy(): void {
    this.channel?.close();
  }

  /** Call this after any warehouse mapping mutation */
  notifyWarehouseChanged(): void {
    this.warehouseChanged$.next();
    this.channel?.postMessage({ type: 'warehouse-changed' });
  }

  /** Call this after the current user's default company is changed */
  notifyCompanyChanged(): void {
    this.companyChanged$.next();
    this.channel?.postMessage({ type: 'company-changed' });
  }

  /** Broadcast company change to other tabs only (used by header modal which already refreshes its own tab) */
  broadcastCompanyChanged(): void {
    this.channel?.postMessage({ type: 'company-changed' });
  }

  /** Broadcast warehouse change to other tabs only (used by header modal which already refreshes its own tab) */
  broadcastWarehouseChanged(): void {
    this.channel?.postMessage({ type: 'warehouse-changed' });
  }

  /** Call this after the active financial year is changed */
  notifyFinancialYearChanged(): void {
    this.financialYearChanged$.next();
    this.channel?.postMessage({ type: 'financial-year-changed' });
  }

  private initBroadcastChannel(): void {
    if (typeof BroadcastChannel === 'undefined') return;
    this.channel = new BroadcastChannel('dblb-tenant-state');
    this.channel.onmessage = (event) => {
      this.ngZone.run(() => {
        const msg = event.data;
        if (msg?.type === 'company-changed') {
          this.crossTabCompanyChanged$.next();
        } else if (msg?.type === 'warehouse-changed') {
          this.crossTabWarehouseChanged$.next();
        } else if (msg?.type === 'financial-year-changed') {
          this.crossTabFinancialYearChanged$.next();
        }
      });
    };
  }
}
