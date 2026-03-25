import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

export interface SalaryVoucherListItem {
  salaryVoucherMasterId: number;
  voucherNo: string;
  date: string;
  voucherTypeName: string;
  ledgerName: string;
  totalAmount: number;
}

export interface CashBankLookup {
  ledgerId: number;
  ledgerName: string;
}

export interface SalaryVoucherFormLookups {
  cashOrBank: CashBankLookup[];
  voucherNo: string;
  serialNo: string;
  voucherTypeId: number;
  financialYearId: number;
}

export interface SalaryEmployeeRow {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  bonus: number;
  deduction: number;
  advance: number;
  lop: number;
  salary: number;
  status: string;
}

export interface SalaryVoucherSaveModel {
  date: string;
  month: string;
  yearMonth: string;
  ledgerId: number;
  details: {
    employeeId: number;
    bonus: number;
    deduction: number;
    advance: number;
    lop: number;
    salary: number;
  }[];
}

@Injectable({ providedIn: 'root' })
export class SalaryVoucherService {
  private base = '/SalaryVoucher';

  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<SalaryVoucherListItem[]>(`${this.base}/list`);
  }

  getFormLookups(): Observable<any> {
    return this.api.get<SalaryVoucherFormLookups>(`${this.base}/form-lookups`);
  }

  getEmployees(monthYear: string): Observable<any> {
    return this.api.get<SalaryEmployeeRow[]>(`${this.base}/employees?monthYear=${encodeURIComponent(monthYear)}`);
  }

  getVoucherNumber(date: string): Observable<any> {
    return this.api.get<any>(`${this.base}/voucher-number?date=${date}`);
  }

  save(model: SalaryVoucherSaveModel): Observable<any> {
    return this.api.post<any>(this.base, model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
