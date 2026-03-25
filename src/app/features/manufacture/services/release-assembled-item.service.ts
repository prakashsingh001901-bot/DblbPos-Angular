import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { environment } from '@environments/environment';

/**
 * Release Assembled Item Service — matches Blazor IAssembledItem (Release) for Angular.
 * All endpoints map to ReleaseAssembledItemController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class ReleaseAssembledItemService {
  private readonly base = '/ReleaseAssembledItem';

  constructor(private api: ApiService, private http: HttpClient) {}

  /** Get list lookups — warehouses, products, default warehouse, date range, isAdmin */
  getListLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/list-lookups`);
  }

  /** Search release assembled items with filters */
  search(params: any): Observable<any> {
    return this.api.get<any>(`${this.base}/search`, params);
  }

  /** Delete release assembled item by id */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  /** Get view data — master, details, company */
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

  /** Get attributes when BOM is selected (type=Bill Of Material) */
  getAttributesByBom(warehouseId: number, bomMasterId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/attributes-by-bom`, { warehouseId, bomMasterId });
  }

  /** Get per-line-item attributes for a product */
  getProductLineAttributes(productId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/product-line-attributes/${productId}`);
  }

  /** Get available stock for a product — bin-aware for advanced warehouses */
  getViewStock(productId: number, warehouseId: number, binId: number = 0, isAdvancedWarehouse: boolean = false): Observable<any> {
    return this.api.get<any>(`${this.base}/view-stock`, { productId, warehouseId, binId, isAdvancedWarehouse });
  }

  /** Check bin exists and not blocked */
  checkBin(binId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/check-bin/${binId}`);
  }

  /** Check if barcode already exists */
  checkBarcode(barcodeNo: string): Observable<any> {
    return this.api.get<any>(`${this.base}/check-barcode`, { barcodeNo });
  }

  /** Generate a unique barcode number */
  generateBarcodeNumber(): Observable<any> {
    return this.api.get<any>(`${this.base}/generate-barcode-number`);
  }

  /** Save barcode for a product */
  saveBarcode(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save-barcode`, model);
  }

  /** Get plan data for release-from-plan mode */
  getPlanData(planId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/plan-data/${planId}`);
  }

  /** Save new assembled item (release) */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Complete (close) assembled item — sets status to Closed */
  complete(id: number): Observable<any> {
    return this.api.post<any>(`${this.base}/complete/${id}`, {});
  }

  /** Get edit data — master, details with batches, lookups, attributes */
  getEditData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/edit-data/${id}`);
  }

  /** Update assembled item (edit) */
  update(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/update`, model);
  }

  /**
   * Get unit conversion for product + baseUnit + unit.
   * Uses HttpClient directly to bypass ApiService global error toast.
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
