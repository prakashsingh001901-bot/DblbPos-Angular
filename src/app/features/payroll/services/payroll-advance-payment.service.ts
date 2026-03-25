import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

export interface AdvancePaymentListItem {
  advancePaymentId: number;
  employmeeCode: string;
  employmeeName: string;
  amount: number;
  salaryMonth: string;
  yearMonth: string;
  narration: string;
  voucherNo: string;
}

export interface CashBankLookup {
  ledgerId: number;
  ledgerName: string;
}

export interface EmployeeLookup {
  employeeId: number;
  employeeName: string;
  employeeCode: string;
}

export interface FormLookups {
  cashOrBank: CashBankLookup[];
  employees: EmployeeLookup[];
  voucherNo: string;
  serialNo: string;
  voucherTypeId: number;
  financialYearId: number;
}

export interface AdvancePaymentDetail {
  advancePaymentId: number;
  employeeId: number;
  ledgerId: number;
  serialNo: string;
  yearMonth: string;
  voucherNo: string;
  invoiceNo: string;
  date: string;
  amount: number;
  salaryMonth: string;
  narration: string;
  voucherTypeId: number;
  financialYearId: number;
}

export interface AdvancePaymentSaveModel {
  advancePaymentId: number;
  employeeId: number;
  ledgerId: number;
  serialNo: string;
  yearMonth: string;
  voucherNo: string;
  date: string;
  amount: number;
  salaryMonth: string;
  narration: string;
  voucherTypeId: number;
  financialYearId: number;
}

@Injectable({ providedIn: 'root' })
export class PayrollAdvancePaymentService {
  private base = '/PayrollAdvancePayment';

  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<AdvancePaymentListItem[]>(`${this.base}/list`);
  }

  getById(id: number): Observable<any> {
    return this.api.get<AdvancePaymentDetail>(`${this.base}/${id}`);
  }

  getFormLookups(): Observable<any> {
    return this.api.get<FormLookups>(`${this.base}/form-lookups`);
  }

  getVoucherNumber(date: string): Observable<any> {
    return this.api.get<any>(`${this.base}/voucher-number?date=${date}`);
  }

  save(model: AdvancePaymentSaveModel): Observable<any> {
    return this.api.post<any>(this.base, model);
  }

  update(model: AdvancePaymentSaveModel): Observable<any> {
    return this.api.put<any>(this.base, model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
