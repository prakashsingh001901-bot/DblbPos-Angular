import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

/* ── Daily Attendance Models ── */
export interface DailyAttendanceListItem {
  dailyAttendanceMasterId: number;
  date: string;
}

export interface EmployeeAttendanceRow {
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  status: string;
  dailyAttendanceDetailsId: number;
}

export interface DailyAttendanceDetail {
  dailyAttendanceDetailsId: number;
  dailyAttendanceMasterId: number;
  employeeId: number;
  status: string;
  narration: string;
}

export interface DailyAttendanceSaveModel {
  dailyAttendanceMasterId: number;
  date: string;
  narration: string;
  listOrder: { employeeId: number; status: string; narration: string }[];
}

/* ── Calendar / My Attendance Models ── */
export interface WorkWeekPattern {
  monday: boolean;
  tuesday: boolean;
  wednesday: boolean;
  thursday: boolean;
  friday: boolean;
  saturday: boolean;
  sunday: boolean;
}

export interface HolidayItem {
  holidaysMasterId: number;
  name: string;
  holidayDate: string;
  isRecurring: boolean;
}

export interface AttendanceRecord {
  attendanceMasterId: number;
  attendanceDate: string;
  isPresent: boolean;
  isLeave: boolean;
  isHoliday: boolean;
  isWeekoff: boolean;
  isAbsent: boolean;
  isLate: boolean;
  lateMinutes: number;
  isEarlyGoing: boolean;
  earlyGoingMinutes: number;
  isOverTime: boolean;
  overtimeMinutes: number;
  isHalfDay: boolean;
  punchInTime: string | null;
  punchOutTime: string | null;
  totalWorkingHours: number;
  attendanceStatus: string;
  paidStatus: string | null;
  holidayName: string | null;
  leaveTypeName: string | null;
  shiftName: string | null;
}

export interface LeaveRecord {
  leaveApplicationMasterId: number;
  startDate: string;
  endDate: string;
  leaveTypeId: number;
  reason: string;
  status: string;
  isHalfDay: boolean;
}

export interface CalendarData {
  workWeek: WorkWeekPattern | null;
  holidays: HolidayItem[];
  attendance: AttendanceRecord[];
  leaves: LeaveRecord[];
}

export interface ManagedEmployeesData {
  currentEmployeeId: number;
  employees: { employeeId: number; employeeName: string; employeeCode: string }[];
}

/* ── Team Attendance Models ── */
export interface TeamDailyStatus {
  day: number;
  isPresent: boolean;
  isLeave: boolean;
  isHoliday: boolean;
  isWeekoff: boolean;
  isAbsent: boolean;
  isHalfDay: boolean;
  attendanceStatus: string;
}

export interface TeamMemberRow {
  employeeId: number;
  employeeName: string;
  designationName: string;
  departmentName: string;
  dailyStatuses: TeamDailyStatus[];
  totalPresent: number;
  totalHalfDay: number;
  totalLeave: number;
  totalAbsent: number;
  totalHoliday: number;
  totalWeekOff: number;
  attendancePercent: number;
  workWeek: WorkWeekPattern | null;
}

/* ── Calendar Cell (computed on frontend) ── */
export interface CalendarCell {
  date: Date;
  day: number;
  isCurrentMonth: boolean;
  status: string;          // Present, Absent, Leave, Holiday, WeekOff, HalfDay, Pending, ''
  inTime: string | null;
  outTime: string | null;
  totalHours: number;
  isLate: boolean;
  lateMinutes: number;
  isEarly: boolean;
  earlyMinutes: number;
  isOvertime: boolean;
  overtimeMinutes: number;
  holidayName: string | null;
  badgeText: string;
  paidStatus: string | null;
  isHalfDay: boolean;
  remarks: string;
}

@Injectable({ providedIn: 'root' })
export class AttendanceService {
  private readonly base = '/Attendance';

  constructor(private api: ApiService) {}

  // ── Daily Attendance ──

  getList(): Observable<any> {
    return this.api.get<DailyAttendanceListItem[]>(`${this.base}/list`);
  }

  getEmployees(): Observable<any> {
    return this.api.get<EmployeeAttendanceRow[]>(`${this.base}/employees`);
  }

  getEmployeeDetail(narration: string, employeeId: number): Observable<any> {
    return this.api.get<DailyAttendanceDetail>(`${this.base}/employee-detail?narration=${encodeURIComponent(narration)}&employeeId=${employeeId}`);
  }

  saveDailyAttendance(model: DailyAttendanceSaveModel): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  // ── My Attendance / Calendar ──

  getManagedEmployees(): Observable<any> {
    return this.api.get<ManagedEmployeesData>(`${this.base}/managed-employees`);
  }

  getCalendarData(employeeId: number, year: number, month: number): Observable<any> {
    return this.api.get<CalendarData>(`${this.base}/calendar?employeeId=${employeeId}&year=${year}&month=${month}`);
  }

  // ── Team Attendance ──

  getTeamAttendance(year: number, month: number): Observable<any> {
    return this.api.get<TeamMemberRow[]>(`${this.base}/team?year=${year}&month=${month}`);
  }
}
