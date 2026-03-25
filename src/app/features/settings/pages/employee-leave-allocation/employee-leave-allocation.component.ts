import { Component, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { CompanyService } from '../../services/company.service';
import { NotificationService } from '@core/services/notification.service';

@Component({
  selector: 'app-employee-leave-allocation',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './employee-leave-allocation.component.html',
  styleUrls: ['./employee-leave-allocation.component.scss']
})
export class EmployeeLeaveAllocationComponent implements OnDestroy {
  private destroy$ = new Subject<void>();
  isInitializing = false;
  isAllocating = false;

  constructor(
    private companyService: CompanyService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  initializeLeaveBalance(): void {
    this.notify.confirm('Are you sure you want to initialize leave balance for all employees?').then(confirmed => {
      if (!confirmed) return;
      this.isInitializing = true;
      this.cdr.detectChanges();
      this.companyService.employeeLeaveAction('Initialize').pipe(takeUntil(this.destroy$)).subscribe({
        next: r => {
          this.isInitializing = false;
          if (r.success) {
            this.notify.success('Leave balance initialized successfully');
          } else {
            this.notify.error(r.message || 'Failed to initialize');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isInitializing = false;
          this.notify.error('Error initializing leave balance');
          this.cdr.detectChanges();
        }
      });
    });
  }

  allocateEarnedLeaves(): void {
    this.notify.confirm('Are you sure you want to allocate earned leaves for all employees?').then(confirmed => {
      if (!confirmed) return;
      this.isAllocating = true;
      this.cdr.detectChanges();
      this.companyService.employeeLeaveAction('Allocate').pipe(takeUntil(this.destroy$)).subscribe({
        next: r => {
          this.isAllocating = false;
          if (r.success) {
            this.notify.success('Earned leaves allocated successfully');
          } else {
            this.notify.error(r.message || 'Failed to allocate');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isAllocating = false;
          this.notify.error('Error allocating earned leaves');
          this.cdr.detectChanges();
        }
      });
    });
  }
}
