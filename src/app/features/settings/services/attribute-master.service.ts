import { Injectable } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { Observable } from 'rxjs';

export interface AttributeValueItem {
  attributeValueID: number;
  attributeID: number;
  attributeName: string;
  value: string;
  isDefault: boolean;
  inUse: boolean;
}

export interface AttributeMasterItem {
  attributeID: number;
  attributeName: string;
  attributeCode: string;
  attributeType: string;
  defaultValue: string;
  isMandatory: boolean;
  isFixedValue: boolean;
  printArea: string;
  isActive: boolean;
  enableForAPI: boolean;
  isDocumentUpload: boolean;
  defaultBoolValue: boolean;
  inUse: boolean;
  attributeValuesList: AttributeValueItem[];
}

@Injectable({ providedIn: 'root' })
export class AttributeMasterService {
  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<AttributeMasterItem[]>('/AttributeMaster/list');
  }

  getById(id: number): Observable<any> {
    return this.api.get<AttributeMasterItem>(`/AttributeMaster/${id}`);
  }

  save(model: AttributeMasterItem): Observable<any> {
    return this.api.post<any>('/AttributeMaster', model);
  }

  update(model: AttributeMasterItem): Observable<any> {
    return this.api.put<any>('/AttributeMaster', model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`/AttributeMaster/${id}`);
  }
}
