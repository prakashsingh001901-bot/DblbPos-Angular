import { Injectable } from '@angular/core';
import { Observable, of, timer } from 'rxjs';
import { catchError, retry, timeout } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import {
  PurchaseFormLookups, SupplierAddress,
  DimensionCategoryLookup, AttributeMasterDetail
} from '@core/models/purchase.models';

/**
 * Purchase Return Service — matches Blazor IPurchaseReturn for Angular.
 * All endpoints map to PurchaseReturnController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class PurchaseReturnService {
  private readonly base = '/PurchaseReturn';

  constructor(private api: ApiService) {}

  /** Search purchase returns with filters */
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

  /** Get all form lookup data in one call */
  getFormLookups(warehouseId?: number): Observable<any> {
    const params: any = {};
    if (warehouseId && warehouseId > 0) params.warehouseId = warehouseId;
    return this.api.get<PurchaseFormLookups>(`${this.base}/form-lookups`, params).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(2000) })
    );
  }

  /** Get data for converting a Purchase Invoice to a Purchase Return */
  getConvertFromInvoice(invoiceId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/convert-from-invoice/${invoiceId}`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(2000) })
    );
  }

  /** Get edit data — master + line items + all form lookups */
  getEditData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/edit-data/${id}`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(2000) })
    );
  }

  /** Get full view data */
  getViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/view`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(2000) })
    );
  }

  /** Save and approve */
  saveAndApprove(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/approve`, model);
  }

  /** Save as draft */
  saveDraft(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/draft`, model);
  }

  /** Update and approve */
  updateApprove(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update-approve`, model);
  }

  /** Update as draft */
  updateDraft(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update-draft`, model);
  }

  /** Delete purchase return */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  /** Get products for a specific warehouse */
  getProductsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-warehouse/${warehouseId}`);
  }

  /** Get supplier multi-addresses */
  getSupplierAddresses(ledgerId: number): Observable<any> {
    return this.api.get<SupplierAddress[]>(`${this.base}/supplier-addresses/${ledgerId}`);
  }

  /** Get product barcodes for batch details */
  getProductBarcodes(warehouseId: number, productId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/product-barcodes`, { warehouseId, productId });
  }

  /** Get posting data */
  getPostingData(params: {
    voucherNo: string;
    voucherTypeId: number;
    masterId: number;
    applicableFor: string;
    documentType?: string;
  }): Observable<any> {
    return this.api.post<any>(`${this.base}/posting-data`, {
      ...params,
      documentType: params.documentType || 'Purchase Return'
    });
  }

  /** Get dimension categories */
  getDimensionCategories(): Observable<any> {
    return this.api.get<DimensionCategoryLookup[]>(`${this.base}/dimension-categories`).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Get attribute mappings */
  getAttributeMappingsForEdit(warehouseId: number, orderMasterId: number, type: string): Observable<any> {
    return this.api.get<AttributeMasterDetail[]>(`${this.base}/attribute-mappings`, { warehouseId, orderMasterId, type }).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Save attribute details */
  saveAttributeDetails(payload: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save-attribute-details`, payload);
  }

  /** Get dimension set data for edit */
  getDimensionSetData(dimensionCategoryNameId: number, orderMasterId: number, applicableFor: string): Observable<any> {
    return this.api.get<any>(`${this.base}/dimension-set-data`, { dimensionCategoryNameId, orderMasterId, applicableFor }).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Get dimension rows */
  getDimensionRows(dimensionCategoryNameId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/dimension-rows`, { dimensionCategoryNameId }).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Validate return quantities against invoice limits */
  validateQty(payload: any): Observable<any> {
    return this.api.post<any>(`${this.base}/validate-qty`, payload);
  }

  /** Get PUOM mappings for a product — used by SetProductUnitConversion */
  getUnitConversionByProduct(productId: number): Observable<any> {
    return this.api.get<any>(`/Unit/puom/by-product/${productId}`);
  }
}
