import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ExpenseVoucherService } from '../../services/expense-voucher.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

interface ExpenseSubType {
  expenseSubtypeID: number;
  expenseSubtype: string;
  expenseTypeID: number;
  ledgerId: number;
}

interface ExpenseType {
  expenseTypeID: number;
  expenseType: string;
  expenseSubTypes: ExpenseSubType[];
}

interface LineItem {
  id: number;
  expensesDetailsId: number;
  expenseTypeId: number;
  expenseSubTypeId: number;
  ledgerId: number;
  ledgerName: string;
  amount: number;
  narration: string;
  expenseSubTypes: ExpenseSubType[];
}

@Component({
  selector: 'app-expense-voucher-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './expense-voucher-add.component.html',
  styleUrls: ['./expense-voucher-add.component.scss']
})
export class ExpenseVoucherAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isProcessing = false;
  isProcessingApproved = false;
  canAdd = false;

  // Master
  voucherNo = 'DRAFT';
  date = new Date().toISOString().substring(0, 10);
  notes = '';
  paidFromLedgerId = 0;
  totalAmount = 0;

  // Lookups
  cashBankOptions: SelectOption[] = [];
  expenseTypes: ExpenseType[] = [];
  expenseTypeOptions: SelectOption[] = [];
  financialYearId = 0;
  voucherTypeId = 0;

  // Line items
  lineItems: LineItem[] = [];
  nextId = 1;

  trackByLineId(index: number, item: LineItem): number {
    return item.id;
  }

  constructor(
    private evService: ExpenseVoucherService,
    private notification: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canAdd = this.permission.canAdd('Expense Voucher');
    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormLookups(): void {
    this.evService.getFormLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const d = res.data;
            this.financialYearId = d.company?.financialYearId || 0;
            this.voucherTypeId = d.invoiceSetting?.voucherTypeId || 0;

            this.cashBankOptions = (d.cashOrBank || []).map((c: any) => ({
              value: c.ledgerId,
              label: c.ledgerName
            }));

            this.expenseTypes = (d.expenseTypes || []).map((et: any) => ({
              expenseTypeID: et.expenseTypeID,
              expenseType: et.expenseType,
              expenseSubTypes: (et.expenseSubTypes || []).map((st: any) => ({
                expenseSubtypeID: st.expenseSubtypeID,
                expenseSubtype: st.expenseSubtype,
                expenseTypeID: st.expenseTypeID,
                ledgerId: st.ledgerId
              }))
            }));

            this.expenseTypeOptions = this.expenseTypes.map(et => ({
              value: et.expenseTypeID,
              label: et.expenseType
            }));

            this.addItem();
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load form data.');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  private createEmptyLine(): LineItem {
    return {
      id: this.nextId++,
      expensesDetailsId: 0,
      expenseTypeId: 0,
      expenseSubTypeId: 0,
      ledgerId: 0,
      ledgerName: '',
      amount: 0,
      narration: '',
      expenseSubTypes: []
    };
  }

  addItem(): void {
    this.lineItems.push(this.createEmptyLine());
  }

  removeItem(item: LineItem): void {
    if (this.lineItems.length <= 1) {
      this.notification.error('Default row cannot be deleted.');
      return;
    }
    this.lineItems = this.lineItems.filter(x => x.id !== item.id);
    this.calculateTotal();
  }

  onExpenseTypeChange(item: LineItem, val?: number): void {
    if (val !== undefined) item.expenseTypeId = val;
    const found = this.expenseTypes.find(et => et.expenseTypeID === item.expenseTypeId);
    item.expenseSubTypes = found ? [...found.expenseSubTypes] : [];
    item.expenseSubTypeId = 0;
    item.ledgerId = 0;
  }

  onExpenseSubTypeChange(item: LineItem, val?: number): void {
    if (val !== undefined) item.expenseSubTypeId = val;
    const found = item.expenseSubTypes.find(st => st.expenseSubtypeID === item.expenseSubTypeId);
    item.ledgerId = found ? found.ledgerId : 0;
  }

  getSubTypeOptions(item: LineItem): SelectOption[] {
    return (item.expenseSubTypes || []).map(st => ({
      value: st.expenseSubtypeID,
      label: st.expenseSubtype
    }));
  }

  onPaidFromChange(val: number): void {
    this.paidFromLedgerId = val;
  }

  calculateTotal(): void {
    this.totalAmount = Math.round(this.lineItems.reduce((sum, li) => sum + (li.amount || 0), 0) * 100) / 100;
  }

  getExpenseAccountName(item: LineItem): string {
    if (!item.ledgerId || item.ledgerId <= 0) return '';
    const st = item.expenseSubTypes.find(s => s.ledgerId === item.ledgerId);
    return st ? st.expenseSubtype : '';
  }

  private validate(): boolean {
    if (this.lineItems.length === 0) {
      this.notification.error('Invalid Entry.');
      return false;
    }
    if (this.totalAmount <= 0) {
      this.notification.error('Invalid entry. Amount should be greater than 0.');
      return false;
    }
    if (!this.paidFromLedgerId || this.paidFromLedgerId <= 0) {
      this.notification.error('Invalid entry, Select Credit Account.');
      return false;
    }
    for (const li of this.lineItems) {
      if (!li.ledgerId || li.ledgerId <= 0) {
        this.notification.error('Invalid entry, Select Debit Account in List.');
        return false;
      }
    }
    return true;
  }

  private buildModel(): any {
    return {
      expensiveMasterId: 0,
      ledgerId: this.paidFromLedgerId,
      date: this.date,
      amount: this.totalAmount,
      narration: this.notes || '',
      listOrder: this.lineItems.map(li => ({
        expensesDetailsId: 0,
        ledgerId: li.ledgerId,
        amount: li.amount || 0,
        narration: li.narration || '',
        expenseTypeId: li.expenseTypeId,
        expenseSubTypeId: li.expenseSubTypeId
      })),
      listDelete: []
    };
  }

  saveDraft(): void {
    if (!this.canAdd) { this.notification.error('You don\'t have permission.'); return; }
    if (!this.validate()) return;

    this.isProcessing = true;
    const model = this.buildModel();

    this.evService.saveDraft(model).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        if (res?.success) {
          this.notification.success('Saved as draft successfully');
          this.router.navigate(['/app/account/expense-voucher/view', res.data]);
        } else {
          this.notification.error(res?.message ?? 'Transaction failed');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isProcessing = false;
        this.notification.error('Failed to save expense voucher.');
        this.cdr.detectChanges();
      }
    });
  }

  saveAndApprove(): void {
    if (!this.canAdd) { this.notification.error('You don\'t have permission.'); return; }
    if (!this.validate()) return;

    this.isProcessingApproved = true;
    const model = this.buildModel();

    this.evService.saveAndApprove(model).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessingApproved = false;
        if (res?.success) {
          this.notification.success('Expense voucher approved successfully');
          this.router.navigate(['/app/account/expense-voucher/view', res.data]);
        } else {
          this.notification.error(res?.message ?? 'Transaction failed');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isProcessingApproved = false;
        this.notification.error('Failed to approve expense voucher.');
        this.cdr.detectChanges();
      }
    });
  }

  formatAmount(val: number): string {
    return (val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
