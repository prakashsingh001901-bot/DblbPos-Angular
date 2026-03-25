import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  BonusDeductionService,
  EmployeeLookup
} from '../../services/bonus-deduction.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-bonus-deduction-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './bonus-deduction-edit.component.html',
  styleUrls: ['./bonus-deduction-edit.component.scss']
})
export class BonusDeductionEditComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  notFound = false;
  private destroy$ = new Subject<void>();
  private recordId = 0;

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
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.recordId = Number(this.route.snapshot.paramMap.get('id')) || 0;
    if (!this.recordId) {
      this.notFound = true;
      this.isLoading = false;
      return;
    }
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadData(): void {
    this.isLoading = true;
    forkJoin({
      lookups: this.service.getFormLookups(),
      detail: this.service.getById(this.recordId)
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: ({ lookups, detail }) => {
        if (lookups?.success && lookups.data) {
          this.employees = lookups.data.employees ?? [];
        }
        if (detail?.success && detail.data) {
          const d = detail.data;
          this.voucherDate = d.date ?? '';
          this.employeeId = d.employeeId ?? 0;
          this.salaryMonth = d.month ?? '';
          this.bonusAmount = d.bonusAmount ?? null;
          this.deductionAmount = d.deductionAmount ?? null;
          this.narration = d.narration ?? '';
        } else {
          this.notFound = true;
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notFound = true;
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
      bonusDeductionId: this.recordId,
      employeeId: this.employeeId,
      date: this.voucherDate,
      month: this.salaryMonth,
      yearMonth,
      bonusAmount: this.bonusAmount ?? 0,
      deductionAmount: this.deductionAmount ?? 0,
      narration: this.narration
    };

    this.service.update(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.router.navigate(['/app/payroll/bonus-deduction']);
        } else {
          this.notify.error(res?.message || 'Update failed');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }
}
