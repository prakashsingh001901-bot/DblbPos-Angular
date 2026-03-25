import { Injectable } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from './api.service';
import { AdvanceTaxLedger } from '@shared/utils/invoice-calculations';

/**
 * Shared Advance Tax Service — single source of truth for advance tax
 * calculation across all Purchase & Sales modules.
 *
 * Replaces the duplicated `checkAndApplyAdvanceTax()` in:
 * - purchase-invoice-add/edit
 * - purchase-order-add/edit
 * - purchase-quotation-add/edit
 * - (future) sales-invoice-add/edit, sales-order-add/edit, etc.
 *
 * API endpoints (AdvanceTaxController.cs):
 *   POST /api/AdvanceTax/purchase/calculate
 *   POST /api/AdvanceTax/sales/calculate
 *   POST /api/AdvanceTax/purchase/validate
 *   POST /api/AdvanceTax/sales/validate
 *   GET  /api/AdvanceTax/ledger-entries
 */
@Injectable({ providedIn: 'root' })
export class AdvanceTaxService {
  private readonly base = '/AdvanceTax';

  constructor(private api: ApiService) {}

  // ═══════════════════════════════════════════════
  // Raw API calls — for direct usage if needed
  // ═══════════════════════════════════════════════

  calculatePurchase(payload: AdvanceTaxCalculatePayload): Observable<any> {
    return this.api.post<any>(`${this.base}/purchase/calculate`, payload);
  }

  calculateSales(payload: AdvanceTaxCalculatePayload): Observable<any> {
    return this.api.post<any>(`${this.base}/sales/calculate`, payload);
  }

  calculateTransfer(payload: AdvanceTaxTransferPayload): Observable<any> {
    return this.api.post<any>(`${this.base}/transfer/calculate`, payload);
  }

  validatePurchase(payload: AdvanceTaxValidatePayload): Observable<any> {
    return this.api.post<any>(`${this.base}/purchase/validate`, payload);
  }

  validateSales(payload: AdvanceTaxValidatePayload): Observable<any> {
    return this.api.post<any>(`${this.base}/sales/validate`, payload);
  }

