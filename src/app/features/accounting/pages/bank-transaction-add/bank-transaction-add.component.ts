import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { BankTransactionService } from '../../services/bank-transaction.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

/**
 * Bank Transaction Add — matches Blazor BankTransactionAdd.razor
 *
 * Fields: FromAccount (CashOrBank), ToAccount (CashOrBank), Date, Amount, Narration
 * VoucherNo is auto-generated server-side from InvoiceSetting prefix + serialNo + suffix
 */
@Component({
  selector: 'app-bank-transaction-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './bank-transaction-add.component.html',
  styleUrls: ['./bank-transaction-add.component.scss']
})
export class BankTransactionAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isProcessing = false;
  canAdd = false;

  // Form fields
  fromAccountId = 0;
  toAccountId = 0;
  date = new Date().toISOString().substring(0, 10);
  amount: number = 0;
  narration = '';

  // Lookups
  cashBankOptions: SelectOption[] = [];
  voucherTypeId = 0;
  financialYearId = 0;

  constructor(
    private btService: BankTransactionService,
    private notification: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canAdd = this.permission.canAdd('Bank Transaction');
    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormLookups(): void {
    this.btService.getFormLookups()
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
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load form data');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  save(): void {
    if (!this.canAdd) {
      this.notification.error('You do not have permission to add Bank Transaction');
      return;
    }

    if (this.fromAccountId === 0) {
      this.notification.error('Please select From Account');
      return;
    }
    if (this.toAccountId === 0) {
      this.notification.error('Please select To Account');
      return;
    }
    if (this.fromAccountId === this.toAccountId) {
      this.notification.error('From Account and To Account cannot be the same');
      return;
    }
    if (!this.amount || this.amount <= 0) {
      this.notification.error('Amount must be greater than zero');
      return;
    }

    this.isProcessing = true;
    const model = {
      fromAccountId: this.fromAccountId,
      toAccountId: this.toAccountId,
      date: this.date,
      amount: this.amount,
      narration: this.narration
    };

    this.btService.save(model)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isProcessing = false;
          if (res?.success) {
            this.notification.success('Bank transaction saved successfully');
            this.router.navigate(['/app/bank/transaction']);
          } else {
            this.notification.error(res?.message ?? 'Failed to save');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isProcessing = false;
          this.notification.error('An error occurred while saving');
          this.cdr.detectChanges();
        }
      });
  }
}
