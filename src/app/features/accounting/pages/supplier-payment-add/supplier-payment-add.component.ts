import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SupplierPaymentService } from '../../../accounting/services/supplier-payment.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface AllocationItem {
  purchaseMasterId: number;
  voucherNo: string;
  date: string;
  grandTotal: number;
  balanceDue: number;
  receiveAmount: number;
}

interface PaymentTypeItem {
  text: string;
  value: string;
  isMandatory: boolean;
}

/**
 * Supplier Payment Add — matches Blazor SupplierPaymentAddPage.razor
 *
 * Dual mode:
 *   - "add" → new payment, supplier dropdown enabled
 *   - numeric id → from-invoice, supplier disabled, allocations pre-loaded
 *
 * Fields: Payment No (readonly), Paid To (supplier), Paid From (cash/bank),
 *         Date, Amount (readonly), Transaction Type, Transaction No, Transaction Date, Notes
 * Payment Allocations table with editable ReceiveAmount
 * Actions: Cancel, Approved, Draft
 */
@Component({
  selector: 'app-supplier-payment-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './supplier-payment-add.component.html',
  styleUrls: ['./supplier-payment-add.component.scss']
})
export class SupplierPaymentAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  isSaving = false;
  isApproving = false;

  // Route param — "add" or purchaseMasterId
  routeId = '';
  isFromInvoice = false;

  // Form data
  voucherNo = 'DRAFT';
  ledgerId = 0;
  cashBankId = 0;
  paymentDate = '';
  transactionDate = '';
  amount = 0;
  paymentType = '';
  paymentNo = '';
  narration = '';

  // Lookup data
  suppliers: any[] = [];
  cashBankList: any[] = [];
  paymentTypes: PaymentTypeItem[] = [];
  company: any = {};
  invoiceSetting: any = null;

  // Payment allocations
  allocations: AllocationItem[] = [];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private paymentService: SupplierPaymentService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.routeId = this.route.snapshot.paramMap.get('id') || 'add';
    this.isFromInvoice = this.routeId !== 'add' && !isNaN(Number(this.routeId));
    const today = new Date().toISOString().split('T')[0];
    this.paymentDate = today;
    this.transactionDate = today;
    this.loadFormData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormData(): void {
    this.isLoading = true;
    this.paymentService.getFormLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.company = d.company ?? {};
          this.suppliers = d.suppliers ?? [];
          this.cashBankList = d.cashOrBank ?? [];
          this.paymentTypes = d.paymentTypes ?? [];
          this.invoiceSetting = d.invoiceSetting;

          if (this.isFromInvoice) {
            this.loadFromInvoice(Number(this.routeId));
          } else {
            this.isLoading = false;
            this.cdr.detectChanges();
          }
        },
        error: () => {
          this.isLoading = false;
          this.notify.error('Failed to load form data');
          this.cdr.detectChanges();
        }
      });
  }

  private loadFromInvoice(purchaseMasterId: number): void {
    this.paymentService.getPaymentAllocations(purchaseMasterId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const data = res?.data ?? [];
          this.allocations = data.map((x: any) => ({
            purchaseMasterId: x.purchaseMasterId,
            voucherNo: x.voucherNo,
            date: x.date,
            grandTotal: x.grandTotal,
            balanceDue: x.balanceDue,
            receiveAmount: x.receiveAmount ?? 0
          }));
          // Set ledger from first allocation if purchase data available
          if (data.length > 0) {
            // ledgerId is set from the purchase invoice via API
            // In from-invoice mode, we need the supplier ledgerId
            this.paymentService.getById(purchaseMasterId)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (pRes: any) => {
                  const pData = pRes?.data ?? pRes;
                  if (pData?.ledgerId) {
                    this.ledgerId = pData.ledgerId;
                  }
                  this.calculateTotal();
                  this.isLoading = false;
                  this.cdr.detectChanges();
                },
                error: () => {
                  this.calculateTotal();
                  this.isLoading = false;
                  this.cdr.detectChanges();
                }
              });
          } else {
            this.calculateTotal();
            this.isLoading = false;
            this.cdr.detectChanges();
          }
        },
        error: () => {
          this.isLoading = false;
          this.notify.error('Failed to load payment allocations');
          this.cdr.detectChanges();
        }
      });
  }

  onSupplierChange(ledgerId: number): void {
    this.ledgerId = ledgerId;
    if (ledgerId > 0) {
      this.paymentService.getPaymentAllocationsSupplier(ledgerId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            const data = res?.data ?? [];
            this.allocations = data.map((x: any) => ({
              purchaseMasterId: x.purchaseMasterId,
              voucherNo: x.voucherNo,
              date: x.date,
              grandTotal: x.grandTotal,
              balanceDue: x.balanceDue,
              receiveAmount: x.receiveAmount ?? 0
            }));
            this.calculateTotal();
            this.cdr.detectChanges();
          },
          error: () => {
            this.notify.error('Failed to load allocations');
          }
        });
    } else {
      this.allocations = [];
      this.amount = 0;
      this.cdr.detectChanges();
    }
  }

  onReceiveAmountChange(item: AllocationItem): void {
    // If amount exceeds grandTotal, reset to 0
    if (item.receiveAmount > item.grandTotal) {
      item.receiveAmount = 0;
    }
    this.calculateTotal();
  }

  removeAllocation(item: AllocationItem): void {
    this.allocations = this.allocations.filter(a => a.purchaseMasterId !== item.purchaseMasterId);
    this.calculateTotal();
  }

  private calculateTotal(): void {
    this.amount = this.allocations.reduce((sum, a) => sum + (a.receiveAmount || 0), 0);
  }

  private validate(): boolean {
    if (this.ledgerId <= 0) {
      this.notify.error('Please select a supplier');
      return false;
    }
    if (this.cashBankId <= 0) {
      this.notify.error('Please select Cash/Bank');
      return false;
    }
    if (this.voucherNo === '') {
      this.notify.error('Voucher No is required');
      return false;
    }
    if (!this.paymentType) {
      this.notify.error('Please select a Transaction Type');
      return false;
    }
    const selectedType = this.paymentTypes.find(p => p.text === this.paymentType || p.value === this.paymentType);
    if (selectedType?.isMandatory && !this.paymentNo) {
      this.notify.error('Please enter Transaction No');
      return false;
    }
    if (!this.allocations || this.allocations.length === 0) {
      this.notify.error('No payment allocations available');
      return false;
    }
    if (this.amount <= 0) {
      this.notify.error('Payment amount must be greater than zero');
      return false;
    }
    return true;
  }

  private buildPayload(): any {
    const listOrder = this.allocations
      .filter(a => a.receiveAmount > 0)
      .map(a => ({
        ledgerId: this.cashBankId,
        purchaseMasterId: a.purchaseMasterId,
        totalAmount: a.grandTotal,
        receiveAmount: a.receiveAmount,
        dueAmount: 0
      }));

    return {
      ledgerId: this.ledgerId,
      cashBankLedgerId: this.cashBankId,
      date: this.paymentDate,
      amount: this.amount,
      paidAmount: this.amount,
      narration: this.narration || '',
      paymentType: this.paymentType || '',
      paymentNo: this.paymentNo || '',
      paymentDate: this.transactionDate,
      purchaseMasterId: this.isFromInvoice ? Number(this.routeId) : 0,
      listOrder
    };
  }

  async saveDraft(): Promise<void> {
    if (!this.permissions.require('Supplier Payment', 'add')) return;
    if (this.isSaving || this.isApproving) return;
    if (!this.validate()) return;

    // Check payment no exists
    const noExists = await this.checkPaymentNo();
    if (noExists) return;

    this.isSaving = true;
    const payload = this.buildPayload();

    this.paymentService.saveDraft(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success && res.data > 0) {
            this.notify.success('Saved as draft successfully');
            this.router.navigate(['/app/purchases/payments-made/view', res.data]);
          } else {
            this.notify.error(res?.message || 'Transaction failed');
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.isSaving = false;
          const serverMsg = err?.error?.message || err?.message || '';
          this.notify.error(serverMsg || 'Transaction failed');
          this.cdr.detectChanges();
        }
      });
  }

  async saveApproved(): Promise<void> {
    if (!this.permissions.require('Supplier Payment', 'add')) return;
    if (this.isSaving || this.isApproving) return;
    if (!this.validate()) return;

    // Check payment no exists
    const noExists = await this.checkPaymentNo();
    if (noExists) return;

    this.isApproving = true;
    const payload = this.buildPayload();

    this.paymentService.saveAndApprove(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isApproving = false;
          if (res?.success && res.data > 0) {
            this.notify.success('Approved successfully');
            this.router.navigate(['/app/purchases/payments-made/view', res.data]);
          } else {
            this.notify.error(res?.message || 'Transaction failed');
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.isApproving = false;
          const serverMsg = err?.error?.message || err?.message || '';
          this.notify.error(serverMsg || 'Transaction failed');
          this.cdr.detectChanges();
        }
      });
  }

  private checkPaymentNo(): Promise<boolean> {
    return new Promise(resolve => {
      if (!this.paymentNo) {
        resolve(false);
        return;
      }
      this.paymentService.checkPaymentNoExists({
        paymentNo: this.paymentNo,
        paymentType: this.paymentType
      }).pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            const exists = res?.data === true;
            if (exists) {
              this.notify.error('Transaction No already exists. Please enter a different value.');
            }
            resolve(exists);
          },
          error: () => resolve(false)
        });
    });
  }

  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  fmtCurrency(val: number): string {
    return val != null ? val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00';
  }
}
