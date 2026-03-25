import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SupplierPaymentService } from '../../services/supplier-payment.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface AllocationItem {
  purchaseMasterId: number;
  voucherNo: string;
  date: string;
  grandTotal: number;
  balanceDue: number;
  receiveAmount: number;
}

/**
 * Supplier Advance Payment Allocation — matches Blazor SupplierAdvancePaymentLinkInvoicePage.razor
 *
 * Read-only header (Payment No, Paid To, Paid From, Date, Remaining Amount, Notes)
 * Editable allocation table with This Allocation inputs
 * Only "Approved" button
 */
@Component({
  selector: 'app-supplier-advance-payment-allocation',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './supplier-advance-payment-allocation.component.html',
  styleUrls: ['./supplier-advance-payment-allocation.component.scss']
})
export class SupplierAdvancePaymentAllocationComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  isApproving = false;
  paymentId = 0;

  // Master data (read-only)
  master: any = {};
  suppliers: any[] = [];
  cashBankList: any[] = [];
  remainingAmount = 0;

  // Allocations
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
    this.paymentId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.paymentId > 0) {
      this.loadData();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadData(): void {
    this.isLoading = true;
    this.paymentService.getAdvanceAllocationData(this.paymentId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.master = d.master ?? {};
          this.suppliers = d.suppliers ?? [];
          this.cashBankList = d.cashOrBank ?? [];
          this.remainingAmount = d.master?.remainingAmount ?? 0;
          this.allocations = (d.allocations ?? []).map((x: any) => ({
            purchaseMasterId: x.purchaseMasterId,
            voucherNo: x.voucherNo,
            date: x.date,
            grandTotal: x.grandTotal,
            balanceDue: x.balanceDue,
            receiveAmount: x.receiveAmount ?? 0
          }));
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          this.notify.error('Failed to load allocation data');
          this.cdr.detectChanges();
        }
      });
  }

  onReceiveAmountChange(item: AllocationItem): void {
    if (item.receiveAmount > item.grandTotal) {
      item.receiveAmount = 0;
    }
  }

  removeAllocation(item: AllocationItem): void {
    this.allocations = this.allocations.filter(a => a.purchaseMasterId !== item.purchaseMasterId);
  }

  get totalAllocated(): number {
    return this.allocations.reduce((sum, a) => sum + (a.receiveAmount || 0), 0);
  }

  fmtCurrency(val: number): string {
    return (val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
  }

  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  private validate(): boolean {
    const hasNegative = this.allocations.some(a => a.receiveAmount < 0);
    if (hasNegative) {
      this.notify.error('Amount allocation cannot be less than 0');
      return false;
    }
    if (this.totalAllocated > this.remainingAmount) {
      this.notify.error('Amount allocation exceeds Total Amount');
      return false;
    }
    if (this.allocations.length === 0) {
      this.notify.error('No allocations available');
      return false;
    }
    if (this.master.ledgerId <= 0) {
      this.notify.error('Invalid supplier');
      return false;
    }
    if (this.master.cashBankLedgerId <= 0) {
      this.notify.error('Invalid Cash/Bank');
      return false;
    }
    return true;
  }

  saveApproved(): void {
    if (!this.permissions.require('Supplier Advance Payment', 'edit')) return;
    if (this.isApproving) return;
    if (!this.validate()) return;

    this.isApproving = true;

    const listOrder = this.allocations
      .filter(a => a.receiveAmount > 0)
      .map(a => ({
        ledgerId: this.master.cashBankLedgerId,
        purchaseMasterId: a.purchaseMasterId,
        totalAmount: a.grandTotal,
        receiveAmount: a.receiveAmount,
        dueAmount: 0
      }));

    const payload = {
      paymentMasterId: this.paymentId,
      listOrder
    };

    this.paymentService.saveAdvanceLinkInvoices(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isApproving = false;
          if (res?.success && res.data > 0) {
            this.notify.success('Allocation saved successfully');
            this.router.navigate(['/app/purchases/advance-payments-made/view', res.data]);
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
}
