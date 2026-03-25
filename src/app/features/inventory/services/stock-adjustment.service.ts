import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Stock Adjustment Service — matches Blazor IStockAdjustment for Angular.
 * All endpoints map to StockAdjustmentController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class StockAdjustmentService {
  private readonly base = '/StockAdjustment';

  constructor(private api: ApiService) {}

  /** Get list lookups — warehouses, default warehouse, date range, isAdmin */
  getListLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/list-lookups`);
  }

  /** Search stock adjustments with filters */
  search(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/search`, params);
  }

  /** Get form lookups for add/edit — warehouses, voucher number, company info */
  getFormLookups(date?: string): Observable<any> {
    const params = date ? { date } : {};
    return this.api.get<any>(`${this.base}/form-lookups`, params);
  }

  /** Regenerate voucher number on date change */
  getVoucherNumber(date: string): Observable<any> {
    return this.api.get<any>(`${this.base}/voucher-number`, { date });
  }

  /** Get products by warehouse (for product search dropdown) */
  getProductsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-warehouse/${warehouseId}`);
  }

  /** Get bins by warehouse */
  getBinsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/bins-by-warehouse/${warehouseId}`);
  }

  /** Get product barcodes for a product in a warehouse */
  getProductBarcodes(productId: number, warehouseId: number, binId: number = 0): Observable<any> {
    return this.api.get<any>(`${this.base}/product-barcodes`, { productId, warehouseId, binId });
  }

  /** Get unit options for a product (UOM mappings) */
  getProductUnits(productId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/product-units/${productId}`);
  }

  /** Get stock adjustment by ID (for edit) */
  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  /** Get stock adjustment view data */
  getView(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/view/${id}`);
  }

  /** Save stock adjustment */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Update stock adjustment */
  update(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update`, model);
  }

  /** Delete stock adjustment */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
