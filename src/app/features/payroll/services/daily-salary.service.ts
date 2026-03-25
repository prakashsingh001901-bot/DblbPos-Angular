import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

export interface DailySalaryVoucherListItem {
  dailySalaryVoucherMasterId: number;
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

export interface FormLookups {
  cashOrBank: CashBankLookup[];
  voucherNo: string;
  serialNo: string;
  voucherTypeId: number;
  financialYearId: number;
}

export interface EmployeeAttendanceRow {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  attendanceStatus: string;
  wage: number;
  status: string;
}

export interface DailySalarySaveModel {
  date: string;
  salaryDate: string;
  yearMonthDay: string;
  ledgerId: number;
  details: { employeeId: number; wage: number; status: string }[];
}

@Injectable({ providedIn: 'root' })
export class DailySalaryService {
  private base = '/DailySalaryVoucher';

  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<DailySalaryVoucherListItem[]>(`${this.base}/list`);
  }

  getFormLookups(): Observable<any> {
    return this.api.get<FormLookups>(`${this.base}/form-lookups`);
  }

  getEmployees(yearMonthDay: string): Observable<any> {
    return this.api.get<EmployeeAttendanceRow[]>(`${this.base}/employees?yearMonthDay=${yearMonthDay}`);
  }

  getVoucherNumber(date: string): Observable<any> {
    return this.api.get<any>(`${this.base}/voucher-number?date=${date}`);
  }

  save(model: DailySalarySaveModel): Observable<any> {
    return this.api.post<any>(this.base, model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
