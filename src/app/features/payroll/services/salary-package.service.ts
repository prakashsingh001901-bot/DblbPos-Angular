import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

export interface SalaryPackageListItem {
  salaryPackageId: number;
  salaryPackageName: string;
  isActive: boolean;
  narration: string;
}

export interface SalaryPackageModel {
  salaryPackageId: number;
  salaryPackageName: string;
  isActive: boolean;
  narration: string;
  totalAmount: number;
  listPackage: SalaryPackageDetailItem[];
  listDelete: DeleteItem[];
}

export interface SalaryPackageDetailItem {
  salaryPackageDetailsId: number;
  salaryPackageId: number;
  payHeadId: number;
  amount: number;
  narration: string;
}

export interface SalaryPackageDetailView {
  id: number;
  salaryPackageDetailsId: number;
  salaryPackageId: number;
  payHeadId: number;
  amount: number;
  payHeadName: string;
  type: string;
  narration: string;
}

export interface PayHeadLookup {
  payHeadId: number;
  payHeadName: string;
  type: string;
  narration: string;
}

export interface DeleteItem {
  salaryPackageDetailsId: number;
}

@Injectable({ providedIn: 'root' })
export class SalaryPackageService {
  private base = '/SalaryPackage';

  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<SalaryPackageListItem[]>(`${this.base}/list`);
  }

  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  getDetails(id: number): Observable<any> {
    return this.api.get<SalaryPackageDetailView[]>(`${this.base}/details/${id}`);
  }

  getPayHeadLookups(): Observable<any> {
    return this.api.get<PayHeadLookup[]>(`${this.base}/payhead-lookups`);
  }

  checkDuplicate(name: string, id: number = 0): Observable<any> {
    return this.api.post<any>(`${this.base}/check-duplicate`, { name, id });
  }

  save(model: any): Observable<any> {
    return this.api.post<any>(this.base, model);
  }

  update(id: number, model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/${id}`, model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
