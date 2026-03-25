import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { JournalVoucherService } from '../../services/journal-voucher.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

interface LineItem {
  id: number;
  journalDetailsId: number;
  ledgerId: number;
  ledgerName: string;
  debit: number;
  credit: number;
  narration: string;
}

@Component({
  selector: 'app-journal-voucher-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './journal-voucher-add.component.html',
  styleUrls: ['./journal-voucher-add.component.scss']
})
export class JournalVoucherAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isProcessing = false;
  canAdd = false;

  // Master
  voucherNo = 'DRAFT';
  date = new Date().toISOString().substring(0, 10);
  notes = '';

  // Lookups
  ledgerOptions: SelectOption[] = [];
  allLedgers: any[] = [];
  negativeCash = '';
  voucherTypeId = 0;
  financialYearId = 0;

  // Line items
  lineItems: LineItem[] = [];
  nextId = 1;

  // Totals
  totalDebit = 0;
  totalCredit = 0;
  totalDifference = 0;

  trackByLineId(index: number, item: LineItem): number {
    return item.id;
  }

  constructor(
    private journalService: JournalVoucherService,
    private notification: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canAdd = this.permission.canAdd('Journal Voucher');
    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormLookups(): void {
    this.journalService.getFormLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const d = res.data;
            this.financialYearId = d.company?.financialYearId || 0;
            this.voucherTypeId = d.invoiceSetting?.voucherTypeId || 0;
            this.negativeCash = d.negativeCash || '';
            this.allLedgers = d.ledgers || [];
            this.ledgerOptions = this.allLedgers.map((l: any) => ({
              value: l.ledgerId,
              label: l.ledgerName,
              code: l.ledgerCode || ''
            }));
            // Add two default empty rows (matches Blazor DefaultAddtoList)
            this.addDefaultRows();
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

  private addDefaultRows(): void {
    for (let i = 0; i < 2; i++) {
      this.lineItems.push(this.createEmptyLine());
    }
  }

  private createEmptyLine(): LineItem {
    return {
      id: this.nextId++,
      journalDetailsId: 0,
      ledgerId: 0,
      ledgerName: '',
      debit: 0,
      credit: 0,
      narration: ''
    };
  }

  // ── Line item actions ──
  addItem(): void {
    this.lineItems.push(this.createEmptyLine());
    this.cdr.detectChanges();
  }

  removeItem(item: LineItem): void {
    if (this.lineItems.length <= 1) {
      this.notification.error('At least one row is required.');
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
  }

  // ── Amount change ──
  onDebitChange(item: LineItem): void {
    if (item.debit > 0) {
      item.credit = 0;
    }
    this.calculateTotal();
  }

  onCreditChange(item: LineItem): void {
    if (item.credit > 0) {
      item.debit = 0;
    }
    this.calculateTotal();
  }

  calculateTotal(): void {
    this.totalDebit = Math.round(this.lineItems.reduce((sum, x) => sum + (x.debit || 0), 0) * 100) / 100;
    this.totalCredit = Math.round(this.lineItems.reduce((sum, x) => sum + (x.credit || 0), 0) * 100) / 100;
    this.totalDifference = Math.round((this.totalDebit - this.totalCredit) * 100) / 100;
  }

  // ── Save ──
  save(status: 'Draft' | 'Approved'): void {
    if (!this.canAdd) {
      this.notification.error("You don't have permission to add.");
      return;
    }

    const validItems = this.lineItems.filter(x => x.ledgerId > 0 && (x.debit > 0 || x.credit > 0));
    if (validItems.length === 0) {
      this.notification.error('Add at least one valid entry.');
      return;
    }

    this.calculateTotal();

    if (status === 'Approved') {
      if (this.totalDebit !== this.totalCredit) {
        this.notification.error('DR amount and CR amount must be equal.');
        return;
      }
      if (this.totalDebit === 0 || this.totalCredit === 0) {
        this.notification.error('Invalid entry.');
        return;
      }
      // Negative balance check
      this.checkNegativeBalanceAndSave(validItems, status, 0);
    } else {
      this.performSave(validItems, status);
    }
  }

  private checkNegativeBalanceAndSave(items: LineItem[], status: string, index: number): void {
    if (index >= items.length) {
      this.performSave(items, status);
      return;
    }

    const item = items[index];
    if (item.ledgerId <= 0) {
      this.checkNegativeBalanceAndSave(items, status, index + 1);
      return;
    }

    this.journalService.checkBalance(item.ledgerId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: async (res) => {
          if (res?.success) {
            const balance = res.data || 0;
            const calcAmount = balance - (item.debit - item.credit);
            if (calcAmount < 0) {
              if (this.negativeCash === 'Reject') {
                this.notification.error(`Negative balance not allowed for ${item.ledgerName}.`);
                return;
              } else if (this.negativeCash === 'Warn') {
                const confirmed = await this.notification.confirm(
                  `${item.ledgerName} will have a negative balance. Continue?`,
                  { title: 'Negative Balance Warning', confirmText: 'OK', cancelText: 'Cancel', type: 'warning' }
                );
                if (!confirmed) {
                  return;
                }
              }
            }
          }
          this.checkNegativeBalanceAndSave(items, status, index + 1);
        },
        error: () => {
          this.checkNegativeBalanceAndSave(items, status, index + 1);
        }
      });
  }

  private performSave(items: LineItem[], status: string): void {
    this.isProcessing = true;

    const model = {
      journalMasterId: 0,
      date: this.date,
      amount: this.totalDebit,
      narration: this.notes,
      listOrder: items.map(x => ({
        journalDetailsId: 0,
        ledgerId: x.ledgerId,
        debit: x.debit || 0,
        credit: x.credit || 0,
        narration: x.narration || ''
      })),
      listDelete: []
    };

    const save$ = status === 'Draft'
      ? this.journalService.saveDraft(model)
      : this.journalService.saveAndApprove(model);

    save$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        if (res?.success) {
          this.notification.success(status === 'Draft' ? 'Saved as draft successfully.' : 'Approved successfully.');
          this.router.navigate(['/app/account/voucher/view', res.data]);
        } else {
          this.notification.error(res?.message || 'Failed to save.');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isProcessing = false;
        this.notification.error('An error occurred while saving.');
        this.cdr.detectChanges();
      }
    });
  }

  fmtCurrency(val: number): string {
    return (val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
  }
}
