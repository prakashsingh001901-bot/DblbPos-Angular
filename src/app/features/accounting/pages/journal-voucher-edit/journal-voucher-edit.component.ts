import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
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

interface DeleteItem {
  deleteJournalDetailsId: number;
}

@Component({
  selector: 'app-journal-voucher-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './journal-voucher-edit.component.html',
  styleUrls: ['./journal-voucher-edit.component.scss']
})
export class JournalVoucherEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isProcessing = false;
  canEdit = false;

  editId = 0;

  // Master
  journalMasterId = 0;
  voucherNo = 'DRAFT';
  serialNo = '0';
  date = new Date().toISOString().substring(0, 10);
  notes = '';
  status = '';

  // Lookups
  ledgerOptions: SelectOption[] = [];
  allLedgers: any[] = [];
  negativeCash = '';
  voucherTypeId = 0;
  financialYearId = 0;

  // Line items
  lineItems: LineItem[] = [];
  nextId = 1;
  deleteList: DeleteItem[] = [];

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
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canEdit = this.permission.canAdd('Journal Voucher');
    this.editId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.editId > 0) {
      this.loadEditData();
    } else {
      this.router.navigate(['/app/account/voucher']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadEditData(): void {
    this.journalService.getEditData(this.editId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const d = res.data;
            const master = d.master;

            this.journalMasterId = master.journalMasterId;
            this.voucherNo = master.voucherNo || 'DRAFT';
            this.serialNo = master.serialNo || '0';
            this.date = master.date ? new Date(master.date).toISOString().substring(0, 10) : this.date;
            this.notes = master.narration || '';
            this.status = master.status || '';
            this.voucherTypeId = master.voucherTypeId || d.invoiceSetting?.voucherTypeId || 0;
            this.financialYearId = master.financialYearId || d.company?.financialYearId || 0;
            this.negativeCash = d.negativeCash || '';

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
                journalDetailsId: det.journalDetailsId || 0,
                ledgerId: det.ledgerId || 0,
                ledgerName: det.ledgerName || '',
                debit: det.debit || 0,
                credit: det.credit || 0,
                narration: det.narration || ''
              });
            }

            if (this.lineItems.length === 0) {
              // Add two default empty rows
              for (let i = 0; i < 2; i++) {
                this.lineItems.push(this.createEmptyLine());
              }
            }

            this.calculateTotal();
          } else {
            this.notification.error(res?.message || 'Journal voucher not found.');
            this.router.navigate(['/app/account/voucher']);
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load journal voucher data.');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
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
    // Track deletion for existing records (matches Blazor deleteNo list)
    if (item.journalDetailsId > 0) {
      this.deleteList.push({ deleteJournalDetailsId: item.journalDetailsId });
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
  save(targetStatus: 'Draft' | 'Approved'): void {
    if (!this.canEdit) {
      this.notification.error("You don't have permission to edit.");
      return;
    }

    const validItems = this.lineItems.filter(x => x.ledgerId > 0 && (x.debit > 0 || x.credit > 0));
    if (validItems.length === 0) {
      this.notification.error('Add at least one valid entry.');
      return;
    }

    this.calculateTotal();

    if (targetStatus === 'Approved') {
      if (this.totalDebit !== this.totalCredit) {
        this.notification.error('DR amount and CR amount must be equal.');
        return;
      }
      if (this.totalDebit === 0 || this.totalCredit === 0) {
        this.notification.error('Invalid entry.');
        return;
      }
      this.checkNegativeBalanceAndSave(validItems, targetStatus, 0);
    } else {
      this.performSave(validItems, targetStatus);
    }
  }

  private checkNegativeBalanceAndSave(items: LineItem[], targetStatus: string, index: number): void {
    if (index >= items.length) {
      this.performSave(items, targetStatus);
      return;
    }

    const item = items[index];
    if (item.ledgerId <= 0) {
      this.checkNegativeBalanceAndSave(items, targetStatus, index + 1);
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
          this.checkNegativeBalanceAndSave(items, targetStatus, index + 1);
        },
        error: () => {
          this.checkNegativeBalanceAndSave(items, targetStatus, index + 1);
        }
      });
  }

  private performSave(items: LineItem[], targetStatus: string): void {
    this.isProcessing = true;

    const model: any = {
      journalMasterId: this.journalMasterId,
      voucherNo: this.voucherNo,
      serialNo: this.serialNo,
      date: this.date,
      amount: this.totalDebit,
      narration: this.notes,
      voucherTypeId: this.voucherTypeId,
      financialYearId: this.financialYearId,
      listOrder: items.map(x => ({
        journalDetailsId: x.journalDetailsId,
        ledgerId: x.ledgerId,
        debit: x.debit || 0,
        credit: x.credit || 0,
        narration: x.narration || ''
      })),
      listDelete: this.deleteList.map(d => ({
        deleteJournalDetailsId: d.deleteJournalDetailsId
      }))
    };

    let save$;
    if (targetStatus === 'Draft') {
      save$ = this.journalService.updateDraft(model);
    } else {
      save$ = this.journalService.updateAndApprove(model);
    }

    save$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        if (res?.success) {
          this.notification.success(targetStatus === 'Draft' ? 'Draft updated successfully.' : 'Approved successfully.');
          this.router.navigate(['/app/account/voucher/view', res.data || this.journalMasterId]);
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

  get isDraft(): boolean {
    return (this.status || '').toLowerCase() === 'draft';
  }

  fmtCurrency(val: number): string {
    return (val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
  }
}