  getLedgerEntries(masterId: number, voucherNo: string, voucherTypeId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/ledger-entries`, { masterId, voucherNo, voucherTypeId });
  }

  // ═══════════════════════════════════════════════
  // Unified helper — replaces duplicated checkAndApplyAdvanceTax()
  // ═══════════════════════════════════════════════

  /**
   * Check & apply advance tax on line items, then call back to the component
   * so it can run its own calculateTotal/recalculateAll.
   *
   * This does NOT touch calculateTotal — each page keeps its own version.
   * The callback pattern ensures PurchaseInvoice's TDS-aware recalculateAll()
   * and PurchaseOrder's simpler calculateTotal() both work unchanged.
   *
   * @param type        'purchase' | 'sales'
   * @param isAdvanceTax  whether the current warehouse has advance tax enabled
   * @param master      { warehouseId, ledgerId, date, shipAddressName?, billAddressName? }
   * @param lineItems   array of line items with id, productId, taxId, qty, netAmount, and rate
   * @param rateField   which field holds the rate — 'purchaseRate' | 'salesRate'
   * @param destroy$    component destroy subject for auto-unsubscribe
   * @param callback    called after applying results so component can recalculate totals + detectChanges
   */
  checkAndApply(
    type: 'purchase' | 'sales',
    isAdvanceTax: boolean,
    master: { warehouseId: number; ledgerId: number; date: string; shipAddressName?: string; billAddressName?: string },
    lineItems: any[],
    rateField: 'purchaseRate' | 'salesRate',
    destroy$: Subject<void>,
    callback: (result: AdvanceTaxApplyResult) => void
  ): void {
    // Guard — not applicable
    if (!isAdvanceTax || (master.warehouseId ?? 0) <= 0 || (master.ledgerId ?? 0) <= 0) {
      this.clearLineItemTaxState(lineItems);
      callback({ applied: false, advanceTaxLedgers: [], fromTaxAreaId: 0, fromTaxArea: '', fromTaxRegNo: '', toTaxAreaId: 0, toTaxArea: '', toTaxRegNo: '' });
      return;
    }

    const validItems = lineItems.filter(i => i.productId > 0 && (i[rateField] ?? 0) > 0 && (i.qty ?? 0) > 0);
    if (validItems.length === 0) {
      callback({ applied: false, advanceTaxLedgers: [], fromTaxAreaId: 0, fromTaxArea: '', fromTaxRegNo: '', toTaxAreaId: 0, toTaxArea: '', toTaxRegNo: '' });
      return;
    }

    const payload: AdvanceTaxCalculatePayload = {
      warehouseId: master.warehouseId,
      ledgerId: master.ledgerId,
      date: master.date,
      shipAddressName: master.shipAddressName ?? '',
      billAddressName: master.billAddressName ?? '',
      products: validItems.map(i => ({
        productId: i.productId,
        rowId: i.id,
        taxId: i.taxId,
        rate: i[rateField] ?? 0,
        qty: i.qty,
        netAmount: i.netAmount
      }))
    };

    const calculate$ = type === 'purchase'
      ? this.calculatePurchase(payload)
      : this.calculateSales(payload);

    calculate$.pipe(takeUntil(destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const { isAdvanceTax: isTax, productTaxDetails, advanceTaxSummary } = res.data;

          if (isTax && productTaxDetails) {
            for (const detail of productTaxDetails) {
              const item = lineItems.find(i => i.id === detail.rowId);
              if (item) {
                item.taxRate = detail.taxRate;
                item.taxCalculateMasterHeaderId = detail.taxCalculateMasterHeaderId;
                item.taxCalculateMasterHeaderDetails = detail.taxCalculateMasterHeaderDetails;
              }
            }

            const ledgers: AdvanceTaxLedger[] = (advanceTaxSummary ?? []).map((s: any) => ({
              advanceTaxLedgerID: s.taxDutiesLedgerId,
              taxType: s.taxType,
              taxComponent: s.taxComponent,
              taxPercent: s.taxPercent,
              taxAmount: s.taxAmount,
              taxDutiesLedgerId: s.taxDutiesLedgerId
            }));

            callback({
              applied: true,
              advanceTaxLedgers: ledgers,
              fromTaxAreaId: res.data.fromTaxAreaId ?? 0,
              fromTaxArea: res.data.fromTaxArea ?? '',
              fromTaxRegNo: res.data.fromTaxRegNo ?? '',
              toTaxAreaId: res.data.toTaxAreaId ?? 0,
              toTaxArea: res.data.toTaxArea ?? '',
              toTaxRegNo: res.data.toTaxRegNo ?? ''
            });
          } else {
            this.clearLineItemTaxState(lineItems);
            callback({ applied: false, advanceTaxLedgers: [], fromTaxAreaId: 0, fromTaxArea: '', fromTaxRegNo: '', toTaxAreaId: 0, toTaxArea: '', toTaxRegNo: '' });
          }
        }
      },
      error: () => {
        callback({ applied: false, advanceTaxLedgers: [], fromTaxAreaId: 0, fromTaxArea: '', fromTaxRegNo: '', toTaxAreaId: 0, toTaxArea: '', toTaxRegNo: '' });
      }
    });
  }

  private clearLineItemTaxState(lineItems: any[]): void {
    for (const item of lineItems) {
      item.taxCalculateMasterHeaderId = 0;
      item.taxCalculateMasterHeaderDetails = null;
    }
  }

  /**
   * Check & apply advance tax for Stock Transfer (warehouse-to-warehouse).
   * Uses warehouseIdFrom + warehouseIdTo instead of warehouseId + ledgerId.
   */
  checkAndApplyTransfer(
    isAdvanceTax: boolean,
    master: { warehouseIdFrom: number; warehouseIdTo: number; date: string },
    lineItems: any[],
    destroy$: Subject<void>,
    callback: (result: AdvanceTaxApplyResult) => void
  ): void {
    const empty: AdvanceTaxApplyResult = { applied: false, advanceTaxLedgers: [], fromTaxAreaId: 0, fromTaxArea: '', fromTaxRegNo: '', toTaxAreaId: 0, toTaxArea: '', toTaxRegNo: '' };

    if (!isAdvanceTax || (master.warehouseIdFrom ?? 0) <= 0 || (master.warehouseIdTo ?? 0) <= 0) {
      this.clearLineItemTaxState(lineItems);
      callback(empty);
      return;
    }

    const validItems = lineItems.filter(i => i.productId > 0 && (i.rate ?? 0) > 0 && (i.qty ?? 0) > 0);
    if (validItems.length === 0) {
      callback(empty);
      return;
    }

    const payload: AdvanceTaxTransferPayload = {
      warehouseIdFrom: master.warehouseIdFrom,
      warehouseIdTo: master.warehouseIdTo,
      date: master.date,
      products: validItems.map(i => ({
        productId: i.productId,
        rowId: i.id,
        taxId: i.taxId,
        rate: i.rate ?? 0,
        qty: i.qty,
        netAmount: i.amount ?? 0
      }))
    };

    this.calculateTransfer(payload).pipe(takeUntil(destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const { isAdvanceTax: isTax, productTaxDetails, advanceTaxSummary } = res.data;
          if (isTax && productTaxDetails) {
            for (const detail of productTaxDetails) {
              const item = lineItems.find(i => i.id === detail.rowId);
              if (item) {
                item.taxRate = detail.taxRate;
                item.taxCalculateMasterHeaderId = detail.taxCalculateMasterHeaderId;
                item.taxCalculateMasterHeaderDetails = detail.taxCalculateMasterHeaderDetails;
              }
            }
            const ledgers: AdvanceTaxLedger[] = (advanceTaxSummary ?? []).map((s: any) => ({
              advanceTaxLedgerID: s.taxDutiesLedgerId,
              taxType: s.taxType,
              taxComponent: s.taxComponent,
              taxPercent: s.taxPercent,
              taxAmount: s.taxAmount,
              taxDutiesLedgerId: s.taxDutiesLedgerId,
              ledgerName: s.ledgerName ?? ''
            }));
            callback({
              applied: true,
              advanceTaxLedgers: ledgers,
              fromTaxAreaId: res.data.fromTaxAreaId ?? 0,
              fromTaxArea: res.data.fromTaxArea ?? '',
              fromTaxRegNo: res.data.fromTaxRegNo ?? '',
              toTaxAreaId: res.data.toTaxAreaId ?? 0,
              toTaxArea: res.data.toTaxArea ?? '',
              toTaxRegNo: res.data.toTaxRegNo ?? ''
            });
          } else {
            this.clearLineItemTaxState(lineItems);
            callback(empty);
          }
        }
      },
      error: () => callback(empty)
    });
  }
}

// ═══════════════════════════════════════════════
// Interfaces
// ═══════════════════════════════════════════════

export interface AdvanceTaxCalculatePayload {
  warehouseId: number;
  ledgerId: number;
  date: string;
  shipAddressName?: string;
  billAddressName?: string;
  products: AdvanceTaxProductItem[];
}

export interface AdvanceTaxValidatePayload {
  warehouseId: number;
  ledgerId: number;
  date: string;
  shipAddressName?: string;
  billAddressName?: string;
  products: AdvanceTaxProductItem[];
}

export interface AdvanceTaxProductItem {
  productId: number;
  rowId: number;
  taxId: number;
  rate: number;
  qty: number;
  netAmount: number;
}

export interface AdvanceTaxTransferPayload {
  warehouseIdFrom: number;
  warehouseIdTo: number;
  date: string;
  products: AdvanceTaxProductItem[];
}

export interface AdvanceTaxApplyResult {
  applied: boolean;
  advanceTaxLedgers: AdvanceTaxLedger[];
  fromTaxAreaId: number;
  fromTaxArea: string;
  fromTaxRegNo: string;
  toTaxAreaId: number;
  toTaxArea: string;
  toTaxRegNo: string;
}
