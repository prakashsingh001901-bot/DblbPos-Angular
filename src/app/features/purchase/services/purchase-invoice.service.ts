import { Injectable } from '@angular/core';
import { Observable, of, timer } from 'rxjs';
import { catchError, retry, timeout } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import {
  PurchaseInvoiceView, PurchaseFormLookups, SupplierAddress,
  PurchaseAsnLookup, PostedGrnLookup, DimensionCategoryLookup, AttributeMasterDetail
} from '@core/models/purchase.models';

/**
 * Purchase Invoice Service — matches Blazor IPurchaseInvoice for Angular.
 * All endpoints map to PurchaseInvoiceController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class PurchaseInvoiceService {
  private readonly base = '/PurchaseInvoice';

  constructor(private api: ApiService) {}

  /** List all purchase invoices (paginated) */
  getAll(pageNumber = 1, pageSize = 10, searchTerm?: string): Observable<any> {
    return this.api.getPaginated<PurchaseInvoiceView[]>(
      `${this.base}/list`, pageNumber, pageSize, searchTerm ? { searchTerm } : undefined
    );
  }

  /** Search purchase invoices with filters — matches Blazor PurchaseInvoiceSearch */
  search(params: {
    fromDate?: string;
    toDate?: string;
    warehouseId?: number;
    ledgerId?: number;
    voucherNo?: string;
  }): Observable<any> {
    return this.api.get<PurchaseInvoiceView[]>(`${this.base}/search`, params as any);
  }

  /** Get lookup data for filter panel — warehouses, suppliers, default date range */
  getSearchLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/search-lookups`);
  }

  /** Get purchase invoice by ID */
  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  /** Get purchase invoice with details */
  getDetails(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/details`);
  }

  /** Get full view data — matches Blazor PurchaseInvoiceDetailsPage.razor */
  getViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/view`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get all form lookup data in one call */
  getFormLookups(warehouseId?: number): Observable<any> {
    const params: any = {};
    if (warehouseId && warehouseId > 0) params.warehouseId = warehouseId;
    return this.api.get<PurchaseFormLookups>(`${this.base}/form-lookups`, params).pipe(
      timeout(90000),
      retry({ count: 2, delay: (_, retryCount) => timer(retryCount * 2000) })
    );
  }

  /** Get data for converting a Purchase Order to a Purchase Invoice — matches Blazor ConvertFromPurchaseOrder */
  getConvertFromOrder(orderId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/convert-from-order/${orderId}`).pipe(
      timeout(90000),
      retry({ count: 2, delay: (_, retryCount) => timer(retryCount * 2000) })
    );
  }

  /** Get products for a specific warehouse */
  getProductsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-warehouse/${warehouseId}`);
  }

  /** Get invoice setting for a date */
  getInvoiceSetting(date?: string): Observable<any> {
    const params: any = {};
    if (date) params.date = date;
    return this.api.get<any>(`${this.base}/invoice-setting`, params);
  }

  /** Get supplier multi-addresses */
  getSupplierAddresses(ledgerId: number): Observable<any> {
    return this.api.get<SupplierAddress[]>(`${this.base}/supplier-addresses/${ledgerId}`);
  }

  /** Save as draft */
  saveDraft(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/draft`, model);
  }

  /** Save and approve */
  saveAndApprove(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/approve`, model);
  }

  /** Get edit data — master + line items + all form lookups. Matches Blazor PurchaseInvoiceEdit.razor LoadData() */
  getEditData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/edit-data/${id}`).pipe(
      timeout(90000),
      retry({ count: 2, delay: (_, retryCount) => timer(retryCount * 2000) })
    );
  }

  /** Update draft — matches Blazor PurchaseInvoiceEdit.razor Save() */
  updateDraft(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update-draft`, model);
  }

  /** Update and approve — matches Blazor PurchaseInvoiceEdit.razor Approved() */
  updateApprove(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update-approve`, model);
  }

  /** Validate product quantities against PO/ASN/GRN limits — matches Blazor ValidateProductQuantitiesWithDetails */
  validateQty(payload: any): Observable<any> {
    return this.api.post<any>(`${this.base}/validate-qty`, payload);
  }

  /** Delete purchase invoice */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  /** Get product barcodes for a specific product in a warehouse — matches Blazor EditBatchDetails → GetAllProductBarcodesByWarehouse */
  getProductBarcodes(warehouseId: number, productId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/product-barcodes`, { warehouseId, productId });
  }

  /** Change purchase invoice return status — matches Blazor ChangeStatus("ShortClose") / ChangeStatus("Open") */
  changeStatus(id: number, status: string): Observable<any> {
    return this.api.post<any>(`${this.base}/${id}/status-change`, { status });
  }

  /** Get posting data — matches Blazor CommonPostingModal (StockPosting / LedgerPosting / WarehouseEntry / GSTLedger / TDSLedger) */
  getPostingData(params: {
    voucherNo: string;
    voucherTypeId: number;
    masterId: number;
    applicableFor: string;
    documentType?: string;
  }): Observable<any> {
    return this.api.post<any>(`${this.base}/posting-data`, {
      ...params,
      documentType: params.documentType || 'Purchase Invoice'
    });
  }

  /** Get ASN list for a supplier+warehouse — matches Blazor GetAllForPurchaseInvoice */
  getAsnList(warehouseId: number, ledgerId: number): Observable<any> {
    return this.api.get<PurchaseAsnLookup[]>(`${this.base}/asn-list`, { warehouseId, ledgerId }).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Get posted GRN list — matches Blazor GetAllPostedGRNbySourceType */
  getPostedGrnList(warehouseId: number, ledgerId: number): Observable<any> {
    return this.api.get<PostedGrnLookup[]>(`${this.base}/grn-list`, { warehouseId, ledgerId }).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Get dimension categories — matches Blazor _attributeDimensionService.GetAllCategoryData() */
  getDimensionCategories(): Observable<any> {
    return this.api.get<DimensionCategoryLookup[]>(`${this.base}/dimension-categories`).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Get attribute mappings — matches Blazor GetAllMappingForOrder (Add) / GetAllMappingForOrderOnEdit (Edit) */
  getAttributeMappingsForEdit(warehouseId: number, orderMasterId: number, type: string): Observable<any> {
    return this.api.get<AttributeMasterDetail[]>(`${this.base}/attribute-mappings`, { warehouseId, orderMasterId, type }).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Save attribute details — matches Blazor InsertOrderAttributeDetails */
  saveAttributeDetails(payload: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save-attribute-details`, payload);
  }

  /** Get dimension set data for edit — matches Blazor _attributeDimensionService.GetOrderDimensions() */
  getDimensionSetData(dimensionCategoryNameId: number, orderMasterId: number, applicableFor: string): Observable<any> {
    return this.api.get<any>(`${this.base}/dimension-set-data`, { dimensionCategoryNameId, orderMasterId, applicableFor }).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Get all dimension rows for a category — matches Blazor GetbyCategoryNameId + grouping into rows */
  getDimensionRows(dimensionCategoryNameId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/dimension-rows`, { dimensionCategoryNameId }).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Get PUOM mappings for a product — used by SetProductUnitConversion */
  getUnitConversionByProduct(productId: number): Observable<any> {
    return this.api.get<any>(`/Unit/puom/by-product/${productId}`);
  }

  // ═══════════════════════════════════════════════
  // VENDOR PORTAL — matches Blazor PurchaseInvoiceListASN + PurchaseInvoiceDetailsASNPage
  // ═══════════════════════════════════════════════

  /** Vendor search-lookups — suppliers, warehouses, defaults, isAdmin */
  vendorSearchLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/invoice-search-lookups`);
  }

  /** Vendor search — matches Blazor PurchaseInvoiceSearch */
  vendorSearch(params: {
    fromDate?: string;
    toDate?: string;
    warehouseId?: number;
    ledgerId?: number;
    voucherNo?: string;
  }): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/invoice-search`, params as any);
  }

  /** Vendor invoice view — matches Blazor PurchaseInvoiceDetailsASNPage LoadData */
  vendorGetViewData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/vendor/invoice-view/${id}`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }
}
