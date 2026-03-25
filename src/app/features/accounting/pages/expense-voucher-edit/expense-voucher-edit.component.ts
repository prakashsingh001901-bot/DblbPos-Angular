import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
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

interface DeleteItem {
  deleteExpensesDetailsId: number;
}

@Component({
  selector: 'app-expense-voucher-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './expense-voucher-edit.component.html',
  styleUrls: ['./expense-voucher-edit.component.scss']
})
export class ExpenseVoucherEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isProcessing = false;
  isProcessingApproved = false;
  canEdit = false;

  editId = 0;

  // Master
  expensiveMasterId = 0;
  voucherNo = 'DRAFT';
  serialNo = '0';
  date = new Date().toISOString().substring(0, 10);
  notes = '';
  status = '';
  paidFromLedgerId = 0;
  totalAmount = 0;

  // Lookups
  cashBankOptions: SelectOption[] = [];
  expenseTypes: ExpenseType[] = [];
  expenseTypeOptions: SelectOption[] = [];
  voucherTypeId = 0;
  financialYearId = 0;
  negativeCash = '';

  // Line items
  lineItems: LineItem[] = [];
  nextId = 1;
  deleteList: DeleteItem[] = [];

  trackByLineId(index: number, item: LineItem): number {
    return item.id;
  }

  constructor(
    private evService: ExpenseVoucherService,
    private notification: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canEdit = this.permission.canAdd('Expense Voucher');
    this.editId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.editId > 0) {
      this.loadEditData();
    } else {
      this.router.navigate(['/app/account/expense-voucher']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadEditData(): void {
    this.evService.getEditData(this.editId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const d = res.data;
            const master = d.master;

            this.expensiveMasterId = master.expensiveMasterId;
            this.voucherNo = master.voucherNo || 'DRAFT';
            this.serialNo = master.serialNo || '0';
            this.date = master.date ? new Date(master.date).toISOString().substring(0, 10) : this.date;
            this.notes = master.narration || '';
            this.status = master.status || '';
            this.paidFromLedgerId = master.ledgerId || 0;
            this.voucherTypeId = master.voucherTypeId || d.invoiceSetting?.voucherTypeId || 0;
            this.financialYearId = master.financialYearId || d.company?.financialYearId || 0;
            this.negativeCash = d.negativeCash || '';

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

            // Populate line items from existing details
            const details: any[] = d.details || [];
            this.lineItems = [];
            this.nextId = 1;
            for (const det of details) {
              const item: LineItem = {
                id: this.nextId++,
                expensesDetailsId: det.expensesDetailsId || 0,
                expenseTypeId: det.expenseTypeId || 0,
                expenseSubTypeId: det.expenseSubTypeId || 0,
                ledgerId: det.ledgerId || 0,
                ledgerName: det.ledgerName || '',
                amount: det.amount || 0,
                narration: det.narration || '',
                expenseSubTypes: []
              };
              // Cascade: populate expenseSubTypes from expenseType
              this.populateCascading(item);
              this.lineItems.push(item);
            }

            if (this.lineItems.length === 0) {
              this.addItem();
            }

            this.calculateTotal();
          } else {
            this.notification.error(res?.message || 'Expense voucher not found.');
            this.router.navigate(['/app/account/expense-voucher']);
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load expense voucher data.');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  private populateCascading(item: LineItem): void {
    const found = this.expenseTypes.find(et => et.expenseTypeID === item.expenseTypeId);
    item.expenseSubTypes = found ? [...found.expenseSubTypes] : [];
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

  // ── Line item actions ──
  addItem(): void {
    this.lineItems.push(this.createEmptyLine());
    this.cdr.detectChanges();
  }

  removeItem(item: LineItem): void {
    if (this.lineItems.length <= 1) {
      this.notification.error('Default row cannot be deleted.');
      return;
    }
    // Track deletion for existing records (matches Blazor deleteNo list)
    if (item.expensesDetailsId > 0) {
      this.deleteList.push({ deleteExpensesDetailsId: item.expensesDetailsId });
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
      expensiveMasterId: this.expensiveMasterId,
      ledgerId: this.paidFromLedgerId,
      voucherNo: this.voucherNo,
      serialNo: this.serialNo,
      date: this.date,
      amount: this.totalAmount,
      narration: this.notes || '',
      voucherTypeId: this.voucherTypeId,
      financialYearId: this.financialYearId,
      listOrder: this.lineItems.map(li => ({
        expensesDetailsId: li.expensesDetailsId,
        ledgerId: li.ledgerId,
        amount: li.amount || 0,
        narration: li.narration || '',
        expenseTypeId: li.expenseTypeId,
        expenseSubTypeId: li.expenseSubTypeId
      })),
      listDelete: this.deleteList.map(d => ({
        deleteExpensesDetailsId: d.deleteExpensesDetailsId
      }))
    };
  }

  saveDraft(): void {
    if (!this.canEdit) { this.notification.error('You don\'t have permission.'); return; }
    if (!this.validate()) return;

    this.isProcessing = true;
    this.calculateTotal();
    const model = this.buildModel();

    this.evService.updateDraft(model).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        if (res?.success) {
          this.notification.success('Draft updated successfully.');
          this.router.navigate(['/app/account/expense-voucher/view', res.data || this.expensiveMasterId]);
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
    if (!this.canEdit) { this.notification.error('You don\'t have permission.'); return; }
    if (!this.validate()) return;

    this.isProcessingApproved = true;
    this.calculateTotal();
    const model = this.buildModel();

    this.evService.updateAndApprove(model).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessingApproved = false;
        if (res?.success) {
          this.notification.success('Approved successfully.');
          this.router.navigate(['/app/account/expense-voucher/view', res.data || this.expensiveMasterId]);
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

  get isDraft(): boolean {
    return (this.status || '').toLowerCase() === 'draft';
  }

  formatAmount(val: number): string {
    return (val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
