import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  DailySalaryService,
  CashBankLookup,
  EmployeeAttendanceRow,
  DailySalarySaveModel
} from '../../services/daily-salary.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-daily-salary-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './daily-salary-add.component.html',
  styleUrls: ['./daily-salary-add.component.scss']
})
export class DailySalaryAddComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  private destroy$ = new Subject<void>();

  voucherNo = '';
  serialNo = '';
  voucherTypeId = 0;
  financialYearId = 0;
  voucherDate = '';
  salaryDate = '';
  ledgerId = 0;

  cashBankAccounts: CashBankLookup[] = [];
  employees: EmployeeAttendanceRow[] = [];
  isLoadingEmployees = false;

  statusOptions = [
    { value: 'UnPaid', label: 'UnPaid' },
    { value: 'Paid', label: 'Paid' }
  ];

  get cashBankOptions(): { value: number; label: string }[] {
    return this.cashBankAccounts.map(c => ({ value: c.ledgerId, label: c.ledgerName }));
  }

  get totalAmount(): number {
    return this.employees.reduce((sum, e) => sum + (e.wage || 0), 0);
  }

  constructor(
    private service: DailySalaryService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const today = new Date();
    this.voucherDate = this.toDateStr(today);
    this.salaryDate = this.toDateStr(today);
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
        this.loadEmployeesForDate();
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

  onSalaryDateChange(): void {
    this.loadEmployeesForDate();
  }

  private loadEmployeesForDate(): void {
    if (!this.salaryDate) return;
    const ymd = this.computeNarration(this.salaryDate);
    this.isLoadingEmployees = true;
    this.service.getEmployees(ymd).pipe(takeUntil(this.destroy$)).subscribe({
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
    if (!this.salaryDate) {
      this.notify.warning('Salary date is required');
      return;
    }

    this.isSaving = true;
    const ymd = this.computeNarration(this.salaryDate);

    const payload: DailySalarySaveModel = {
      date: this.voucherDate,
      salaryDate: this.salaryDate,
      yearMonthDay: ymd,
      ledgerId: this.ledgerId,
      details: this.employees.map(e => ({
        employeeId: e.employeeId,
        wage: e.wage,
        status: e.status
      }))
    };

    this.service.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.router.navigate(['/app/payroll/daily-salary']);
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

  private computeNarration(dateStr: string): string {
    const d = new Date(dateStr);
    return `${d.getDate()}${d.getMonth() + 1}${d.getFullYear()}`;
  }

  private toDateStr(d: Date): string {
    return d.toISOString().substring(0, 10);
  }

  fmtCurrency(val: number): string {
    return (val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
