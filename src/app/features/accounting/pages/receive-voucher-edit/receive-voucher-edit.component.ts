import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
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

interface DeleteItem {
  deleteReceiptDetailsId: number;
}

/**
 * Receive Voucher Edit — matches Blazor ReceiveVoucherEditPage.razor
 *
 * Loads existing data, tracks deletions via deleteList, status-conditional buttons.
 * Draft → Approved + Save buttons; Approved → only Approved button.
 */
@Component({
  selector: 'app-receive-voucher-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './receive-voucher-edit.component.html',
  styleUrls: ['./receive-voucher-edit.component.scss']
})
export class ReceiveVoucherEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isProcessing = false;
  isProcessingApproved = false;
  canEdit = false;

  editId = 0;

  // Master
  receiptMasterId = 0;
  voucherNo = 'DRAFT';
  serialNo = '0';
  date = new Date().toISOString().substring(0, 10);
  notes = '';
  status = '';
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
  deleteList: DeleteItem[] = [];

  trackByLineId(index: number, item: LineItem): number {
    return item.id;
  }

  get isDraft(): boolean {
    return (this.status ?? '').toLowerCase() === 'draft';
  }

  constructor(
    private rvService: ReceiveVoucherService,
    private notification: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canEdit = this.permission.canAdd('Receive Voucher');
    this.editId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.editId > 0) {
      this.loadEditData();
    } else {
      this.router.navigate(['/app/account/receive-Voucher']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadEditData(): void {
    this.rvService.getEditData(this.editId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const d = res.data;
            const master = d.master;

            this.receiptMasterId = master.receiptMasterId;
            this.voucherNo = master.voucherNo || 'DRAFT';
            this.serialNo = master.serialNo || '0';
            this.date = master.date ? new Date(master.date).toISOString().substring(0, 10) : this.date;
            this.notes = master.narration || '';
            this.status = master.status || '';
            this.cashBankLedgerId = master.ledgerId || 0;
            this.voucherTypeId = master.voucherTypeId || d.invoiceSetting?.voucherTypeId || 0;
            this.financialYearId = master.financialYearId || d.company?.financialYearId || 0;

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

            // Populate line items from existing details
            const details: any[] = d.details || [];
            this.lineItems = [];
            this.nextId = 1;
            for (const det of details) {
              this.lineItems.push({
                id: this.nextId++,
                receiptDetailsId: det.receiptDetailsId || 0,
                ledgerId: det.ledgerId || 0,
                ledgerName: det.ledgerName || '',
                totalAmount: det.totalAmount || 0
              });
            }

            if (this.lineItems.length === 0) {
              this.lineItems.push(this.createEmptyLine());
            }

            this.calculateTotal();
          } else {
            this.notification.error(res?.message || 'Receive voucher not found.');
            this.router.navigate(['/app/account/receive-Voucher']);
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load receive voucher data.');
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
    // Track deletion for existing records (matches Blazor deleteNo list)
    if (item.receiptDetailsId > 0) {
      this.deleteList.push({ deleteReceiptDetailsId: item.receiptDetailsId });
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
  save(targetStatus: 'Draft' | 'Approved'): void {
    if (!this.canEdit) {
      this.notification.error("You don't have permission to edit.");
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

    this.performSave(validItems, targetStatus);
  }

  private performSave(items: LineItem[], targetStatus: string): void {
    if (targetStatus === 'Draft') {
      this.isProcessing = true;
    } else {
      this.isProcessingApproved = true;
    }

    const model: any = {
      receiptMasterId: this.receiptMasterId,
      voucherNo: this.voucherNo,
      serialNo: this.serialNo,
      date: this.date,
      ledgerId: this.cashBankLedgerId,
      amount: this.totalAmount,
      narration: this.notes,
      listOrder: items.map(x => ({
        receiptDetailsId: x.receiptDetailsId || 0,
        salesMasterId: 0,
        ledgerId: x.ledgerId,
        totalAmount: x.totalAmount || 0,
        receiveAmount: 0,
        dueAmount: 0
      })),
      listDelete: this.deleteList.map(d => ({
        receiptDetailsId: d.deleteReceiptDetailsId
      }))
    };

    const save$ = targetStatus === 'Draft'
      ? this.rvService.updateDraft(model)
      : this.rvService.updateAndApprove(model);

    save$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        this.isProcessingApproved = false;
        if (res?.success) {
          this.notification.success(targetStatus === 'Draft' ? 'Draft updated successfully.' : 'Approved successfully.');
          this.router.navigate(['/app/account/receive-Voucher/view', res.data || this.receiptMasterId]);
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
