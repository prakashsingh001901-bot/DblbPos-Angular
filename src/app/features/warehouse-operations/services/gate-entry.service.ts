import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Gate Entry Service — matches Blazor IGateOutEntry for Angular.
 * All endpoints map to GateEntryController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class GateEntryService {
  private readonly base = '/GateEntry';

  constructor(private api: ApiService) {}

  /** Get form lookups — ASN list, warehouses, gate entry number, default warehouse */
  getFormLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/form-lookups`);
  }

  /** Get ledgers by account group ID (22=Supplier, 26=Customer) */
  getLedgersByGroup(groupId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/ledgers/${groupId}`);
  }

  /** Get warehouses as party code options (for Transfer source type) */
  getWarehouseParties(): Observable<any> {
    return this.api.get<any>(`${this.base}/warehouse-parties`);
  }

  /** Get source numbers based on party code, source type, and warehouse */
  getSourceNumbers(partyCode: number, sourceType: string, warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/source-numbers`, { partyCode, sourceType, warehouseId });
  }

  /** Check if gate entry already exists for given source */
  checkExists(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/check-exists`, model);
  }

  /** Save gate entry — matches Blazor GateEntryModalPost */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Get lookups for posted gate entry list — warehouses, default warehouse, filterDateRange, isAdmin */
  getPostedLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/posted-lookups`);
  }

  /** Search posted gate entries with filters */
  searchPosted(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/posted-search`, params);
  }

  /** Get distinct source numbers for posted entries by source type */
  getDistinctSourceNo(sourceType: string): Observable<any> {
    return this.api.get<any>(`${this.base}/posted-distinct-source-no`, { sourceType });
  }

  /** Get a single gate entry by ID — for edit modal */
  getGateEntryById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/by-id/${id}`);
  }

  /** Update editable fields of a gate entry */
  updateGateEntry(id: number, model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update/${id}`, model);
  }

  // ── Quality Check endpoints ──

  /** Get QC form lookups — gate entries, reasons, voucher number, default warehouse */
  getQcLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/qc-lookups`);
  }

  /** Get items + metadata for a gate entry (QC product dropdown) */
  getQcGateEntryItems(gateEntryNo: string): Observable<any> {
    return this.api.get<any>(`${this.base}/qc-gate-entry-items`, { gateEntryNo });
  }

  /** Get barcodes filtered by batch for selected product */
  getQcProductBarcodes(productId: number, warehouseId: number, binId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/qc-product-barcodes`, { productId, warehouseId, binId });
  }

  /** Get batch ID for a barcode+product combination */
  getQcBatchId(productId: number, barcodeNo: string): Observable<any> {
    return this.api.get<any>(`${this.base}/qc-batch-id`, { productId, barcodeNo });
  }

  /** Check bin exists and is not blocked */
  checkQcBin(binId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/qc-check-bin`, { binId });
  }

  /** Save quality check entries (pass/fail) */
  saveQualityCheck(entries: any[]): Observable<any> {
    return this.api.post<any>(`${this.base}/qc-save`, entries);
  }

  /** Save barcode from QC barcode modal */
  saveQcBarcode(barcode: any): Observable<any> {
    return this.api.post<any>(`${this.base}/qc-save-barcode`, barcode);
  }

  /** Get product detail for barcode modal pre-fill (SalesRate, PurchaseRate, Mrp, SkuNo) */
  getQcProductDetail(productId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/qc-product-detail`, { productId });
  }

  /** Check if barcode already exists */
  checkQcBarcodeExists(barcodeNo: string): Observable<any> {
    return this.api.get<any>(`${this.base}/qc-check-barcode`, { barcodeNo });
  }

  // ── Posted Quality Check endpoints ──

  /** Get lookups for posted QC list — warehouses, products, default warehouse, filterDateRange, isAdmin */
  getPostedQcLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/posted-qc-lookups`);
  }

  /** Search posted quality check entries with filters */
  searchPostedQc(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/posted-qc-search`, params);
  }

  /** Rollback a posted quality check entry */
  rollbackPostedQc(id: number): Observable<any> {
    return this.api.post<any>(`${this.base}/posted-qc-rollback`, { id });
  }

  // ── Warehouse Receipt (GRN) endpoints ──

  /** Get GRN form lookups — warehouses, gate entries, default warehouse */
  getGrnLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/grn-lookups`);
  }

  /** Get gate entries for GRN by warehouse */
  getGrnGateEntries(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/grn-gate-entries`, { warehouseId });
  }

  /** Get attribute mappings for GRN process */
  getGrnAttributes(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/grn-attributes`, { warehouseId });
  }

  /** Check partial QC on GRN */
  checkPartialQcOnGRN(gateEntryNo: string): Observable<any> {
    return this.api.post<any>(`${this.base}/grn-check-partial-qc`, { gateEntryNo });
  }

  /** Get QC details for GRN grid — entries + device list */
  getGrnQcDetails(gateEntryNo: string, qcType: string, warehouseId: number): Observable<any> {
    return this.api.post<any>(`${this.base}/grn-qc-details`, { gateEntryNo, qcType, warehouseId });
  }

  /** Save GRN — validates, generates voucher, posts entries, saves attributes */
  saveGrn(data: any): Observable<any> {
    return this.api.post<any>(`${this.base}/grn-save`, data);
  }

  // ── Posted Warehouse Receipt (GRN) endpoints ──

  /** Get lookups for posted GRN list — warehouses, default warehouse, filterDateRange, isAdmin */
  getPostedGrnLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/posted-grn-lookups`);
  }

  /** Search posted GRN entries with filters */
  searchPostedGrn(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/posted-grn-search`, params);
  }

  /** Rollback a posted GRN entry */
  rollbackPostedGrn(id: number): Observable<any> {
    return this.api.post<any>(`${this.base}/posted-grn-rollback`, { id });
  }

  /** Get print receipt HTML for a posted GRN entry */
  getPostedGrnReceipt(id: number, sourceType: string): Observable<any> {
    return this.api.get<any>(`${this.base}/posted-grn-receipt`, { id, sourceType });
  }

  // ── Gate Out Entry endpoints ──

  /** Get lookups for gate out entry list — warehouses, default warehouse, filterDateRange, isAdmin */
  getGateOutLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/gate-out-lookups`);
  }

  /** Search gate out entries with filters */
  searchGateOut(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/gate-out-search`, params);
  }

  /** Post (mark as done) a gate out entry */
  postGateOut(data: { id: number; invoiceNo: string; type: string; vehicleNo?: string }): Observable<any> {
    return this.api.post<any>(`${this.base}/gate-out-post`, data);
  }
}
