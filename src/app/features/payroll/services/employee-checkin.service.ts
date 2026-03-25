import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

export interface EmployeeInfo {
  employeeId: number;
  employeeName: string;
  managerId: number;
  email: string;
  warehouseId: number;
}

export interface MissedEmployeeInfo extends EmployeeInfo {
  employeeWithEmpId: string;
  managerWithEmpId: string;
  missedAttendanceDateRange: number;
}

export interface MinMaxCheckIn {
  minCheckIn: string | null;
  maxCheckOut: string | null;
}

export interface WarehouseLocation {
  latitude: number;
  longitude: number;
}

export interface CheckInSaveDto {
  employeeId: number;
  managerId: number;
  latitude: number;
  longitude: number;
  distance: number;
  status: string;
  isHttps: boolean;
}

export interface MissedCheckInListItem {
  employeeId: number;
  employeeName: string;
  requestNo: string;
  addedOn: string;
  addedBy: string;
  voucherTypeId: number;
  approvalStatusHeader: string;
}

export interface MissedEntryDto {
  entryType: string;
  date: string;
  time: string;
  remarks: string;
}

export interface MissedCheckInSaveDto {
  latitude: number;
  longitude: number;
  distance: number;
  isHttps: boolean;
  entries: MissedEntryDto[];
}

export interface MissedDetailEntry {
  id: number;
  status: string;
  addedOn: string;
  checkInOutTime: string | null;
  remarks: string;
  managerRemarks: string;
  isApproved: boolean;
  isRejected: boolean;
}

export interface ApproveRejectDto {
  id: number;
  isApproved: boolean;
  isRejected: boolean;
  managerRemarks: string;
}

@Injectable({ providedIn: 'root' })
export class EmployeeCheckInService {
  private readonly base = '/EmployeeCheckIn';

  constructor(private api: ApiService) {}

  getCurrentEmployee(): Observable<any> {
    return this.api.get<EmployeeInfo>(`${this.base}/current-employee`);
  }

  getMinMaxCheckIn(employeeId: number): Observable<any> {
    return this.api.get<MinMaxCheckIn>(`${this.base}/min-max/${employeeId}`);
  }

  isCheckedIn(employeeId: number): Observable<any> {
    return this.api.get<boolean>(`${this.base}/is-checked-in/${employeeId}`);
  }

  getWarehouseLocation(warehouseId: number): Observable<any> {
    return this.api.get<WarehouseLocation>(`${this.base}/warehouse-location/${warehouseId}`);
  }

  saveCheckIn(dto: CheckInSaveDto): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, dto);
  }

  // ─── Missed Attendance ───

  getMissedEmployeeInfo(): Observable<any> {
    return this.api.get<MissedEmployeeInfo>(`${this.base}/missed/employee-info`);
  }

  getRequestedMissedList(): Observable<any> {
    return this.api.get<MissedCheckInListItem[]>(`${this.base}/missed/requested-list`);
  }

  getAssignedMissedList(): Observable<any> {
    return this.api.get<MissedCheckInListItem[]>(`${this.base}/missed/assigned-list`);
  }

  getMissedDetails(requestNo: string, voucherTypeId: number, mode: string): Observable<any> {
    return this.api.get<any>(`${this.base}/missed/details?requestNo=${encodeURIComponent(requestNo)}&voucherTypeId=${voucherTypeId}&mode=${mode}`);
  }

  saveMissedCheckIn(dto: MissedCheckInSaveDto): Observable<any> {
    return this.api.post<any>(`${this.base}/missed/save`, dto);
  }

  approveRejectMissed(dto: ApproveRejectDto): Observable<any> {
    return this.api.post<any>(`${this.base}/missed/approve-reject`, dto);
  }
}
