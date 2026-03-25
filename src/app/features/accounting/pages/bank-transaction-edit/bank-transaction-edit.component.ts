import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { BankTransactionService } from '../../services/bank-transaction.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

/**
 * Bank Transaction Edit — matches Blazor BankTransactionEdit.razor
 *
 * Same form as Add, pre-populated from GetbyId.
 * Save calls Update (server deletes old LedgerPostings and re-creates).
 */
@Component({
  selector: 'app-bank-transaction-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './bank-transaction-edit.component.html',
  styleUrls: ['./bank-transaction-edit.component.scss']
})
export class BankTransactionEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isProcessing = false;
  canEdit = false;

  editId = 0;

  // Form fields
  voucherNo = '';
  fromAccountId = 0;
  toAccountId = 0;
  date = new Date().toISOString().substring(0, 10);
  amount: number = 0;
  narration = '';

  // Lookups
  cashBankOptions: SelectOption[] = [];

  constructor(
    private btService: BankTransactionService,
    private notification: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canEdit = this.permission.canEdit('Bank Transaction');
    this.editId = Number(this.route.snapshot.paramMap.get('id')) || 0;
    if (this.editId === 0) {
      this.notification.error('Invalid transaction ID');
      this.router.navigate(['/app/bank/transaction']);
      return;
    }
    this.loadEditData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadEditData(): void {
    this.btService.getEditData(this.editId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const d = res.data;
            const m = d.master;

            this.voucherNo = m.voucherNo || '';
            this.fromAccountId = m.fromAccountId || 0;
            this.toAccountId = m.toAccountId || 0;
            this.amount = m.amount || 0;
            this.narration = m.narration || '';

            // Normalize date
            if (m.date) {
              const dt = new Date(m.date);
              if (!isNaN(dt.getTime())) {
                this.date = dt.toISOString().substring(0, 10);
              }
            }

            this.cashBankOptions = (d.cashOrBank || []).map((c: any) => ({
              value: c.ledgerId,
              label: c.ledgerName
            }));
          } else {
            this.notification.error(res?.message ?? 'Failed to load transaction');
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load transaction data');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  save(): void {
    if (!this.canEdit) {
      this.notification.error('You do not have permission to edit Bank Transaction');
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

    this.btService.update(this.editId, model)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isProcessing = false;
          if (res?.success) {
            this.notification.success('Bank transaction updated successfully');
            this.router.navigate(['/app/bank/transaction']);
          } else {
            this.notification.error(res?.message ?? 'Failed to update');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isProcessing = false;
          this.notification.error('An error occurred while updating');
          this.cdr.detectChanges();
        }
      });
  }
}
