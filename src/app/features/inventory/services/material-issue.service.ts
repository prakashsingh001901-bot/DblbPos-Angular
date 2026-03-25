import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Material Issue Service — matches Blazor IMaterialIssue for Angular.
 * All endpoints map to MaterialIssueController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class MaterialIssueService {
  private readonly base = '/MaterialIssue';

  constructor(private api: ApiService) {}

  /** Get list lookups — warehouses, default warehouse, date range, isAdmin */
  getListLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/list-lookups`);
  }

  /** Search material issues with filters */
  search(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/search`, params);
  }

  /** Get material issue by ID (master + details for action page) */
  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  /** Get bins by warehouse (From bins for material issue) */
  getBinsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/bins-by-warehouse/${warehouseId}`);
  }

  /** Get products from warehouse entry by bin */
  getProductsByBin(binId: number, warehouseId: number, productId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-bin`, { binId, warehouseId, productId });
  }

  /** Get product qty from warehouse entry by bin and batch */
  getProductQty(binId: number, warehouseId: number, productId: number, batchId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/product-qty`, { binId, warehouseId, productId, batchId });
  }

  /** Check user zone mapping for bin pair validation */
  checkZoneMapping(fromBinId: number, toBinId: number, warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/check-zone-mapping`, { fromBinId, toBinId, warehouseId });
  }

  /** Check bin exists and is not blocked */
  checkBin(binId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/check-bin/${binId}`);
  }

  /** Get warehouse by ID (to check transit bin) */
  getWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/warehouse/${warehouseId}`);
  }

  /** Get unit conversion for product */
  getUnitConversion(productId: number, baseUnitId: number, unitId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/unit-conversion`, { productId, baseUnitId, unitId });
  }

  /** Issue or Cancel material issue */
  approveOrReject(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/approve-or-reject`, request);
  }

  /** Search material history with filters */
  historySearch(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/history/search`, params);
  }
}
