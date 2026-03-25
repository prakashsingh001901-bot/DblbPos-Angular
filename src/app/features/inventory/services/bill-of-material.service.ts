import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Bill Of Material Service — matches Blazor IBomMaster for Angular.
 * All endpoints map to BillOfMaterialController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class BillOfMaterialService {
  private readonly base = '/BillOfMaterial';

  constructor(private api: ApiService) {}

  /** Get list lookups — warehouses, default warehouse, date range, isAdmin, products */
  getListLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/list-lookups`);
  }

  /** Search bill of materials with filters */
  search(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/search`, params);
  }

  /** Get form lookups for add/edit — warehouses, voucher, units */
  getFormLookups(date?: string): Observable<any> {
    const params = date ? { date } : {};
    return this.api.get<any>(`${this.base}/form-lookups`, params);
  }

  /** Get products by warehouse (with stock) */
  getProductsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-warehouse/${warehouseId}`);
  }

  /** Get bins by warehouse */
  getBinsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/bins-by-warehouse/${warehouseId}`);
  }

  /** Get attributes for assembly process */
  getAttributes(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/attributes/${warehouseId}`);
  }

  /** Get attributes for edit */
  getAttributesForEdit(warehouseId: number, bomMasterId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/attributes-edit`, { warehouseId, bomMasterId });
  }

  /** Get BOM by ID (for edit) */
  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  /** Check bin exists and not blocked */
  checkBin(binId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/check-bin/${binId}`);
  }

  /** Check if active BOM exists for product */
  checkActiveExists(request: any): Observable<any> {
    return this.api.post<any>(`${this.base}/check-active-exists`, request);
  }

  /** Save new BOM */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Update BOM */
  update(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update`, model);
  }

  /** Delete BOM */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
