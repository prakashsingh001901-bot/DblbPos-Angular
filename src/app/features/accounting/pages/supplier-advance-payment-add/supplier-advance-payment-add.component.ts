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

interface PaymentTypeItem {
  text: string;
  value: string;
  isMandatory: boolean;
}

interface TdsMaster {
  id: number;
  name: string;
  ratePercent: number;
  surchargePercent: number;
  secondaryAndHigherEducationCessPercent: number;
}

/**
 * Supplier Advance Payment Add — matches Blazor SupplierAdvancePaymentAddPage.razor
 *
 * Fields: Payment No (readonly DRAFT), Paid To, Paid From, Date, Total Amount,
 *         [conditional TDS: Section, TDS%, TDS Amount], Amount (without TDS),
 *         Transaction Type, Transaction No, Transaction Date, Notes
 * Only "Approved" button (no Draft button unlike regular Supplier Payment)
 */
@Component({
  selector: 'app-supplier-advance-payment-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './supplier-advance-payment-add.component.html',
  styleUrls: ['./supplier-advance-payment-add.component.scss']
})
export class SupplierAdvancePaymentAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  isApproving = false;

  // Form data
  voucherNo = 'DRAFT';
  ledgerId = 0;
  cashBankId = 0;
  paymentDate = '';
  transactionDate = '';
  totalAmount = 0;
  amountWithoutTds = 0;
  totalTdsAmount = 0;
  paymentType = '';
  paymentNo = '';
  narration = '';

  // TDS fields
  tdsLiable = false;
  tdsMasterId = 0;
  decTcsPercent = 0;

  // Lookup data
  suppliers: any[] = [];
  cashBankList: any[] = [];
  paymentTypes: PaymentTypeItem[] = [];
  tdsMasters: TdsMaster[] = [];
  company: any = {};
  noofDecimal = 2;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private paymentService: SupplierPaymentService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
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
    this.paymentService.getAdvanceFormLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.company = d.company ?? {};
          this.noofDecimal = d.company?.noofDecimal ?? 2;
          this.suppliers = d.suppliers ?? [];
          this.cashBankList = d.cashOrBank ?? [];
          this.paymentTypes = d.paymentTypes ?? [];
          this.tdsMasters = d.tdsMasters ?? [];
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          this.notify.error('Failed to load form data');
          this.cdr.detectChanges();
        }
      });
  }

  onSupplierChange(ledgerId: number): void {
    this.ledgerId = ledgerId;
    if (ledgerId > 0) {
      const selectedLedger = this.suppliers.find(
        (s: any) => s.ledgerId === ledgerId && s.tdsLiable === true
      );
      if (selectedLedger) {
        this.tdsLiable = true;
        this.tdsMasterId = selectedLedger.tdsMasterID ?? 0;
      } else {
        this.tdsLiable = false;
        this.totalTdsAmount = 0;
        this.tdsMasterId = 0;
      }
    } else {
      this.tdsMasterId = 0;
      this.totalTdsAmount = 0;
      this.tdsLiable = false;
    }
    this.calculateAmountAndTds();
    this.cdr.detectChanges();
  }

  onSectionChanged(): void {
    this.calculateAmountAndTds();
    this.cdr.detectChanges();
  }

  onTotalAmountChange(): void {
    this.calculateAmountAndTds();
    this.cdr.detectChanges();
  }

  calculateAmountAndTds(): void {
    const selectedTds = this.tdsMasters.find(t => t.id === this.tdsMasterId);
    if (selectedTds) {
      this.decTcsPercent = selectedTds.ratePercent + selectedTds.surchargePercent + selectedTds.secondaryAndHigherEducationCessPercent;
      const divisor = 1 + (this.decTcsPercent / 100);
      const baseAmount = this.totalAmount / divisor;
      const tdsAmount = this.totalAmount - baseAmount;
      this.amountWithoutTds = parseFloat(baseAmount.toFixed(this.noofDecimal));
      this.totalTdsAmount = parseFloat(tdsAmount.toFixed(this.noofDecimal));
    } else {
      this.decTcsPercent = 0;
      this.amountWithoutTds = this.totalAmount;
      this.totalTdsAmount = 0;
    }
  }

  fmtCurrency(val: number): string {
    return (val ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 });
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
    if (!this.paymentType) {
      this.notify.error('Please select a Transaction Type');
      return false;
    }
    const selectedType = this.paymentTypes.find(p => p.text === this.paymentType || p.value === this.paymentType);
    if (selectedType?.isMandatory && !this.paymentNo) {
      this.notify.error('Please enter Transaction No');
      return false;
    }
    const sum = this.amountWithoutTds + this.totalTdsAmount;
    if (sum > this.totalAmount) {
      this.notify.error('Sum of amount and TDS exceed Total Amount');
      return false;
    }
    if (this.tdsLiable && this.amountWithoutTds <= 0 && this.totalTdsAmount <= 0) {
      this.notify.error('Either Amount or TDS Amount must be greater than 0 when TDS is applicable');
      return false;
    }
    if (!this.tdsLiable && this.amountWithoutTds <= 0) {
      this.notify.error('Amount must be greater than 0');
      return false;
    }
    if (this.tdsLiable && this.tdsMasterId <= 0) {
      this.notify.error('Please select a Section');
      return false;
    }
    return true;
  }

  private buildPayload(): any {
    return {
      ledgerId: this.ledgerId,
      cashBankLedgerId: this.cashBankId,
      date: this.paymentDate,
      totalAmount: this.totalAmount,
      amountWithoutTds: this.amountWithoutTds,
      totalTdsAmount: this.totalTdsAmount,
      narration: this.narration || '',
      paymentType: this.paymentType || '',
      paymentNo: this.paymentNo || '',
      paymentDate: this.transactionDate,
      advancePaymentTdsMasterid: this.tdsMasterId,
      tdsLiable: this.tdsLiable
    };
  }

  async saveApproved(): Promise<void> {
    if (!this.permissions.require('Supplier Advance Payment', 'add')) return;
    if (this.isApproving) return;
    if (!this.validate()) return;

    const noExists = await this.checkPaymentNo();
    if (noExists) return;

    this.isApproving = true;
    const payload = this.buildPayload();

    this.paymentService.saveAdvanceApproved(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isApproving = false;
          if (res?.success && res.data > 0) {
            this.notify.success('Approved successfully');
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
              this.notify.error('Payment No already exists, please enter a different value');
            }
            resolve(exists);
          },
          error: () => resolve(false)
        });
    });
  }
}
