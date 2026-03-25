import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

export interface LeaveApplicationItem {
  leaveApplicationMasterId: number;
  employeeId: number;
  leaveTypeId: number;
  startDate: string;
  endDate: string;
  totalDays: number;
  reason: string;
  status: string;
  approvedBy: string;
  approvedDate: string | null;
  isHalfDay: boolean;
  managerId: number;
  managerReason: string;
  applicationNo: string;
  isUnpaidLeave: boolean;
  employeeName: string;
  leaveTypeName: string;
  managerName: string;
}

export interface CurrentEmployee {
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  managerId: number;
  managerWithEmpId: string;
  employeeWithEmpId: string;
  employeeCategoryId: number;
  employeeWorkWeekPatternId: number;
}

export interface LeaveTypeOption {
  id: number;
  name: string;
  isUnpaid: boolean;
}

export interface LeaveRule {
  sandwichCappingDays: number;
  monthlyCappingDays: number;
}

export interface LeaveBalance {
  leaveBalanceMasterId: number;
  currentBalance: number;
  inProgressLeaveBalance: number;
  usedDays: number;
}

@Injectable({ providedIn: 'root' })
export class LeaveApplicationService {
  private readonly base = '/EmployeeLeaveApplication';

  constructor(private api: ApiService) {}

  getSearchLookups(): Observable<any> {
    return this.api.get(`${this.base}/search-lookups`);
  }

  getCurrentEmployee(): Observable<any> {
    return this.api.get(`${this.base}/current-employee`);
  }

  getRequested(employeeId: number): Observable<any> {
    return this.api.get(`${this.base}/requested/${employeeId}`);
  }

  getAssigned(managerId: number): Observable<any> {
    return this.api.get(`${this.base}/assigned/${managerId}`);
  }

  getByApplicationNo(applicationNo: string): Observable<any> {
    return this.api.get(`${this.base}/by-app-no/${encodeURIComponent(applicationNo)}`);
  }

  getLeaveTypes(): Observable<any> {
    return this.api.get(`${this.base}/leave-types`);
  }

  checkWorkingDay(patternId: number, dayOfWeek: number): Observable<any> {
    return this.api.get(`${this.base}/check-working-day?patternId=${patternId}&dayOfWeek=${dayOfWeek}`);
  }

  checkHoliday(date: string): Observable<any> {
    return this.api.get(`${this.base}/check-holiday?date=${encodeURIComponent(date)}`);
  }

  checkOverlap(employeeId: number, startDate: string, endDate: string): Observable<any> {
    return this.api.get(`${this.base}/check-overlap?employeeId=${employeeId}&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`);
  }

  checkRule(categoryId: number, leaveTypeId: number): Observable<any> {
    return this.api.get(`${this.base}/check-rule?categoryId=${categoryId}&leaveTypeId=${leaveTypeId}`);
  }

  getAppliedCount(employeeId: number, leaveTypeId: number, date: string): Observable<any> {
    return this.api.get(`${this.base}/applied-count?employeeId=${employeeId}&leaveTypeId=${leaveTypeId}&date=${encodeURIComponent(date)}`);
  }

  getBalance(employeeId: number, leaveTypeId: number): Observable<any> {
    return this.api.get(`${this.base}/balance?employeeId=${employeeId}&leaveTypeId=${leaveTypeId}`);
  }

  save(model: any): Observable<any> {
    return this.api.post(`${this.base}`, model);
  }

  approve(id: number): Observable<any> {
    return this.api.put(`${this.base}/approve/${id}`, {});
  }

  reject(id: number, reason: string): Observable<any> {
    return this.api.put(`${this.base}/reject/${id}`, { reason });
  }

  delete(id: number): Observable<any> {
    return this.api.delete(`${this.base}/${id}`);
  }
}
