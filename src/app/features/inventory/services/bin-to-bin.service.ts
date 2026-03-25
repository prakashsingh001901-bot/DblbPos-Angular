import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/**
 * Bin To Bin Service — matches Blazor IBinToBin for Angular.
 * All endpoints map to BinToBinController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class BinToBinService {
  private readonly base = '/BinToBin';

  constructor(private api: ApiService) {}

  /** Get list lookups — warehouses, default warehouse, date range, bins */
  getListLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/list-lookups`);
  }

  /** Search bin-to-bin transfers with filters */
  search(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/search`, params);
  }

  /** Get form lookups for add — warehouses, voucher number, units */
  getFormLookups(date?: string): Observable<any> {
    const params = date ? { date } : {};
    return this.api.get<any>(`${this.base}/form-lookups`, params);
  }

  /** Regenerate voucher number on date change */
  getVoucherNumber(date: string): Observable<any> {
    return this.api.get<any>(`${this.base}/voucher-number`, { date });
  }

  /** Get bins from warehouse entry (bins with stock) — for From Bin dropdown */
  getBinsFromWarehouseEntry(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/bins-from-warehouse-entry/${warehouseId}`);
  }

  /** Get all bins by warehouse — for To Bin dropdown */
  getBinsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/bins-by-warehouse/${warehouseId}`);
  }

  /** Get products with qty by bin — for product dropdown */
  getProductsByBin(binId: number, warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-bin`, { binId, warehouseId });
  }

  /** Check user zone mapping for bin-to-bin */
  checkZoneMapping(fromBinId: number, toBinId: number, warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/check-zone-mapping`, { fromBinId, toBinId, warehouseId });
  }

  /** Get product unit conversion */
  getProductUnitConversion(productId: number, unitId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/product-unit-conversion`, { productId, unitId });
  }

  /** Save bin-to-bin transfer */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Get bin-to-bin view data */
  getView(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/view/${id}`);
  }

  /** Delete bin-to-bin transfer */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
