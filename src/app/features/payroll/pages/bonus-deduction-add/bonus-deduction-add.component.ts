import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  BonusDeductionService,
  EmployeeLookup
} from '../../services/bonus-deduction.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-bonus-deduction-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './bonus-deduction-add.component.html',
  styleUrls: ['./bonus-deduction-add.component.scss']
})
export class BonusDeductionAddComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  private destroy$ = new Subject<void>();

  voucherDate = '';
  employeeId = 0;
  salaryMonth = '';
  bonusAmount: number | null = null;
  deductionAmount: number | null = null;
  narration = '';

  employees: EmployeeLookup[] = [];

  get employeeOptions(): { value: number; label: string }[] {
    return this.employees.map(e => ({ value: e.employeeId, label: `${e.employeeCode} - ${e.employeeName}` }));
  }

  constructor(
    private service: BonusDeductionService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormLookups(): void {
    this.isLoading = true;
    const today = new Date();
    this.voucherDate = this.formatDate(today);
    this.salaryMonth = today.toISOString().substring(0, 7);

    this.service.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.employees = res.data.employees ?? [];
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private computeYearMonth(monthVal: string): string {
    if (!monthVal) return '';
    const [year, month] = monthVal.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const idx = parseInt(month, 10) - 1;
    if (idx < 0 || idx > 11) return '';
    return `${months[idx]} ${year}`;
  }

  save(): void {
    if (!this.employeeId || this.employeeId === 0) {
      this.notify.warning('Please select an employee');
      return;
    }
    if (!this.voucherDate) {
      this.notify.warning('Please select a date');
      return;
    }
    if (!this.salaryMonth) {
      this.notify.warning('Please select a month');
      return;
    }
    if ((this.bonusAmount == null || this.bonusAmount <= 0) && (this.deductionAmount == null || this.deductionAmount <= 0)) {
      this.notify.warning('Please enter a bonus amount or deduction amount');
      return;
    }

    this.isSaving = true;
    const yearMonth = this.computeYearMonth(this.salaryMonth);

    const payload = {
      bonusDeductionId: 0,
      employeeId: this.employeeId,
      date: this.voucherDate,
      month: this.salaryMonth,
      yearMonth,
      bonusAmount: this.bonusAmount ?? 0,
      deductionAmount: this.deductionAmount ?? 0,
      narration: this.narration
    };

    this.service.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.router.navigate(['/app/payroll/bonus-deduction']);
        } else {
          this.notify.error(res?.message || 'Save failed');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  private formatDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
