import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Purchase Quotation Service — matches Blazor IPurchaseQuotation for Angular.
 * All endpoints map to PurchaseQuotationController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class PurchaseQuotationService {
  private readonly base = '/PurchaseQuotation';

  constructor(private api: ApiService) {}

  /** Search quotations with filters — matches Blazor PurchaseQuotationList OnSearchBtn / LoadGridData */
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

  /** Vendor search lookups — suppliers filtered by logged-in vendor user */
  vendorSearchLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/search-lookups`);
  }

  /** Vendor search — uses GetAllPurchaseQuotationASN (vendor-scoped) */
  vendorSearch(params: {
    fromDate?: string;
    toDate?: string;
    warehouseId?: number;
    ledgerId?: number;
    voucherNo?: string;
  }): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/search`, params as any);
  }

  /** Get full form lookup data for Add — matches Blazor PurchaseQuotationAdd LoadData() */
  getFormLookups(warehouseId?: number): Observable<any> {
    const params: any = {};
    if (warehouseId && warehouseId > 0) params.warehouseId = warehouseId;
    return this.api.get<any>(`${this.base}/form-lookups`, params);
  }

  /** Get view data — matches Blazor PurchaseQuotationDetailsPage */
  getViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/view`);
  }

  /** Get edit data — matches Blazor PurchaseQuotationEdit LoadData() */
  getEditData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/edit`);
  }

  /** Save new quotation — matches Blazor PurchaseQuotationAdd Save() */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Update existing quotation — matches Blazor PurchaseQuotationEdit Save() */
  update(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update`, model);
  }

  /** Delete quotation */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  /** Update status (Approve / Close / Re-Open) */
  updateStatus(id: number, status: string): Observable<any> {
    return this.api.put<any>(`${this.base}/${id}/status`, { status });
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

  /** Vendor form lookups — suppliers scoped to logged-in vendor, empty products (loaded via contract) */
  vendorFormLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/form-lookups`);
  }

  /** Get contract products for a vendor supplier — matches Blazor GetContractProducts + POSProductWithStock */
  getContractProducts(ledgerId: number, warehouseId: number, date: string): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/contract-products`, { ledgerId, warehouseId, date } as any);
  }
}
