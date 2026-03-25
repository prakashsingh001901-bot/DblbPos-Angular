import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  PayrollAdvancePaymentService,
  CashBankLookup,
  EmployeeLookup
} from '../../services/payroll-advance-payment.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-payroll-advance-payment-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './payroll-advance-payment-add.component.html',
  styleUrls: ['./payroll-advance-payment-add.component.scss']
})
export class PayrollAdvancePaymentAddComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  private destroy$ = new Subject<void>();

  voucherNo = '';
  serialNo = '';
  voucherTypeId = 0;
  financialYearId = 0;
  voucherDate = '';
  employeeId = 0;
  amount: number | null = null;
  salaryMonth = '';
  ledgerId = 0;
  narration = '';

  cashBankAccounts: CashBankLookup[] = [];
  employees: EmployeeLookup[] = [];

  get cashBankOptions(): { value: number; label: string }[] {
    return this.cashBankAccounts.map(c => ({ value: c.ledgerId, label: c.ledgerName }));
  }

  get employeeOptions(): { value: number; label: string }[] {
    return this.employees.map(e => ({ value: e.employeeId, label: `${e.employeeCode} - ${e.employeeName}` }));
  }

  constructor(
    private service: PayrollAdvancePaymentService,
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
          this.cashBankAccounts = res.data.cashOrBank ?? [];
          this.employees = res.data.employees ?? [];
          this.voucherNo = res.data.voucherNo ?? '';
          this.serialNo = res.data.serialNo ?? '';
          this.voucherTypeId = res.data.voucherTypeId ?? 0;
          this.financialYearId = res.data.financialYearId ?? 0;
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

  onDateChange(): void {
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
    if (!this.amount || this.amount <= 0) {
      this.notify.warning('Amount must be greater than 0');
      return;
    }
    if (!this.salaryMonth) {
      this.notify.warning('Please select a salary month');
      return;
    }
    if (!this.ledgerId || this.ledgerId === 0) {
      this.notify.warning('Please select a cash/bank account');
      return;
    }
    if (!this.voucherDate) {
      this.notify.warning('Please select a date');
      return;
    }

    this.isSaving = true;
    const yearMonth = this.computeYearMonth(this.salaryMonth);

    const payload = {
      advancePaymentId: 0,
      employeeId: this.employeeId,
      ledgerId: this.ledgerId,
      serialNo: this.serialNo,
      yearMonth,
      voucherNo: this.voucherNo,
      date: this.voucherDate,
      amount: this.amount,
      salaryMonth: this.salaryMonth,
      narration: this.narration,
      voucherTypeId: this.voucherTypeId,
      financialYearId: this.financialYearId
    };

    this.service.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.router.navigate(['/app/payroll/advance-payment']);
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
