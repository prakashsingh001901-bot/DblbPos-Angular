import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  SalaryVoucherService,
  CashBankLookup,
  SalaryEmployeeRow,
  SalaryVoucherSaveModel
} from '../../services/salary-voucher.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-salary-voucher-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './salary-voucher-add.component.html',
  styleUrls: ['./salary-voucher-add.component.scss']
})
export class SalaryVoucherAddComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  isLoadingEmployees = false;
  private destroy$ = new Subject<void>();

  voucherNo = '';
  serialNo = '';
  voucherTypeId = 0;
  financialYearId = 0;
  voucherDate = '';
  salaryMonth = '';
  ledgerId = 0;

  cashBankAccounts: CashBankLookup[] = [];
  employees: SalaryEmployeeRow[] = [];

  get cashBankOptions(): { value: number; label: string }[] {
    return this.cashBankAccounts.map(c => ({ value: c.ledgerId, label: c.ledgerName }));
  }

  get totalAmount(): number {
    return this.employees.reduce((sum, e) => sum + (e.salary || 0), 0);
  }

  constructor(
    private service: SalaryVoucherService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const today = new Date();
    this.voucherDate = this.toDateStr(today);
    this.salaryMonth = this.toMonthStr(today);
    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormLookups(): void {
    this.isLoading = true;
    this.service.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.cashBankAccounts = res.data.cashOrBank ?? [];
          this.voucherNo = res.data.voucherNo ?? '';
          this.serialNo = res.data.serialNo ?? '';
          this.voucherTypeId = res.data.voucherTypeId ?? 0;
          this.financialYearId = res.data.financialYearId ?? 0;
        }
        this.isLoading = false;
        this.loadEmployeesForMonth();
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  onVoucherDateChange(): void {
    if (!this.voucherDate) return;
    this.service.getVoucherNumber(this.voucherDate).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.voucherNo = res.data.voucherNo ?? this.voucherNo;
          this.serialNo = res.data.serialNo ?? this.serialNo;
          this.voucherTypeId = res.data.voucherTypeId ?? this.voucherTypeId;
          this.financialYearId = res.data.financialYearId ?? this.financialYearId;
          this.cdr.detectChanges();
        }
      }
    });
  }

  onMonthChange(): void {
    this.loadEmployeesForMonth();
  }

  private loadEmployeesForMonth(): void {
    if (!this.salaryMonth) return;
    const monthYear = this.computeYearMonth(this.salaryMonth);
    this.isLoadingEmployees = true;
    this.service.getEmployees(monthYear).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.employees = res?.data ?? [];
        this.isLoadingEmployees = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.employees = [];
        this.isLoadingEmployees = false;
        this.cdr.detectChanges();
      }
    });
  }

  save(): void {
    if (!this.employees.length) {
      this.notify.warning('No employee data to save');
      return;
    }
    if (!this.ledgerId || this.ledgerId === 0) {
      this.notify.warning('Please select a Cash / Bank account');
      return;
    }
    if (!this.voucherDate) {
      this.notify.warning('Voucher date is required');
      return;
    }
    if (!this.salaryMonth) {
      this.notify.warning('Month is required');
      return;
    }

    this.isSaving = true;
    const monthYear = this.computeYearMonth(this.salaryMonth);

    // Build month as a date (first day of selected month)
    const monthDate = new Date(this.salaryMonth + '-01');

    const payload: SalaryVoucherSaveModel = {
      date: this.voucherDate,
      month: monthDate.toISOString(),
      yearMonth: monthYear,
      ledgerId: this.ledgerId,
      details: this.employees.map(e => ({
        employeeId: e.employeeId,
        bonus: e.bonus,
        deduction: e.deduction,
        advance: e.advance,
        lop: e.lop,
        salary: e.salary
      }))
    };

    this.service.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.router.navigate(['/app/payroll/salary-voucher']);
        } else {
          this.notify.error(res?.message ?? 'Transaction failed');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Converts "2024-01" to "Jan 2024" */
  private computeYearMonth(monthStr: string): string {
    const d = new Date(monthStr + '-01');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${months[d.getMonth()]} ${d.getFullYear()}`;
  }

  private toDateStr(d: Date): string {
    return d.toISOString().substring(0, 10);
  }

  private toMonthStr(d: Date): string {
    const y = d.getFullYear();
    const m = (d.getMonth() + 1).toString().padStart(2, '0');
    return `${y}-${m}`;
  }

  fmtCurrency(val: number): string {
    return (val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
