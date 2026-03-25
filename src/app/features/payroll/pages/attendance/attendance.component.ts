import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  AttendanceService,
  EmployeeAttendanceRow,
  CalendarCell,
  CalendarData,
  AttendanceRecord,
  WorkWeekPattern,
  HolidayItem,
  TeamMemberRow
} from '../../services/attendance.service';
import { EmployeeCheckInService, CheckInSaveDto } from '../../services/employee-checkin.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const STATUS_CODES: Record<string, string> = {
  Present: 'P', Absent: 'A', Leave: 'L', Holiday: 'H', WeekOff: 'W', HalfDay: 'P(H)', Pending: '-'
};

@Component({
  selector: 'app-attendance',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './attendance.component.html',
  styleUrls: ['./attendance.component.scss']
})
export class AttendanceComponent implements OnInit, OnDestroy {
  activeTab: 'daily' | 'my' | 'team' = 'daily';
  weekDays = WEEK_DAYS;
  private destroy$ = new Subject<void>();

  // ── Daily Attendance ──
  dailyDate: string = '';
  dailyNarration = '';
  dailyEmployees: EmployeeAttendanceRow[] = [];
  isDailyLoading = true;
  isDailySaving = false;
  statusOptions = [
    { value: 'Absent', label: 'Absent' },
    { value: 'Present', label: 'Present' }
  ];

  // ── My Attendance ──
  isMyLoading = true;
  employees: { employeeId: number; employeeName: string; employeeCode: string }[] = [];
  employeeOptions: { value: number; label: string }[] = [];
  selectedEmployeeId = 0;
  currentMonth: Date = new Date();
  calendarCells: CalendarCell[] = [];
  selectedCell: CalendarCell | null = null;
  calendarData: CalendarData | null = null;

  // ── Team Attendance ──
  isTeamLoading = true;
  teamMonth: Date = new Date();
  teamRows: TeamMemberRow[] = [];
  teamDaysInMonth: number[] = [];

  // ── Check-In state ──
  isCheckingIn = false;

