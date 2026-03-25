import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  PayrollAdvancePaymentService,
  CashBankLookup,
  EmployeeLookup
} from '../../services/payroll-advance-payment.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-payroll-advance-payment-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './payroll-advance-payment-edit.component.html',
  styleUrls: ['./payroll-advance-payment-edit.component.scss']
})
export class PayrollAdvancePaymentEditComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  notFound = false;
  private destroy$ = new Subject<void>();
  private recordId = 0;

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
          this.cashBankAccounts = lookups.data.cashOrBank ?? [];
          this.employees = lookups.data.employees ?? [];
        }
        if (detail?.success && detail.data) {
          const d = detail.data;
          this.voucherNo = d.voucherNo ?? '';
          this.serialNo = d.serialNo ?? '';
          this.voucherTypeId = d.voucherTypeId ?? 0;
          this.financialYearId = d.financialYearId ?? 0;
          this.voucherDate = d.date ?? '';
          this.employeeId = d.employeeId ?? 0;
          this.amount = d.amount ?? null;
          this.salaryMonth = d.salaryMonth ?? '';
          this.ledgerId = d.ledgerId ?? 0;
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
      advancePaymentId: this.recordId,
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

    this.service.update(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.router.navigate(['/app/payroll/advance-payment']);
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
