import { Injectable } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { Observable } from 'rxjs';

export interface AttributeCategoryItem {
  attributeCategoryID: number;
  attributeCategoryNameID: number;
  attributeCategoryName: string;
  attributeID: number;
  attributeName: string;
  isActive: boolean;
  isDimension: boolean;
  sequenceNo: number;
  inUse: boolean;
}

export interface AttributeMasterOption {
  attributeID: number;
  attributeName: string;
  attributeCode: string;
  attributeType: string;
  isActive: boolean;
  sequenceNo?: number;
}

export interface CategoryEditData {
  attributeCategoryNameID: number;
  attributeCategoryName: string;
  isActive: boolean;
  isDimension: boolean;
  selectedAttributes: AttributeMasterOption[];
}

export interface CategorySavePayload {
  attributeCategoryNameID: number;
  attributeCategoryName: string;
  isActive: boolean;
  isDimension: boolean;
  selectedAttributeIds: { attributeID: number; attributeName: string }[];
}

@Injectable({ providedIn: 'root' })
export class AttributeCategoryService {
  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get('/AttributeCategory/list');
  }

  getAllMasters(): Observable<any> {
    return this.api.get('/AttributeCategory/all-masters');
  }

  getByNameId(nameId: number): Observable<any> {
    return this.api.get(`/AttributeCategory/${nameId}`);
  }

  save(payload: CategorySavePayload): Observable<any> {
    return this.api.post('/AttributeCategory', payload);
  }

  update(payload: CategorySavePayload): Observable<any> {
    return this.api.put('/AttributeCategory', payload);
  }

  delete(nameId: number): Observable<any> {
    return this.api.delete(`/AttributeCategory/${nameId}`);
  }
}
