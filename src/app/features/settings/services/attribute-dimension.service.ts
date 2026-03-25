import { Injectable } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { Observable } from 'rxjs';

export interface DimensionDetail {
  id: number;
  dimensionId: number;
  attributeCategoryNameId: number;
  attributeMasterId: number;
  attributeName: string;
  attributeType: string;
  defaultValue: string;
  dimensionName: string;
  dateValue: string | null;
  attributeValuesList: { attributeValueID: number; attributeID: number; value: string; isDefault: boolean }[];
}

export interface DimensionRow {
  rowNo: number;
  dimensionId: number;
  dimensionDetails: DimensionDetail[];
}

@Injectable({ providedIn: 'root' })
export class AttributeDimensionService {
  constructor(private api: ApiService) {}

  getCategories(): Observable<any> {
    return this.api.get('/AttributeDimension/categories');
  }

  getByCategoryNameId(categoryNameId: number): Observable<any> {
    return this.api.get(`/AttributeDimension/by-category/${categoryNameId}`);
  }

  getCategoryDetailsByName(categoryName: string): Observable<any> {
    return this.api.get(`/AttributeDimension/category-details/${encodeURIComponent(categoryName)}`);
  }

  save(rows: DimensionRow[]): Observable<any> {
    return this.api.post('/AttributeDimension/save', rows);
  }
}
