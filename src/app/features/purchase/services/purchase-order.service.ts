import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Purchase Order Service — matches Blazor IPurchaseOrder for Angular.
 * All endpoints map to PurchaseOrderController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class PurchaseOrderService {
  private readonly base = '/PurchaseOrder';

  constructor(private api: ApiService) {}

  /** Search orders with filters — matches Blazor PurchasseOrderList OnSearchBtn / LoadGridData */
  search(params: {
    fromDate?: string;
    toDate?: string;
    warehouseId?: number;
    ledgerId?: number;
    voucherNo?: string;
  }): Observable<any> {
    return this.api.get<any>(`${this.base}/search`, params as any);
  }

  /** Get lookup data for filter panel */
  getSearchLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/search-lookups`);
  }

  /** Get full form lookup data for Add — matches Blazor PurchaseOrderAdd LoadData() */
  getFormLookups(warehouseId?: number): Observable<any> {
    const params: any = {};
    if (warehouseId && warehouseId > 0) params.warehouseId = warehouseId;
    return this.api.get<any>(`${this.base}/form-lookups`, params);
  }

  /** Get view data — matches Blazor PurchaseOrderViewPage */
  getViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/view`);
  }

  /** Get edit data — matches Blazor PurchaseOrderEdit LoadData() */
  getEditData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/edit`);
  }

  /** Save new order — matches Blazor PurchaseOrderAdd Save() */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Update existing order — matches Blazor PurchaseOrderEdit Save() */
  update(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update`, model);
  }

  /** Delete order */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  /** Update status (Send For Approval / Approved / ShortClose / Re-Open) */
  updateStatus(id: number, status: string): Observable<any> {
    return this.api.put<any>(`${this.base}/${id}/status`, { status });
  }

  /** Check if PO can be converted to PI */
  checkConvertToInvoice(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/check-convert`);
  }

  /** Validate line delete/qty change — matches Blazor LineDeleteValidation */
  lineValidation(payload: {
    masterId: number;
    lineId: number;
    isQtyValidation: boolean;
    lineQty: number;
    qtyType: string;
  }): Observable<any> {
    return this.api.post<any>(`${this.base}/line-validation`, payload);
  }

  /** Get supplier multi-addresses */
  getSupplierAddresses(ledgerId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/supplier-addresses/${ledgerId}`);
  }

  /** Regenerate voucher no on date change */
  getVoucherNo(date?: string): Observable<any> {
    const params: any = {};
    if (date) params.date = date;
    return this.api.get<any>(`${this.base}/voucher-no`, params);
  }

  /** Get products by warehouse */
  getProductsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-warehouse/${warehouseId}`);
  }

  /** Get product batch details — matches Blazor EditBatchDetails(productView, false) */
  getProductBatchDetails(warehouseId: number, productId: number, qty: number, focQty: number = 0, testerQty: number = 0, rowId: number = 1): Observable<any> {
    return this.api.get<any>(`${this.base}/product-batch-details`, { warehouseId, productId, qty, focQty, testerQty, rowId });
  }

  /** Get dimension categories — reuses PurchaseInvoice endpoint (shared dimension logic) */
  getDimensionCategories(): Observable<any> {
    return this.api.get<any>('/PurchaseInvoice/dimension-categories');
  }

  /** Get all dimension rows for a category — matches Blazor OnSelectDimensionCategory grouping */
  getDimensionRows(dimensionCategoryNameId: number): Observable<any> {
    return this.api.get<any>('/PurchaseInvoice/dimension-rows', { dimensionCategoryNameId });
  }

  /** Get saved dimension set data for an order — used by Edit to restore selection */
  getDimensionSetData(dimensionCategoryNameId: number, orderMasterId: number, applicableFor: string): Observable<any> {
    return this.api.get<any>('/PurchaseInvoice/dimension-set-data', { dimensionCategoryNameId, orderMasterId, applicableFor });
  }

  /** Get attribute mappings — matches Blazor LoadAttributeData / LoadAttributeDataOnEdit */
  getAttributeMappings(warehouseId: number, orderMasterId: number = 0): Observable<any> {
    const params: any = { warehouseId };
    if (orderMasterId > 0) params.orderMasterId = orderMasterId;
    return this.api.get<any>(`${this.base}/attribute-mappings`, params);
  }

  /** Save attribute details — matches Blazor SaveAttributeData() */
  saveAttributeDetails(payload: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save-attribute-details`, payload);
  }

  /** Check overdue payments — matches Blazor CheckOverDue() */
  checkOverdue(ledgerId: number, date?: string): Observable<any> {
    const params: any = {};
    if (date) params.date = date;
    return this.api.get<any>(`${this.base}/check-overdue/${ledgerId}`, params);
  }

  /** Check credit limit — matches Blazor CheckCreditLimitExceed() */
  checkCreditLimit(ledgerId: number, date?: string): Observable<any> {
    const params: any = {};
    if (date) params.date = date;
    return this.api.get<any>(`${this.base}/check-credit-limit/${ledgerId}`, params);
  }

  /** Get data to convert PQ to PO — matches Blazor PurchaseOrderQuotationAdd LoadData() */
  getConvertFromQuotation(quotationId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/convert-from-quotation/${quotationId}`);
  }

  /** Download Excel template — matches Blazor GenerateExcel() */
  downloadTemplate(): Observable<Blob> {
    return this.api.getBlob(`${this.base}/download-template`);
  }

  // ═══════════════════════════════════════════════
  // VENDOR PORTAL — Purchase Order ASN
  // ═══════════════════════════════════════════════

  /** Vendor search lookups — matches Blazor PurchaseOrderListASN OnInitializedAsync() */
  vendorSearchLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/search-lookups`);
  }

  /** Vendor search — matches Blazor PurchaseOrderListASN LoadGridData() */
  vendorSearch(params: {
    fromDate?: string;
    toDate?: string;
    warehouseId?: number;
    ledgerId?: number;
    voucherNo?: string;
  }): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/search`, params as any);
  }

  /** Vendor view — matches Blazor PurchaseOrderViewPageASN LoadData() */
  vendorView(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/${id}/view`);
  }

  // ═══════════════════════════════════════════════
  // VENDOR PORTAL — Purchase ASN Add
  // ═══════════════════════════════════════════════

  /** Get form lookups for ASN Add — matches Blazor PurchaseASNAdd OnInitializedAsync + LoadData */
  vendorAsnFormLookups(purchaseOrderId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/asn-form-lookups`, { purchaseOrderId });
  }

  /** Get batch details for a product in ASN — matches Blazor EditBatchDetails */
  vendorAsnBatchDetails(
    warehouseId: number, productId: number,
    qty: number, focQty: number, testerQty: number, rowId: number
  ): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/asn-batch-details`, {
      warehouseId, productId, qty, focQty, testerQty, rowId
    });
  }

  /** Save new ASN — matches Blazor PurchaseASNAdd Save() */
  vendorAsnSave(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/vendor/asn-save`, model);
  }

  // ═══════════════════════════════════════════════
  // VENDOR PORTAL — Purchase ASN List
  // ═══════════════════════════════════════════════

  /** ASN search lookups — matches Blazor PurchaseASNList OnInitializedAsync() */
  vendorAsnSearchLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/asn-search-lookups`);
  }

  /** ASN search — matches Blazor PurchaseASNList LoadGridData() */
  vendorAsnSearch(params: {
    fromDate?: string;
    toDate?: string;
    warehouseId?: number;
    ledgerId?: number;
    voucherNo?: string;
  }): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/asn-search`, params as any);
  }

  /** Update ASN status — matches Blazor PurchaseASNList OnSubmitChangeStatusAsync() */
  vendorAsnUpdateStatus(payload: {
    purchaseAsnId: number;
    nextStatusId: number;
    nextStatusName: string;
    comments?: string;
  }): Observable<any> {
    return this.api.put<any>(`${this.base}/vendor/asn-update-status`, payload);
  }

  // ═══════════════════════════════════════════════
  // VENDOR PORTAL — Purchase ASN View
  // ═══════════════════════════════════════════════

  /** ASN view data — matches Blazor PurchaseASNViewPage.razor LoadData() */
  vendorAsnView(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/asn-view/${id}`);
  }

  /** ASN edit lookups — loads existing ASN data + form lookups for editing (Draft only) */
  vendorAsnEditLookups(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/asn-edit-lookups/${id}`);
  }

  /** ASN history — get status-change history records for a specific ASN */
  vendorAsnHistory(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/asn-history/${id}`);
  }
}
