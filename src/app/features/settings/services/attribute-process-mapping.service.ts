import { Injectable } from '@angular/core';
import { ApiService } from '@core/services/api.service';
import { Observable } from 'rxjs';

export interface ProcessMaster {
  id: number;
  processName: string;
  isActive: boolean;
}

export interface ProcessAttribute {
  attributeID: number;
  attributeName: string;
  printArea: string;
  sequenceNo: number;
  isPrintable: boolean;
}

export interface AddMappingRequest {
  processName: string;
  attributeId: number;
  warehouseId: number;
  seqNo: number;
  printArea: string;
}

export interface RemoveMappingRequest {
  processName: string;
  attributeId: number;
  warehouseId: number;
  printArea: string;
}

export interface TogglePrintableRequest {
  attributeId: number;
  isPrintable: boolean;
  processName: string;
  warehouseId: number;
  printArea: string;
}

@Injectable({ providedIn: 'root' })
export class AttributeProcessMappingService {
  private readonly base = '/AttributeProcessMapping';

  constructor(private api: ApiService) {}

  getProcesses(): Observable<any> {
    return this.api.get(`${this.base}/processes`);
  }

  getAllAttributes(): Observable<any> {
    return this.api.get(`${this.base}/all-attributes`);
  }

  getSelectedAttributes(processName: string, warehouseId: number): Observable<any> {
    return this.api.get(`${this.base}/selected?processName=${encodeURIComponent(processName)}&warehouseId=${warehouseId}`);
  }

  checkExists(processName: string, attributeId: number, warehouseId: number): Observable<any> {
    return this.api.get(`${this.base}/check-exists?processName=${encodeURIComponent(processName)}&attributeId=${attributeId}&warehouseId=${warehouseId}`);
  }

  addMapping(request: AddMappingRequest): Observable<any> {
    return this.api.post(`${this.base}/add`, request);
  }

  removeMapping(request: RemoveMappingRequest): Observable<any> {
    return this.api.post(`${this.base}/remove`, request);
  }

  updateSequences(attributes: any[], warehouseId: number, processName: string): Observable<any> {
    return this.api.post(`${this.base}/update-sequences`, { attributes, warehouseId, processName });
  }

  togglePrintable(request: TogglePrintableRequest): Observable<any> {
    return this.api.post(`${this.base}/toggle-printable`, request);
  }
}
