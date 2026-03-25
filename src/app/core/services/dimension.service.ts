import { Injectable } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService } from './api.service';
import { DimensionCategoryLookup, DimensionRowView } from '@core/models/purchase.models';

/**
 * Centralized Dimension Service — replaces duplicated dimension API calls
 * across PurchaseQuotationService, PurchaseOrderService, PurchaseInvoiceService.
 *
 * All endpoints currently point to `/PurchaseInvoice/dimension-*` (shared on backend).
 * Works for both Purchase and Sales Add/Edit flows.
 *
 * Matches Blazor DimensionSetSelectorComponent backend calls:
 *   - GetAllCategory / GetAllCategoryData
 *   - GetbyCategoryNameId (grouped into rows)
 *   - GetOrderDimensions (saved set data for Edit)
 */
@Injectable({ providedIn: 'root' })
export class DimensionService {
  private readonly base = '/PurchaseInvoice';

  constructor(private api: ApiService) {}

  /** Get all dimension categories — matches Blazor _attributeDimensionService.GetAllCategory() */
  getCategories(): Observable<any> {
    return this.api.get<DimensionCategoryLookup[]>(`${this.base}/dimension-categories`).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Get dimension rows for a category — matches Blazor GetbyCategoryNameId + grouping into rows */
  getRows(dimensionCategoryNameId: number): Observable<any> {
    return this.api.get<DimensionRowView[]>(`${this.base}/dimension-rows`, { dimensionCategoryNameId }).pipe(
      catchError(() => of({ success: false, data: [] }))
    );
  }

  /** Get saved dimension set for an order — matches Blazor GetOrderDimensions() */
  getDimensionSetData(dimensionCategoryNameId: number, orderMasterId: number, applicableFor: string): Observable<any> {
    return this.api.get<any>(`${this.base}/dimension-set-data`, {
      dimensionCategoryNameId, orderMasterId, applicableFor
    }).pipe(
      catchError(() => of({ success: false, data: null }))
    );
  }
}
