import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Indent Service — matches Blazor IIndent for Angular.
 * All endpoints map to IndentController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class IndentService {
  private readonly base = '/Indent';

  constructor(private api: ApiService) {}

  /** Search indents with filters — matches Blazor IndentList OnSearchBtn */
  search(params: {
    fromDate?: string;
    toDate?: string;
    indentNo?: string;
  }): Observable<any> {
    return this.api.get<any>(`${this.base}/search`, params as any);
  }

  /** Get search lookups for filter panel */
  getSearchLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/search-lookups`);
  }

  /** Get form lookups for Add — matches Blazor IndentAdd LoadData() */
  getFormLookups(warehouseId?: number): Observable<any> {
    const params: any = {};
    if (warehouseId && warehouseId > 0) params.warehouseId = warehouseId;
    return this.api.get<any>(`${this.base}/form-lookups`, params);
  }

  /** Get view data — matches Blazor IndentViewPage */
  getViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/view`);
  }

  /** Get edit data — matches Blazor IndentEdit LoadData() */
  getEditData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/edit`);
  }

  /** Save new indent — matches Blazor IndentAdd Save() */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Update indent — matches Blazor IndentEdit Save() */
  update(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update`, model);
  }

  /** Delete indent — matches Blazor IndentList Delete() */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  /** Update status — matches Blazor IndentViewPage SubmitOrderStatus / ConfirmAction */
  updateStatus(id: number, status: string, comments?: string): Observable<any> {
    return this.api.post<any>(`${this.base}/${id}/update-status`, { status, comments });
  }

  /** Get warehouse products — matches Blazor ChangeProductbyWarehouse() */
  getWarehouseProducts(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/warehouse-products`, { warehouseId } as any);
  }

  // ── Category Approval — matches Blazor IndentCategoryManagerApprovalList.razor ──

  /** Get lookups for category approval page */
  getCategoryApprovalLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/category-approval/lookups`);
  }

  /** Search category approval list */
  categoryApprovalSearch(params: {
    fromDate?: string;
    toDate?: string;
    warehouseId?: number;
    indentNo?: string;
  }): Observable<any> {
    return this.api.get<any>(`${this.base}/category-approval/search`, params as any);
  }

  /** Get batch details for a product */
  getCategoryApprovalBatchDetails(productId: number, warehouseId: number, binId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/category-approval/batch-details`, { productId, warehouseId, binId } as any);
  }

  /** Approve items — matches Blazor OnApproveAll */
  categoryApprove(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/category-approval/approve`, request);
  }

  /** Check existing MRS for merge confirmation */
  checkExistingMRS(items: any[]): Observable<any> {
    return this.api.post<any>(`${this.base}/category-approval/check-existing-mrs`, items);
  }

  /** Reject items — matches Blazor OnRejectAll */
  categoryReject(items: any[]): Observable<any> {
    return this.api.post<any>(`${this.base}/category-approval/reject`, items);
  }

  // ── MRS Details — matches Blazor IndentMRSList.razor ──

  /** Get lookups for MRS page (ledgers, bins, warehouses, company, employee) */
  getMrsLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/mrs/lookups`);
  }

  /** Search MRS list */
  mrsSearch(params: {
    fromDate?: string;
    toDate?: string;
    indentNo?: string;
    showOnlyNotClosed?: boolean;
  }): Observable<any> {
    return this.api.get<any>(`${this.base}/mrs/search`, params as any);
  }

  /** Get MRS details by header ID */
  getMrsDetails(headerId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/mrs/${headerId}/details`);
  }

  /** Save proposed vendor details */
  mrsSaveProposedVendors(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/mrs/save-proposed-vendors`, request);
  }

  /** Toggle visible for single line */
  mrsSetVisibleForLine(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/mrs/set-visible-for-line`, request);
  }

  /** Set visible for all lines */
  mrsSetVisibleForAll(items: any[]): Observable<any> {
    return this.api.post<any>(`${this.base}/mrs/set-visible-for-all`, items);
  }

  /** Send for approval */
  mrsSendForApproval(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/mrs/send-for-approval`, request);
  }

  /** Approve or Reject MRS */
  mrsApproveReject(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/mrs/approve-reject`, request);
  }

  /** Publish MRS (create Procurement Request) */
  mrsPublish(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/mrs/publish`, request);
  }

  /** Split and create new MRS */
  mrsSplit(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/mrs/split`, request);
  }

  /** Merge selected MRS */
  mrsMerge(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/mrs/merge`, request);
  }

  // ── Procurement — Vendor Portal ──

  /** Get lookups for vendor procurement page */
  getProcurementVendorLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/procurement/vendor/lookups`);
  }

  /** Search procurement request details for vendor */
  procurementVendorSearch(params: {
    fromDate?: string;
    toDate?: string;
    warehouseId?: number;
    requestNo?: string;
    ledgerId?: number;
  }): Observable<any> {
    return this.api.get<any>(`${this.base}/procurement/vendor/search`, params as any);
  }
}
