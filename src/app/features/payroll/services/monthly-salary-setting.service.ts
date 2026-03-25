import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

export interface MonthlySalaryListItem {
  monthlySalaryId: number;
  yearMonth: string;
  narration: string;
}

export interface PackageLookup {
  salaryPackageId: number;
  salaryPackageName: string;
}

export interface EmployeeSettingRow {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  defaultPackageId: number;
  salaryPackageId: number;
  monthlySalaryId: number;
  monthlySalaryDetailsId: number;
}

export interface MonthlySalarySaveModel {
  salaryMonth: string;
  yearMonth: string;
  details: {
    employeeId: number;
    salaryPackageId: number;
    monthlySalaryId: number;
    monthlySalaryDetailsId: number;
  }[];
}

@Injectable({ providedIn: 'root' })
export class MonthlySalarySettingService {
  private base = '/MonthlySalarySetting';

  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<MonthlySalaryListItem[]>(`${this.base}/list`);
  }

  getEmployees(yearMonth: string): Observable<any> {
    return this.api.get<EmployeeSettingRow[]>(`${this.base}/employees?yearMonth=${encodeURIComponent(yearMonth)}`);
  }

  getPackages(): Observable<any> {
    return this.api.get<PackageLookup[]>(`${this.base}/packages`);
  }

  save(model: MonthlySalarySaveModel): Observable<any> {
    return this.api.post<any>(this.base, model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
