import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ApiService } from '@core/services/api.service';
import { Observable } from 'rxjs';
import { environment } from '@environments/environment';

export interface AttributeValueItem {
  attributeValueID: number;
  attributeID: number;
  attributeName: string;
  value: string;
  isDefault: boolean;
  inUse: boolean;
}

export interface ActiveMasterItem {
  attributeID: number;
  attributeName: string;
  attributeCode: string;
  attributeType: string;
}

@Injectable({ providedIn: 'root' })
export class AttributeValuesService {
  private readonly baseUrl = `${environment.apiUrl}/${environment.apiVersion}/AttributeValues`;

  constructor(private api: ApiService, private http: HttpClient) {}

  getAll(): Observable<any> {
    return this.api.get<AttributeValueItem[]>('/AttributeValues/list');
  }

  getById(id: number): Observable<any> {
    return this.api.get<AttributeValueItem>(`/AttributeValues/${id}`);
  }

  getActiveMasters(): Observable<any> {
    return this.api.get<ActiveMasterItem[]>('/AttributeValues/active-masters');
  }

  save(model: AttributeValueItem): Observable<any> {
    return this.api.post<any>('/AttributeValues', model);
  }

  update(model: AttributeValueItem): Observable<any> {
    return this.api.put<any>('/AttributeValues', model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`/AttributeValues/${id}`);
  }

  exportMasterList(): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/export-master-list`, { responseType: 'blob' });
  }

  exportFormat(): Observable<Blob> {
    return this.http.get(`${this.baseUrl}/export-format`, { responseType: 'blob' });
  }

  upload(file: File): Observable<any> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<any>(`${this.baseUrl}/upload`, formData);
  }
}
