import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { LeaveApplicationService, LeaveApplicationItem, CurrentEmployee, LeaveTypeOption } from '../../services/leave-application.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-leave-application-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './leave-application-form.component.html',
  styleUrls: ['./leave-application-form.component.scss']
})
export class LeaveApplicationFormComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  private destroy$ = new Subject<void>();

  /* ── Mode ── */
  mode: 'new' | 'requested' | 'assigned' = 'new';
  applicationNo = '';

  /* ── Employee ── */
  employee!: CurrentEmployee;

  /* ── Model ── */
  leaveApplicationMasterId = 0;
  employeeId = 0;
  leaveTypeId = 0;
  startDate = '';
  endDate = '';
  totalDays = 0;
  reason = '';
  status = 'Pending';
  isHalfDay = false;
  isUnpaidLeave = false;
  managerReason = '';

  /* ── Lookups ── */
  leaveTypeOptions: SelectOption[] = [];
  leaveTypes: any[] = [];

  /* ── Reject Modal (manager mode) ── */
  showRejectModal = false;
  rejectReason = '';

  get isReadOnly(): boolean {
    return this.mode === 'requested';
  }

  get isManagerMode(): boolean {
    return this.mode === 'assigned';
  }

  get isNewMode(): boolean {
    return this.mode === 'new';
  }

  get pageTitle(): string {
    if (this.isNewMode) return 'Apply Leave';
    if (this.isManagerMode) return 'Review Leave';
    return 'View Leave';
  }

  get leaveTypeName(): string {
    const t = this.leaveTypes.find((x: any) => x.id === this.leaveTypeId);
    return t ? t.name : '';
  }

  constructor(
    private svc: LeaveApplicationService,
    private notify: NotificationService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.route.queryParams.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.applicationNo = params['appNo'] || '';
      this.mode = params['mode'] as any || 'new';
      if (params['date']) {
        this.startDate = params['date'];
        this.endDate = params['date'];
      }
      this.loadInitial();
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadInitial(): void {
    forkJoin({
      emp: this.svc.getCurrentEmployee(),
      types: this.svc.getLeaveTypes()
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (!res.emp?.success) {
          this.notify.warning('Employee not found for current user.');
          this.isLoading = false;
          this.cdr.detectChanges();
          return;
        }
        this.employee = res.emp.data;
        this.employeeId = this.employee.employeeId;

        if (res.types?.success) {
          this.leaveTypes = res.types.data || [];
          this.leaveTypeOptions = this.leaveTypes.map((t: any) => ({ label: t.name, value: t.id }));
        }

        if (this.applicationNo) {
          this.loadApplication();
        } else {
          if (!this.startDate) {
            this.startDate = new Date().toISOString().split('T')[0];
            this.endDate = this.startDate;
          }
          this.calculateTotalDays();
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadApplication(): void {
    this.svc.getByApplicationNo(this.applicationNo)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success && res.data) {
            const d = res.data;
            this.leaveApplicationMasterId = d.leaveApplicationMasterId;
            this.employeeId = d.employeeId;
            this.leaveTypeId = d.leaveTypeId;
            this.startDate = d.startDate ? d.startDate.split('T')[0] : '';
            this.endDate = d.endDate ? d.endDate.split('T')[0] : '';
            this.totalDays = d.totalDays;
            this.reason = d.reason || '';
            this.status = d.status || 'Pending';
            this.isHalfDay = d.isHalfDay;
            this.isUnpaidLeave = d.isUnpaidLeave;
            this.managerReason = d.managerReason || '';
          } else {
            this.notify.error('Leave application not found.');
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load leave application.');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  /* ── Date Change ── */
  onStartDateChange(): void {
    if (this.endDate && this.startDate && this.endDate < this.startDate) {
      this.endDate = this.startDate;
    }
    this.isHalfDay = false;
    this.calculateTotalDays();
  }

  onEndDateChange(): void {
    if (this.startDate && this.endDate && this.endDate < this.startDate) {
      this.endDate = this.startDate;
    }
    this.isHalfDay = false;
    this.calculateTotalDays();
  }

  calculateTotalDays(): void {
    if (!this.startDate || !this.endDate) {
      this.totalDays = 0;
      return;
    }
    const s = new Date(this.startDate);
    const e = new Date(this.endDate);
    const diff = Math.floor((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24)) + 1;
    this.totalDays = diff > 0 ? diff : 1;
  }

  /* ── Half Day Toggle ── */
  toggleHalfDay(): void {
    if (this.isReadOnly || this.isManagerMode) return;
    this.isHalfDay = !this.isHalfDay;
    if (this.isHalfDay) {
      this.endDate = this.startDate;
      this.totalDays = 0.5;
    } else {
      this.calculateTotalDays();
    }
  }

  /* ── Leave Type Change ── */
  onLeaveTypeChange(): void {
    const selected = this.leaveTypes.find((t: any) => t.id === this.leaveTypeId);
    if (selected) {
      this.isUnpaidLeave = selected.isUnpaid;
    }
  }

  /* ── Save (New Mode) ── */
  async save(): Promise<void> {
    if (!this.leaveTypeId) {
      this.notify.warning('Please select a Leave Type.');
      return;
    }
    if (!this.startDate) {
      this.notify.warning('Please select a Start Date.');
      return;
    }
    if (!this.reason.trim()) {
      this.notify.warning('Please enter a Reason.');
      return;
    }

    this.isSaving = true;

    try {
      // Check working day
      if (this.employee.employeeWorkWeekPatternId > 0) {
        const dayOfWeek = new Date(this.startDate).getDay();
        const wRes: any = await this.svc.checkWorkingDay(this.employee.employeeWorkWeekPatternId, dayOfWeek).toPromise();
        if (wRes?.success && !wRes.data) {
          this.notify.warning('The selected start date falls on a weekly off day.');
          this.isSaving = false;
          return;
        }
      }

      // Check holiday
      const hRes: any = await this.svc.checkHoliday(this.startDate).toPromise();
      if (hRes?.success && hRes.data?.isHoliday) {
        this.notify.warning(`${new Date(this.startDate).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })} is already a holiday (${hRes.data.name}).`);
        this.isSaving = false;
        return;
      }

      // Check overlap
      const oRes: any = await this.svc.checkOverlap(this.employeeId, this.startDate, this.endDate).toPromise();
      if (oRes?.success && oRes.data) {
        this.notify.warning(`Leave already applied for the selected dates.`);
        this.isSaving = false;
        return;
      }

      // Check leave rule
      const rRes: any = await this.svc.checkRule(this.employee.employeeCategoryId, this.leaveTypeId).toPromise();
      if (rRes?.success && !rRes.data) {
        this.notify.warning('Leave rule is not configured for this Employee Category and Leave Type.');
        this.isSaving = false;
        return;
      }
      if (rRes?.success && rRes.data) {
        const rule = rRes.data;
        // Sandwich capping
        if (rule.sandwichCappingDays > 0 && this.totalDays > rule.sandwichCappingDays) {
          this.notify.warning(`You can apply max ${rule.sandwichCappingDays} consecutive day(s) for this leave.`);
          this.isSaving = false;
          return;
        }
        // Monthly capping
        if (rule.monthlyCappingDays > 0) {
          const cRes: any = await this.svc.getAppliedCount(this.employeeId, this.leaveTypeId, this.startDate).toPromise();
          if (cRes?.success) {
            const totalAfter = cRes.data + Math.ceil(this.totalDays);
            if (totalAfter > rule.monthlyCappingDays) {
              this.notify.warning(`You can apply only ${rule.monthlyCappingDays} leave(s) of this type per month.`);
              this.isSaving = false;
              return;
            }
          }
        }
      }

      // Check balance
      const bRes: any = await this.svc.getBalance(this.employeeId, this.leaveTypeId).toPromise();
      if (bRes?.success) {
        if (!bRes.data || bRes.data.currentBalance < 0) {
          this.notify.error('Leave balance is not defined for this leave type.');
          this.isSaving = false;
          return;
        }
        const available = bRes.data.currentBalance - bRes.data.inProgressLeaveBalance;
        if (this.totalDays > available) {
          this.notify.warning(`You only have ${available} leave(s) available.`);
          this.isSaving = false;
          return;
        }
      }

      // Save
      const model = {
        leaveApplicationMasterId: this.leaveApplicationMasterId,
        employeeId: this.employeeId,
        leaveTypeId: this.leaveTypeId,
        startDate: this.startDate,
        endDate: this.endDate || this.startDate,
        totalDays: this.totalDays,
        reason: this.reason.trim(),
        isHalfDay: this.isHalfDay,
        isUnpaidLeave: this.isUnpaidLeave,
        managerId: this.employee.managerId || 0
      };

      this.svc.save(model).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notify.success(res.message || 'Leave application submitted.');
            this.router.navigate(['/app/payroll/employee-leaveApplicationList']);
          } else {
            this.notify.error(res?.message || 'Failed to save.');
          }
        },
        error: (err: any) => {
          this.isSaving = false;
          this.notify.error(err?.error?.message || 'Failed to save.');
        }
      });
    } catch {
      this.isSaving = false;
      this.notify.error('An error occurred while saving.');
    }
  }

  /* ── Approve (Manager Mode) ── */
  approveLeave(): void {
    this.notify.confirm('Are you sure you want to approve this leave?').then(ok => {
      if (!ok) return;
      this.isSaving = true;
      this.svc.approve(this.leaveApplicationMasterId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            this.isSaving = false;
            if (res?.success) {
              this.notify.success(res.message || 'Leave approved.');
              this.router.navigate(['/app/payroll/employee-leaveApplicationList']);
            } else {
              this.notify.error(res?.message || 'Failed to approve.');
            }
          },
          error: () => {
            this.isSaving = false;
            this.notify.error('Failed to approve.');
          }
        });
    });
  }

  /* ── Reject (Manager Mode) ── */
  openRejectModal(): void {
    this.rejectReason = '';
    this.showRejectModal = true;
  }

  confirmReject(): void {
    if (!this.rejectReason.trim()) {
      this.notify.warning('Rejection reason is required.');
      return;
    }
    this.isSaving = true;
    this.svc.reject(this.leaveApplicationMasterId, this.rejectReason.trim())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notify.success(res.message || 'Leave rejected.');
            this.showRejectModal = false;
            this.router.navigate(['/app/payroll/employee-leaveApplicationList']);
          } else {
            this.notify.error(res?.message || 'Failed to reject.');
          }
        },
        error: () => {
          this.isSaving = false;
          this.notify.error('Failed to reject.');
        }
      });
  }

  cancelReject(): void {
    this.showRejectModal = false;
    this.rejectReason = '';
  }

  /* ── Status Badge Class ── */
  get statusClass(): string {
    const s = (this.status || '').toLowerCase();
    if (s === 'approved') return 'active';
    if (s === 'rejected') return 'inactive';
    if (s === 'pending') return 'pending';
    return 'inactive';
  }
}
