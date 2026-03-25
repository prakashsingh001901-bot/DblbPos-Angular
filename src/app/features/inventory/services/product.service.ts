import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { ApiResponse, PaginatedResponse } from '@core/models/auth.models';
import { Product, Category, Unit, Brand, Batch, ProductStock, ProductView } from '@core/models/product.models';

@Injectable({
  providedIn: 'root'
})
export class ProductService {
  private readonly endpoint = '/product';

  constructor(private apiService: ApiService) {}

  /**
   * Get all products with pagination
   */
  getAll(pageNumber: number = 1, pageSize: number = 10, searchTerm?: string): Observable<PaginatedResponse<ProductView>> {
    const params = searchTerm ? { searchTerm } : undefined;
    return this.apiService.getPaginated<ProductView>(
      `${this.endpoint}/list`,
      pageNumber,
      pageSize,
      params
    );
  }

  /**
   * Get product by ID
   */
  getById(id: number): Observable<ApiResponse<Product>> {
    return this.apiService.get<Product>(`${this.endpoint}/${id}`);
  }

  /**
   * Get product by code
   */
  getByCode(code: string): Observable<ApiResponse<Product>> {
    return this.apiService.get<Product>(`${this.endpoint}/code/${code}`);
  }

  /**
   * Create product
   */
  create(data: Product): Observable<ApiResponse<number>> {
    return this.apiService.post<number>(`${this.endpoint}`, data);
  }

  /**
   * Update product
   */
  update(id: number, data: Product): Observable<ApiResponse<any>> {
    return this.apiService.put<any>(`${this.endpoint}/${id}`, data);
  }

  /**
   * Delete product
   */
  delete(id: number): Observable<ApiResponse<any>> {
    return this.apiService.delete<any>(`${this.endpoint}/${id}`);
  }

  /**
   * Get all categories
   */
  getCategories(): Observable<ApiResponse<Category[]>> {
    return this.apiService.get<Category[]>(`${this.endpoint}/categories/list`);
  }

  /**
   * Get all units
   */
  getUnits(): Observable<ApiResponse<Unit[]>> {
    return this.apiService.get<Unit[]>(`${this.endpoint}/units/list`);
  }

  /**
   * Get all brands
   */
  getBrands(): Observable<ApiResponse<Brand[]>> {
    return this.apiService.get<Brand[]>(`${this.endpoint}/brands/list`);
  }

  /**
   * Get batches by product
   */
  getBatches(productId: number): Observable<ApiResponse<Batch[]>> {
    return this.apiService.get<Batch[]>(`${this.endpoint}/${productId}/batches`);
  }

  /**
   * Get product stock
   */
  getStock(productId: number, warehouseId: number): Observable<ApiResponse<ProductStock>> {
    return this.apiService.get<ProductStock>(`${this.endpoint}/${productId}/stock`, { warehouseId });
  }

  /**
   * Search products
   */
  search(searchTerm: string): Observable<ApiResponse<ProductView[]>> {
    return this.apiService.get<ProductView[]>(`${this.endpoint}/search`, { searchTerm });
  }

  /**
   * Get barcode lookups — warehouses, default warehouse, products with barcodes
   */
  getBarcodeLookups(): Observable<ApiResponse<any>> {
    return this.apiService.get<any>(`${this.endpoint}/barcode-lookups`);
  }

  /**
   * Get products with barcodes for a specific warehouse
   */
  getBarcodeProducts(warehouseId: number): Observable<ApiResponse<any>> {
    return this.apiService.get<any>(`${this.endpoint}/barcode-products`, { warehouseId });
  }
}
