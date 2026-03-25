import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PaymentVoucherService } from '../../services/payment-voucher.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

interface LineItem {
  id: number;
  paymentDetailsId: number;
  ledgerId: number;
  ledgerName: string;
  totalAmount: number;
}

interface DeleteItem {
  deletePaymentDetailsId: number;
}

@Component({
  selector: 'app-payment-voucher-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './payment-voucher-edit.component.html',
  styleUrls: ['./payment-voucher-edit.component.scss']
})
export class PaymentVoucherEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isProcessing = false;
  isProcessingApproved = false;
  canEdit = false;

  editId = 0;

  // Master
  paymentMasterId = 0;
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
    private pvService: PaymentVoucherService,
    private notification: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canEdit = this.permission.canAdd('Payment Voucher');
    this.editId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.editId > 0) {
      this.loadEditData();
    } else {
      this.router.navigate(['/app/account/payment-voucher']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadEditData(): void {
    this.pvService.getEditData(this.editId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const d = res.data;
            const master = d.master;

            this.paymentMasterId = master.paymentMasterId;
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
                paymentDetailsId: det.paymentDetailsId || 0,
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
            this.notification.error(res?.message || 'Payment voucher not found.');
            this.router.navigate(['/app/account/payment-voucher']);
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load payment voucher data.');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  private createEmptyLine(): LineItem {
    return {
      id: this.nextId++,
      paymentDetailsId: 0,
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
    if (item.paymentDetailsId > 0) {
      this.deleteList.push({ deletePaymentDetailsId: item.paymentDetailsId });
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
      paymentMasterId: this.paymentMasterId,
      voucherNo: this.voucherNo,
      serialNo: this.serialNo,
      date: this.date,
      ledgerId: this.cashBankLedgerId,
      amount: this.totalAmount,
      narration: this.notes,
      listOrder: items.map(x => ({
        paymentDetailsId: x.paymentDetailsId || 0,
        purchaseMasterId: 0,
        ledgerId: x.ledgerId,
        totalAmount: x.totalAmount || 0,
        receiveAmount: 0,
        dueAmount: 0
      })),
      listDelete: this.deleteList.map(d => ({
        paymentDetailsId: d.deletePaymentDetailsId
      }))
    };

    const save$ = targetStatus === 'Draft'
      ? this.pvService.updateDraft(model)
      : this.pvService.updateAndApprove(model);

    save$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        this.isProcessingApproved = false;
        if (res?.success) {
          this.notification.success(targetStatus === 'Draft' ? 'Draft updated successfully.' : 'Approved successfully.');
          this.router.navigate(['/app/account/payment-voucher/view', res.data || this.paymentMasterId]);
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
