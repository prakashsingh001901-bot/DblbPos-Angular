import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  EmployeeCheckInService, MissedEmployeeInfo, MissedEntryDto, MissedCheckInSaveDto, ApproveRejectDto
} from '../../services/employee-checkin.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

interface MissedEntry {
  id: number;
  entryType: string;
  date: string;
  time: string;
  remarks: string;
  managerRemarks: string;
  isApproved: boolean;
  isRejected: boolean;
  errors: { [key: string]: string };
  hasErrors: boolean;
}

@Component({
  selector: 'app-employee-missed-manage',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './employee-missed-manage.component.html',
  styleUrls: ['./employee-missed-manage.component.scss']
})
export class EmployeeMissedManageComponent implements OnInit, OnDestroy {
  mode: 'add' | 'requested' | 'assigned' = 'add';
  requestNo = '';
  voucherTypeId = 0;

  isLoading = true;
  isSaving = false;

  employeeWithEmpId = '';
  managerWithEmpId = '';
  missedAttendanceDateRange = 7;
  employee: MissedEmployeeInfo | null = null;

  entries: MissedEntry[] = [];
  todayStr = '';

  private destroy$ = new Subject<void>();

  constructor(
    private service: EmployeeCheckInService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private cdr: ChangeDetectorRef,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.todayStr = this.formatDateISO(new Date());
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.mode = params['mode'] || 'add';
      this.requestNo = params['requestNo'] || '';
      this.voucherTypeId = +(params['voucherTypeId'] || 0);
      this.loadData();
    });
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  get isReadOnly(): boolean { return this.mode === 'requested' || this.mode === 'assigned'; }
  get isAssigned(): boolean { return this.mode === 'assigned'; }
  get isRequested(): boolean { return this.mode === 'requested'; }
  get isAdd(): boolean { return this.mode === 'add'; }

  get pageTitle(): string {
    if (this.mode === 'add') return 'New Missed Check-In Request';
    if (this.mode === 'requested') return 'Missed Check-In Request';
    return 'Missed Check-In — Approval';
  }

  loadData(): void {
    this.isLoading = true;
    this.service.getMissedEmployeeInfo().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.employee = r.data;
          this.employeeWithEmpId = r.data.employeeWithEmpId;
          this.managerWithEmpId = r.data.managerWithEmpId;
          this.missedAttendanceDateRange = r.data.missedAttendanceDateRange || 7;
        }
        if (this.mode === 'add') {
          this.entries = [this.emptyEntry()];
          this.isLoading = false;
          this.cdr.detectChanges();
        } else {
          this.loadDetails();
        }
      },
      error: () => { this.isLoading = false; this.cdr.detectChanges(); }
    });
  }

  private loadDetails(): void {
    this.service.getMissedDetails(this.requestNo, this.voucherTypeId, this.mode)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: r => {
          if (r.success && r.data) {
            if (r.data.submitterEmployeeWithEmpId) this.employeeWithEmpId = r.data.submitterEmployeeWithEmpId;
            if (r.data.submitterManagerWithEmpId) this.managerWithEmpId = r.data.submitterManagerWithEmpId;
            this.entries = (r.data.entries || []).map((e: any) => ({
              id: e.id,
              entryType: e.status || 'Checked In',
              date: e.addedOn ? this.formatDateISO(new Date(e.addedOn)) : '',
              time: e.checkInOutTime ? this.formatTimeHHMM(new Date(e.checkInOutTime)) : '',
              remarks: e.remarks || '',
              managerRemarks: e.managerRemarks || '',
              isApproved: e.isApproved,
              isRejected: e.isRejected,
              errors: {} as { [key: string]: string },
              hasErrors: false
            }));
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => { this.isLoading = false; this.cdr.detectChanges(); }
      });
  }

  addRow(): void {
    if (this.entries.length > 0) {
      const last = this.entries[this.entries.length - 1];
      if (!this.validateRow(last)) {
        this.notify.error('Please fill all fields in the previous row before adding a new one.');
        return;
      }
    }
    this.entries.push(this.emptyEntry());
    this.cdr.detectChanges();
  }

  removeRow(index: number): void {
    this.entries.splice(index, 1);
    this.cdr.detectChanges();
  }

  validateRow(row: MissedEntry): boolean {
    row.errors = {};
    row.hasErrors = false;
    if (row.id > 0) return true;

    if (!row.entryType) row.errors['entryType'] = 'Select Entry Type';

    const allowedStart = new Date();
    allowedStart.setDate(allowedStart.getDate() - this.missedAttendanceDateRange);
    const entryDate = row.date ? new Date(row.date) : null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (entryDate) {
      const eDate = new Date(entryDate); eDate.setHours(0, 0, 0, 0);
      const aStart = new Date(allowedStart); aStart.setHours(0, 0, 0, 0);
      if (eDate < aStart) row.errors['dateRange'] = `Date must be within the last ${this.missedAttendanceDateRange} days`;
      if (eDate > today) row.errors['date'] = 'Future dates are not allowed';
    } else {
      row.errors['date'] = 'Date is required';
    }

    if (!row.time) row.errors['time'] = 'Enter time';
    if (!row.remarks?.trim()) row.errors['remarks'] = 'Remarks required';

    const duplicate = this.entries.some(r =>
      r !== row && r.entryType === row.entryType && r.date === row.date && r.time === row.time
    );
    if (duplicate) row.errors['duplicate'] = 'Duplicate Entry Type, Date, and Time found';

    const sameTypeSameDate = this.entries.some(r =>
      r !== row && r.entryType === row.entryType && r.date === row.date
    );
    if (sameTypeSameDate) row.errors['sameTypeSameDate'] = 'Only one entry allowed per Entry Type on the same date';

    row.hasErrors = Object.keys(row.errors).length > 0;
    return !row.hasErrors;
  }

  sendForApproval(): void {
    if (!this.permissions.require('Employee Missed Attendance', 'add')) return;
    if (!this.employee || this.employee.employeeId <= 0) {
      this.notify.error('Employee record not found.');
      return;
    }
    if (this.employee.managerId <= 0) {
      this.notify.error('Manager not found.');
      return;
    }

    let allValid = true;
    for (const row of this.entries) {
      if (!this.validateRow(row)) allValid = false;
    }
    this.cdr.detectChanges();
    if (!allValid) {
      this.notify.warning('Please fix errors in all rows before submitting.');
      return;
    }

    this.isSaving = true;
    this.cdr.detectChanges();

    this.getLocation().then(geo => {
      if (!geo) { this.isSaving = false; this.cdr.detectChanges(); return; }

      const dto: MissedCheckInSaveDto = {
        latitude: geo.latitude,
        longitude: geo.longitude,
        distance: geo.distance,
        isHttps: geo.isHttps,
        entries: this.entries.map(e => ({
          entryType: e.entryType,
          date: e.date,
          time: e.time,
          remarks: e.remarks
        }))
      };

      this.service.saveMissedCheckIn(dto).pipe(takeUntil(this.destroy$)).subscribe({
        next: r => {
          this.isSaving = false;
          if (r.success) {
            this.notify.success(r.message || 'All missed check-in requests sent for approval.');
            this.router.navigate(['/app/payroll/employee-missedCheckInList']);
          } else {
            this.notify.error(r.message || 'An error occurred.');
          }
          this.cdr.detectChanges();
        },
        error: () => { this.isSaving = false; this.cdr.detectChanges(); }
      });
    });
  }

  approveRow(row: MissedEntry): void {
    if (!this.permissions.require('Employee Missed Attendance', 'edit')) return;
    const dto: ApproveRejectDto = { id: row.id, isApproved: true, isRejected: false, managerRemarks: row.managerRemarks };
    this.service.approveRejectMissed(dto).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) { row.isApproved = true; this.notify.success('Approved'); }
        else this.notify.error(r.message || 'Error');
        this.cdr.detectChanges();
      }
    });
  }

  rejectRow(row: MissedEntry): void {
    if (!this.permissions.require('Employee Missed Attendance', 'edit')) return;
    const dto: ApproveRejectDto = { id: row.id, isApproved: false, isRejected: true, managerRemarks: row.managerRemarks };
    this.service.approveRejectMissed(dto).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) { row.isRejected = true; this.notify.success('Rejected'); }
        else this.notify.error(r.message || 'Error');
        this.cdr.detectChanges();
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/app/payroll/employee-missedCheckInList']);
  }

  getRowError(row: MissedEntry, ...keys: string[]): string {
    for (const k of keys) { if (row.errors[k]) return row.errors[k]; }
    return '';
  }

  private emptyEntry(): MissedEntry {
    return {
      id: 0, entryType: 'Checked In', date: this.todayStr, time: '',
      remarks: '', managerRemarks: '', isApproved: false, isRejected: false,
      errors: {}, hasErrors: false
    };
  }

  private formatDateISO(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${dd}`;
  }

  private formatTimeHHMM(d: Date): string {
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  private getLocation(): Promise<{ latitude: number; longitude: number; distance: number; isHttps: boolean } | null> {
    return new Promise(resolve => {
      const isHttps = window.location.protocol === 'https:';
      if (!isHttps) { resolve({ latitude: 0, longitude: 0, distance: 0, isHttps: false }); return; }
      if (!navigator.geolocation) { this.notify.warning('Geolocation not supported.'); resolve(null); return; }
      navigator.geolocation.getCurrentPosition(
        pos => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (this.employee && this.employee.warehouseId > 0) {
            this.service.getWarehouseLocation(this.employee.warehouseId)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: r => {
                  let distance = 0;
                  if (r.success && r.data) {
                    distance = this.calcDistance(lat, lng, r.data.latitude, r.data.longitude);
                  }
                  resolve({ latitude: lat, longitude: lng, distance, isHttps: true });
                },
                error: () => resolve({ latitude: lat, longitude: lng, distance: 0, isHttps: true })
              });
          } else {
            resolve({ latitude: lat, longitude: lng, distance: 0, isHttps: true });
          }
        },
        () => { this.notify.warning('Location access denied.'); resolve(null); },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  private calcDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
    const R = 6371000;
    const toRad = (v: number) => (v * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
}
