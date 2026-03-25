import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Material Requisition Service — matches Blazor IMaterialIssue for Angular.
 * All endpoints map to MaterialRequisitionController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class MaterialRequisitionService {
  private readonly base = '/MaterialRequisition';

  constructor(private api: ApiService) {}

  /** Get list lookups — warehouses, default warehouse, date range, isAdmin */
  getListLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/list-lookups`);
  }

  /** Search material requisitions with filters */
  search(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/search`, params);
  }

  /** Get form lookups for add/edit — warehouses, voucher number, units */
  getFormLookups(date?: string): Observable<any> {
    const params = date ? { date } : {};
    return this.api.get<any>(`${this.base}/form-lookups`, params);
  }

  /** Get source data for pre-populating from assembled item (Release/Plan) */
  getSourceData(sourceType: string, sourceId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/source-data`, { sourceType, sourceId });
  }

  /** Regenerate voucher number on date change */
  getVoucherNumber(date: string): Observable<any> {
    return this.api.get<any>(`${this.base}/voucher-number`, { date });
  }

  /** Get bins by warehouse (returns separate fromBins/toBins) */
  getBinsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/bins-by-warehouse/${warehouseId}`);
  }

  /** Get products by warehouse */
  getProductsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-warehouse/${warehouseId}`);
  }

  /** Get products from warehouse entry by bin */
  getProductsByBin(binId: number, warehouseId: number, productId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-bin`, { binId, warehouseId, productId });
  }

  /** Check user zone mapping for bin pair validation */
  checkZoneMapping(fromBinId: number, toBinId: number, warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/check-zone-mapping`, { fromBinId, toBinId, warehouseId });
  }

  /** Get unit options for a product (UOM mappings) */
  getProductUnits(productId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/product-units/${productId}`);
  }

  /** Get material requisition by ID (for edit) */
  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  /** Get material requisition view data */
  getView(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/view/${id}`);
  }

  /** Save material requisition */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Approve or reject material requisition (Complete/Reject workflow) */
  approveOrReject(request: { materialIssueMasterId: number; type: string; remarks?: string }): Observable<any> {
    return this.api.post<any>(`${this.base}/approve-or-reject`, request);
  }

  /** Delete material requisition */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
