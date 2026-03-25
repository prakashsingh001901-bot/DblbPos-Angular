import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ReceiveVoucherService } from '../../services/receive-voucher.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

interface LineItem {
  id: number;
  receiptDetailsId: number;
  ledgerId: number;
  ledgerName: string;
  totalAmount: number;
}

/**
 * Receive Voucher Add — matches Blazor ReceiveVoucherAddPage.razor
 *
 * Fields: VoucherNo(readonly DRAFT), LedgerId(CashOrBank), Date
 * Line items: LedgerId + TotalAmount (ledger group 26 — income/revenue)
 * Actions: Save as Draft or Approved
 */
@Component({
  selector: 'app-receive-voucher-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './receive-voucher-add.component.html',
  styleUrls: ['./receive-voucher-add.component.scss']
})
export class ReceiveVoucherAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isProcessing = false;
  isProcessingApproved = false;
  canAdd = false;

  // Master
  voucherNo = 'DRAFT';
  date = new Date().toISOString().substring(0, 10);
  notes = '';
  cashBankLedgerId = 0;
  totalAmount = 0;

  // Lookups
  cashBankOptions: SelectOption[] = [];
  ledgerOptions: SelectOption[] = [];
  allLedgers: any[] = [];
  voucherTypeId = 0;
  financialYearId = 0;

  // Line items
  lineItems: LineItem[] = [];
  nextId = 1;

  trackByLineId(index: number, item: LineItem): number {
    return item.id;
  }

  constructor(
    private rvService: ReceiveVoucherService,
    private notification: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canAdd = this.permission.canAdd('Receive Voucher');
    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormLookups(): void {
    this.rvService.getFormLookups()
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

            this.allLedgers = d.ledgers || [];
            this.ledgerOptions = this.allLedgers.map((l: any) => ({
              value: l.ledgerId,
              label: l.ledgerName,
              code: l.ledgerCode || ''
            }));

            // Add one default empty row (matches Blazor DefaultAddtoList)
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
      receiptDetailsId: 0,
      ledgerId: 0,
      ledgerName: '',
      totalAmount: 0
    };
  }

  // ── Line item actions ──
  addItem(): void {
    this.lineItems.push(this.createEmptyLine());
    this.cdr.detectChanges();
  }

  removeItem(item: LineItem, index: number): void {
    if (index === 0) {
      this.notification.error('Default value cannot be deleted.');
      return;
    }
    this.lineItems = this.lineItems.filter(x => x.id !== item.id);
    this.calculateTotal();
  }

  // ── Ledger change ──
  onLedgerChange(item: LineItem, ledgerId: number): void {
    item.ledgerId = ledgerId;
    const ledger = this.allLedgers.find(l => l.ledgerId === ledgerId);
    item.ledgerName = ledger?.ledgerName || '';
    this.calculateTotal();
  }

  // ── Amount change ──
  onAmountChange(): void {
    this.calculateTotal();
  }

  calculateTotal(): void {
    this.totalAmount = Math.round(
      this.lineItems
        .filter(x => x.ledgerId > 0)
        .reduce((sum, x) => sum + (x.totalAmount || 0), 0) * 100
    ) / 100;
  }

  // ── Save ──
  save(status: 'Draft' | 'Approved'): void {
    if (!this.canAdd) {
      this.notification.error("You don't have permission to add.");
      return;
    }

    const validItems = this.lineItems.filter(x => x.ledgerId > 0);
    if (validItems.length === 0) {
      this.notification.error('Add at least 1 account.');
      return;
    }

    if (this.cashBankLedgerId === 0) {
      this.notification.error('Choose cash/bank account.');
      return;
    }

    this.calculateTotal();

    if (this.totalAmount === 0) {
      this.notification.error('Add at least 1 account.');
      return;
    }

    this.performSave(validItems, status);
  }

  private performSave(items: LineItem[], status: string): void {
    if (status === 'Draft') {
      this.isProcessing = true;
    } else {
      this.isProcessingApproved = true;
    }

    const model = {
      receiptMasterId: 0,
      date: this.date,
      ledgerId: this.cashBankLedgerId,
      amount: this.totalAmount,
      narration: this.notes,
      listOrder: items.map(x => ({
        receiptDetailsId: 0,
        salesMasterId: 0,
        ledgerId: x.ledgerId,
        totalAmount: x.totalAmount || 0,
        receiveAmount: 0,
        dueAmount: 0
      })),
      listDelete: []
    };

    const save$ = status === 'Draft'
      ? this.rvService.saveDraft(model)
      : this.rvService.saveAndApprove(model);

    save$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        this.isProcessingApproved = false;
        if (res?.success) {
          this.notification.success(status === 'Draft' ? 'Saved as draft successfully.' : 'Approved successfully.');
          this.router.navigate(['/app/account/receive-Voucher/view', res.data]);
        } else {
          this.notification.error(res?.message || 'Failed to save.');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isProcessing = false;
        this.isProcessingApproved = false;
        this.notification.error('An error occurred while saving.');
        this.cdr.detectChanges();
      }
    });
  }

  fmtCurrency(val: number): string {
    return (val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
  }
}