  // delete confirm
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  constructor(
    private svc: AttendanceService,
    private checkInSvc: EmployeeCheckInService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const now = new Date();
    this.dailyDate = this.toDateStr(now);
    this.computeNarration();
    this.loadDailyAttendance();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Tab Switch ──
  switchTab(tab: 'daily' | 'my' | 'team'): void {
    this.activeTab = tab;
    if (tab === 'my' && !this.calendarData) {
      this.loadMyAttendance();
    }
    if (tab === 'team' && !this.teamRows.length) {
      this.loadTeamAttendance();
    }
  }

  // ═══════════════════════════════════════════
  //  DAILY ATTENDANCE
  // ═══════════════════════════════════════════

  private computeNarration(): void {
    const d = new Date(this.dailyDate);
    if (isNaN(d.getTime())) return;
    this.dailyNarration = `${d.getDate()}${d.getMonth() + 1}${d.getFullYear()}`;
  }

  onDateChange(): void {
    this.computeNarration();
    this.loadDailyAttendance();
  }

  loadDailyAttendance(): void {
    this.isDailyLoading = true;
    this.svc.getEmployees().pipe(takeUntil(this.destroy$)).subscribe({
      next: (r) => {
        if (r.success && r.data) {
          this.dailyEmployees = r.data.map((e: any) => ({
            employeeId: e.employeeId,
            employeeName: e.employeeName,
            employeeCode: e.employeeCode,
            status: 'Absent',
            dailyAttendanceDetailsId: 0
          }));
          this.loadEmployeeStatuses();
        } else {
          this.isDailyLoading = false;
          this.cdr.detectChanges();
        }
      },
      error: () => {
        this.isDailyLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadEmployeeStatuses(): void {
    if (!this.dailyEmployees.length) {
      this.isDailyLoading = false;
      this.cdr.detectChanges();
      return;
    }
    let completed = 0;
    const total = this.dailyEmployees.length;
    for (const emp of this.dailyEmployees) {
      this.svc.getEmployeeDetail(this.dailyNarration, emp.employeeId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (r) => {
            if (r.success && r.data) {
              emp.status = r.data.status || 'Absent';
              emp.dailyAttendanceDetailsId = r.data.dailyAttendanceDetailsId || 0;
            } else {
              emp.status = 'Absent';
              emp.dailyAttendanceDetailsId = 0;
            }
            completed++;
            if (completed >= total) {
              this.isDailyLoading = false;
              this.cdr.detectChanges();
            }
          },
          error: () => {
            emp.status = 'Absent';
            emp.dailyAttendanceDetailsId = 0;
            completed++;
            if (completed >= total) {
              this.isDailyLoading = false;
              this.cdr.detectChanges();
            }
          }
        });
    }
  }

  saveDailyAttendance(): void {
    if (!this.dailyEmployees.length) {
      this.notify.warning('No employees to save attendance for.');
      return;
    }
    if (!this.dailyDate) {
      this.notify.warning('Please select a date.');
      return;
    }

    this.isDailySaving = true;
    const model = {
      dailyAttendanceMasterId: 0,
      date: this.dailyDate,
      narration: this.dailyNarration,
      listOrder: this.dailyEmployees.map(e => ({
        employeeId: e.employeeId,
        status: e.status || 'Absent',
        narration: ''
      }))
    };

    this.svc.saveDailyAttendance(model).pipe(takeUntil(this.destroy$)).subscribe({
      next: (r) => {
        this.isDailySaving = false;
        if (r.success) {
          this.notify.success(r.message || 'Attendance saved successfully.');
          this.loadDailyAttendance();
        } else {
          this.notify.error(r.message || 'Failed to save attendance.');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isDailySaving = false;
        this.notify.error('An error occurred while saving.');
        this.cdr.detectChanges();
      }
    });
  }

  markAllPresent(): void {
    this.dailyEmployees.forEach(e => e.status = 'Present');
  }

  markAllAbsent(): void {
    this.dailyEmployees.forEach(e => e.status = 'Absent');
  }

  // ═══════════════════════════════════════════
  //  MY ATTENDANCE (Calendar)
  // ═══════════════════════════════════════════

  loadMyAttendance(): void {
    this.isMyLoading = true;
    this.svc.getManagedEmployees().pipe(takeUntil(this.destroy$)).subscribe({
      next: (r) => {
        if (r.success && r.data) {
          this.employees = r.data.employees || [];
          this.employeeOptions = this.employees.map(e => ({ value: e.employeeId, label: e.employeeName }));
          this.selectedEmployeeId = r.data.currentEmployeeId;
          this.loadCalendar();
        } else {
          this.isMyLoading = false;
          this.cdr.detectChanges();
        }
      },
      error: () => {
        this.isMyLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  loadCalendar(): void {
    if (!this.selectedEmployeeId) return;
    this.isMyLoading = true;
    this.selectedCell = null;
    const y = this.currentMonth.getFullYear();
    const m = this.currentMonth.getMonth() + 1;

    this.svc.getCalendarData(this.selectedEmployeeId, y, m)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (r) => {
          if (r.success && r.data) {
            this.calendarData = r.data;
            this.buildCalendarCells();
          }
          this.isMyLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isMyLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  private buildCalendarCells(): void {
    if (!this.calendarData) return;
    const cells: CalendarCell[] = [];
    const y = this.currentMonth.getFullYear();
    const m = this.currentMonth.getMonth();
    const firstDay = new Date(y, m, 1);
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const startDow = firstDay.getDay(); // Sunday = 0

    // Fill previous month cells
    const prevMonthDays = new Date(y, m, 0).getDate();
    for (let i = startDow - 1; i >= 0; i--) {
      cells.push(this.emptyCell(new Date(y, m - 1, prevMonthDays - i), false));
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(y, m, d);
      const cell = this.buildCellForDate(dt);
      cells.push(cell);
    }

    // Fill next month cells (to get 42 total)
    let nextDay = 1;
    while (cells.length < 42) {
      cells.push(this.emptyCell(new Date(y, m + 1, nextDay++), false));
    }

    this.calendarCells = cells;
  }

  private buildCellForDate(dt: Date): CalendarCell {
    const cell = this.emptyCell(dt, true);
    const data = this.calendarData!;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dateOnly = new Date(dt);
    dateOnly.setHours(0, 0, 0, 0);
    const dateStr = this.toDateStr(dt);

    // Check week off
    if (data.workWeek) {
      const dow = dt.getDay();
      const isWeekOff = this.isWeekOff(dow, data.workWeek);
      if (isWeekOff) {
        cell.status = 'WeekOff';
        cell.badgeText = 'W';
      }
    }

    // Check holiday
    const holiday = data.holidays.find(h => {
      const hd = h.holidayDate;
      if (h.isRecurring) {
        return hd.substring(5) === dateStr.substring(5);
      }
      return hd === dateStr;
    });
    if (holiday) {
      cell.status = 'Holiday';
      cell.holidayName = holiday.name;
      cell.badgeText = 'H';
    }

    // Check attendance record (overrides week off / holiday)
    const att = data.attendance.find(a => a.attendanceDate === dateStr);
    if (att) {
      if (att.isHalfDay) {
        cell.status = 'HalfDay';
        cell.badgeText = 'P(H)';
      } else if (att.isPresent) {
        cell.status = 'Present';
        cell.badgeText = 'P';
      } else if (att.isLeave) {
        cell.status = 'Leave';
        cell.badgeText = 'L';
      } else if (att.isHoliday) {
        cell.status = 'Holiday';
        cell.badgeText = 'H';
        cell.holidayName = att.holidayName || '';
      } else if (att.isWeekoff) {
        cell.status = 'WeekOff';
        cell.badgeText = 'W';
      } else if (att.isAbsent) {
        cell.status = 'Absent';
        cell.badgeText = 'A';
      } else {
        cell.status = att.attendanceStatus || 'Pending';
        cell.badgeText = STATUS_CODES[cell.status] || '-';
      }

      cell.inTime = att.punchInTime;
      cell.outTime = att.punchOutTime;
      cell.totalHours = att.totalWorkingHours;
      cell.isLate = att.isLate;
      cell.lateMinutes = att.lateMinutes;
      cell.isEarly = att.isEarlyGoing;
      cell.earlyMinutes = att.earlyGoingMinutes;
      cell.isOvertime = att.isOverTime;
      cell.overtimeMinutes = att.overtimeMinutes;
      cell.paidStatus = att.paidStatus;
    } else if (dateOnly < today && cell.status === '') {
      // Past date with no record = Absent
      cell.status = 'Absent';
      cell.badgeText = 'A';
    } else if (dateOnly > today && cell.status === '') {
      cell.status = '';
      cell.badgeText = '';
    }

    // Check leave
    const leave = data.leaves.find(l => {
      const start = new Date(l.startDate);
      const end = new Date(l.endDate);
      start.setHours(0, 0, 0, 0);
      end.setHours(0, 0, 0, 0);
      return dateOnly >= start && dateOnly <= end && l.status === 'Approved';
    });
    if (leave && !att) {
      cell.status = 'Leave';
      cell.badgeText = 'L';
    }

    return cell;
  }

  private isWeekOff(dow: number, ww: WorkWeekPattern): boolean {
    switch (dow) {
      case 0: return !ww.sunday;
      case 1: return !ww.monday;
      case 2: return !ww.tuesday;
      case 3: return !ww.wednesday;
      case 4: return !ww.thursday;
      case 5: return !ww.friday;
      case 6: return !ww.saturday;
      default: return false;
    }
  }

  onDayClicked(cell: CalendarCell): void {
    if (!cell.isCurrentMonth) return;
    this.selectedCell = cell;
  }

  prevMonth(): void {
    this.currentMonth = new Date(this.currentMonth.getFullYear(), this.currentMonth.getMonth() - 1, 1);
    this.loadCalendar();
  }

  nextMonth(): void {
    this.currentMonth = new Date(this.currentMonth.getFullYear(), this.currentMonth.getMonth() + 1, 1);
    this.loadCalendar();
  }

  get monthLabel(): string {
    return this.currentMonth.toLocaleString('default', { month: 'long', year: 'numeric' });
  }

  getCellClass(cell: CalendarCell): string {
    if (!cell.isCurrentMonth) return 'cal-cell muted';
    const base = 'cal-cell';
    switch (cell.status) {
      case 'Present': return `${base} status-present`;
      case 'Absent': return `${base} status-absent`;
      case 'Leave': return `${base} status-leave`;
      case 'Holiday': return `${base} status-holiday`;
      case 'WeekOff': return `${base} status-weekoff`;
      case 'HalfDay': return `${base} status-halfday`;
      case 'Pending': return `${base} status-pending`;
      default: return base;
    }
  }

  // ═══════════════════════════════════════════
  //  TEAM ATTENDANCE
  // ═══════════════════════════════════════════

  loadTeamAttendance(): void {
    this.isTeamLoading = true;
    const y = this.teamMonth.getFullYear();
    const m = this.teamMonth.getMonth() + 1;
    this.teamDaysInMonth = Array.from({ length: new Date(y, m, 0).getDate() }, (_, i) => i + 1);

    this.svc.getTeamAttendance(y, m).pipe(takeUntil(this.destroy$)).subscribe({
      next: (r) => {
        if (r.success) {
          this.teamRows = r.data || [];
        }
        this.isTeamLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isTeamLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  prevTeamMonth(): void {
    this.teamMonth = new Date(this.teamMonth.getFullYear(), this.teamMonth.getMonth() - 1, 1);
    this.loadTeamAttendance();
  }

  nextTeamMonth(): void {
    this.teamMonth = new Date(this.teamMonth.getFullYear(), this.teamMonth.getMonth() + 1, 1);
    this.loadTeamAttendance();
  }

  get teamMonthLabel(): string {
    return this.teamMonth.toLocaleString('default', { month: 'long', year: 'numeric' });
  }

  getTeamDayStatus(row: TeamMemberRow, day: number): { code: string; cssClass: string } {
    const status = row.dailyStatuses?.find(s => s.day === day);
    if (!status) {
      // Check if it's a week off day
      if (row.workWeek) {
        const dt = new Date(this.teamMonth.getFullYear(), this.teamMonth.getMonth(), day);
        if (this.isWeekOff(dt.getDay(), row.workWeek)) {
          return { code: 'W', cssClass: 'team-weekoff' };
        }
      }
      return { code: '-', cssClass: 'team-none' };
    }
    if (status.isHalfDay) return { code: 'P(H)', cssClass: 'team-halfday' };
    if (status.isPresent) return { code: 'P', cssClass: 'team-present' };
    if (status.isLeave) return { code: 'L', cssClass: 'team-leave' };
    if (status.isHoliday) return { code: 'H', cssClass: 'team-holiday' };
    if (status.isWeekoff) return { code: 'W', cssClass: 'team-weekoff' };
    if (status.isAbsent) return { code: 'A', cssClass: 'team-absent' };
    return { code: '-', cssClass: 'team-none' };
  }

  // ── Helpers ──

  private emptyCell(date: Date, isCurrentMonth: boolean): CalendarCell {
    return {
      date, day: date.getDate(), isCurrentMonth, status: '', inTime: null, outTime: null,
      totalHours: 0, isLate: false, lateMinutes: 0, isEarly: false, earlyMinutes: 0,
      isOvertime: false, overtimeMinutes: 0, holidayName: null, badgeText: '',
      paidStatus: null, isHalfDay: false, remarks: ''
    };
  }

  private toDateStr(d: Date | string): string {
    const dt = typeof d === 'string' ? new Date(d) : d;
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  onEmployeeChange(val: any): void {
    this.selectedEmployeeId = val;
    this.loadCalendar();
  }

  // ── Delete confirm (reused pattern) ──
  confirmDelete(id: number): void {
    this.deleteId = id;
    this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.svc.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (r) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (r.success) {
          this.notify.success('Deleted');
          this.loadDailyAttendance();
        } else {
          this.notify.error(r.message);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        this.cdr.detectChanges();
      }
    });
  }

  closeDeleteConfirm(): void {
    this.showDeleteConfirm = false;
  }

  // ═══════════════════════════════════════════
  //  CALENDAR ACTIONS & HELPERS
  // ═══════════════════════════════════════════

  getCellTooltip(cell: CalendarCell): string {
    if (!cell.isCurrentMonth) return '';
    const status = cell.status || 'Off';
    const inT = cell.inTime || '-';
    const outT = cell.outTime || '-';
    const hours = cell.totalHours > 0 ? `${cell.totalHours.toFixed(2)}h` : '-';
    return `${status} • In: ${inT} • Out: ${outT} • Hours: ${hours}`;
  }

  isToday(cell: CalendarCell): boolean {
    if (!cell.isCurrentMonth) return false;
    const now = new Date();
    return cell.date.getFullYear() === now.getFullYear()
      && cell.date.getMonth() === now.getMonth()
      && cell.date.getDate() === now.getDate();
  }

  navigateToLeave(): void {
    if (!this.selectedCell) return;
    const date = this.toDateStr(this.selectedCell.date);
    this.router.navigate(['/app/payroll/employee-leaveApplication'], { queryParams: { date } });
  }

  navigateToMissedAttendance(): void {
    if (!this.selectedCell) return;
    const date = this.toDateStr(this.selectedCell.date);
    this.router.navigate(['/app/payroll/employee-missedCheckIn'], { queryParams: { selectedDate: date } });
  }

  checkIn(): void {
    if (this.isCheckingIn) return;
    this.isCheckingIn = true;

    this.checkInSvc.getCurrentEmployee().pipe(takeUntil(this.destroy$)).subscribe({
      next: (r) => {
        if (!r.success || !r.data) {
          this.isCheckingIn = false;
          this.notify.error('Employee not found.');
          this.cdr.detectChanges();
          return;
        }
        const emp = r.data;

        // Get geolocation
        const isHttps = window.location.protocol === 'https:';
        if (!isHttps) {
          // Non-HTTPS: proceed without location
          this.saveCheckIn(emp, 0, 0, 0, false);
          return;
        }

        if (!navigator.geolocation) {
          this.isCheckingIn = false;
          this.notify.warning('Geolocation is not supported by your browser.');
          this.cdr.detectChanges();
          return;
        }

        navigator.geolocation.getCurrentPosition(
          (pos) => {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            // Get warehouse location for distance
            if (emp.warehouseId > 0) {
              this.checkInSvc.getWarehouseLocation(emp.warehouseId)
                .pipe(takeUntil(this.destroy$))
                .subscribe({
                  next: (wh) => {
                    const dist = wh.success && wh.data
                      ? this.calculateDistance(lat, lng, wh.data.latitude, wh.data.longitude)
                      : 0;
                    this.saveCheckIn(emp, lat, lng, dist, true);
                  },
                  error: () => this.saveCheckIn(emp, lat, lng, 0, true)
                });
            } else {
              this.saveCheckIn(emp, lat, lng, 0, true);
            }
          },
          () => {
            this.isCheckingIn = false;
            this.notify.warning('Unable to get location. Please enable location services.');
            this.cdr.detectChanges();
          }
        );
      },
      error: () => {
        this.isCheckingIn = false;
        this.notify.error('Failed to load employee info.');
        this.cdr.detectChanges();
      }
    });
  }

  private saveCheckIn(emp: any, lat: number, lng: number, distance: number, isHttps: boolean): void {
    const dto: CheckInSaveDto = {
      employeeId: emp.employeeId,
      managerId: emp.managerId || 0,
      latitude: lat,
      longitude: lng,
      distance,
      status: 'Checked In',
      isHttps
    };
    this.checkInSvc.saveCheckIn(dto).pipe(takeUntil(this.destroy$)).subscribe({
      next: (r) => {
        this.isCheckingIn = false;
        if (r.success) {
          this.notify.success('You checked in successfully!');
          this.loadCalendar();
        } else {
          this.notify.error(r.message || 'Failed to check in.');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isCheckingIn = false;
        this.notify.error('An error occurred while checking in.');
        this.cdr.detectChanges();
      }
    });
  }

  private calculateDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (v: number) => (v * Math.PI) / 180;
    const R = 6371000;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
}
