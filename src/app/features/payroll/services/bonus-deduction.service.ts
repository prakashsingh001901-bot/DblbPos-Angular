import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

export interface BonusDeductionListItem {
  bonusDeductionId: number;
  employeeCode: string;
  employeeName: string;
  date: string;
  yearMonth: string;
  bonusAmount: number;
  deductionAmount: number;
  narration: string;
}

export interface EmployeeLookup {
  employeeId: number;
  employeeName: string;
  employeeCode: string;
}

export interface FormLookups {
  employees: EmployeeLookup[];
}

export interface BonusDeductionDetail {
  bonusDeductionId: number;
  employeeId: number;
  date: string;
  month: string;
  yearMonth: string;
  bonusAmount: number;
  deductionAmount: number;
  narration: string;
}

export interface BonusDeductionSaveModel {
  bonusDeductionId: number;
  employeeId: number;
  date: string;
  month: string;
  yearMonth: string;
  bonusAmount: number;
  deductionAmount: number;
  narration: string;
}

@Injectable({ providedIn: 'root' })
export class BonusDeductionService {
  private base = '/BonusDeduction';

  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<BonusDeductionListItem[]>(`${this.base}/list`);
  }

  getById(id: number): Observable<any> {
    return this.api.get<BonusDeductionDetail>(`${this.base}/${id}`);
  }

  getFormLookups(): Observable<any> {
    return this.api.get<FormLookups>(`${this.base}/form-lookups`);
  }

  save(model: BonusDeductionSaveModel): Observable<any> {
    return this.api.post<any>(this.base, model);
  }

  update(model: BonusDeductionSaveModel): Observable<any> {
    return this.api.put<any>(this.base, model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
