import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { environment } from '@environments/environment';

/**
 * Plan Assembled Item Service — matches Blazor IAssembledItem (Plan) for Angular.
 * All endpoints map to PlanAssembledItemController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class PlanAssembledItemService {
  private readonly base = '/PlanAssembledItem';

  constructor(private api: ApiService, private http: HttpClient) {}

  /** Get list lookups — warehouses, products, default warehouse, date range, isAdmin */
  getListLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/list-lookups`);
  }

  /** Search plan assembled items with filters */
  search(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/search`, params);
  }

  /** Delete plan assembled item by id */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  /** Get view data — master, details, company, available qty */
  getView(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/view/${id}`);
  }

  /** Get form lookups for add — warehouses, units, BOMs, company */
  getFormLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/form-lookups`);
  }

  /** Get products by warehouse (with stock) */
  getProductsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/products-by-warehouse/${warehouseId}`);
  }

  /** Get bins by warehouse */
  getBinsByWarehouse(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/bins-by-warehouse/${warehouseId}`);
  }

  /** Get BOM details when a BOM is selected */
  getBomDetails(bomMasterId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/bom-details/${bomMasterId}`);
  }

  /** Get product barcodes for header batch selection */
  getProductBarcodes(productId: number, warehouseId: number, binId: number = 0): Observable<any> {
    return this.api.get<any>(`${this.base}/product-barcodes`, { productId, warehouseId, binId });
  }

  /** Get batch by barcode no */
  getBatchByBarcode(barcodeNo: string): Observable<any> {
    return this.api.get<any>(`${this.base}/batch-by-barcode`, { barcodeNo });
  }

  /** Get line-item batch details (for batch modal) */
  getLineBatchDetails(productId: number, warehouseId: number, binId: number = 0): Observable<any> {
    return this.api.get<any>(`${this.base}/line-batch-details`, { productId, warehouseId, binId });
  }

  /** Get attributes for assembly process */
  getAttributes(warehouseId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/attributes/${warehouseId}`);
  }

  /** Get per-line-item attributes for a product (customer info enriched with type/values) */
  getProductLineAttributes(productId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/product-line-attributes/${productId}`);
  }

  /** Check bin exists and not blocked */
  checkBin(binId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/check-bin/${binId}`);
  }

  /** Save new plan assembled item */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Get edit data — master, details with batch details */
  getEditData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/edit-data/${id}`);
  }

  /** Update plan assembled item */
  update(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/update`, model);
  }

  /**
   * Get unit conversion for product + baseUnit + unit.
   * Mirrors Blazor _unit.GetProductUnitOfMeasureMappingByProductId() which returns null silently.
   * Uses HttpClient directly to bypass ApiService global error toast — no error should ever show.
   */
  getUnitConversion(productId: number, baseUnitId: number, unitId: number): Observable<any> {
    const params = new HttpParams()
      .set('productId', productId)
      .set('baseUnitId', baseUnitId)
      .set('unitId', unitId);
    return this.http.get<any>(
      `${environment.apiUrl}/${environment.apiVersion}/Unit/puom/conversion`,
      { params }
    ).pipe(
      catchError(() => of({ success: true, data: null }))
    );
  }
}
