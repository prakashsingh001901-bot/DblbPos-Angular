import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TaxPaymentService } from '../../services/tax-payment.service';
import { NotificationService } from '@core/services/notification.service';
import { AuthService } from '@core/authentication/auth.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

/* ── TDS/TCS row from search ── */
interface TdsRow {
  id: number;
  tds_TCSSection: string;
  tds_TCSSectionName: string;
  warehouseName: string;
  warehouseId: number;
  unRecoAmount: number;
  prevRecoAmount: number;
  recoAmount: number;
  paymentAmount: number;
  paymentChargeAmount: number;
  paymentChargeLedgerId: number;
  tds_TCSMasterId: number;
  taxType: string;
  isSelected: boolean;
}

/* ── Advance Tax row from search ── */
interface AdvanceTaxRow {
  advanceTaxLedgerID: number;
  documentType: string;
  type: string;
  partyType: string;
  partyNo: string;
  fromTaxAreaName: string;
  fromTaxRegNo: string;
  toTaxAreaName: string;
  toTaxRegNo: string;
  productName: string;
  voucherNo: string;
  productRate: number;
  isPriceInclusiveTax: boolean;
  hsnCode: string;
  qty: number;
  productGrossAmount: number;
  taxType: string;
  taxComponent: string;
  taxPercent: number;
  taxAmount: number;
  isReco: boolean;
  isRecoToUpdate: boolean;
  monthYear: string;
  orderMasterId: number;
  orderDetailId: number;
  voucherTypeId: number;
  tenantId: string;
  createdBy: string;
  createdDate: string;
  taxCalculateMasterHeaderID: number;
  taxCalculateMasterLineID: number;
  taxDutiesLedgerId: number;
  fromTaxAreaId: number | null;
  toTaxAreaId: number | null;
  isSelected: boolean;
}

/**
 * Tax Payment Page — matches Blazor PaymentPage.razor
 * Two sub-tabs:
 *   1. TDS/TCS Payment — TdsTcsPaymentPage.razor
 *   2. Advance Tax Reconciliation — AdvanceTaxPaymentPage.razor
 */
@Component({
  selector: 'app-tax-payment',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './tax-payment.component.html',
  styleUrls: ['./tax-payment.component.scss']
})
export class TaxPaymentComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  /* ── Top-level tab ── */
  paymentType = '';
  paymentTypeOptions = [
    { value: 'TDS/TCS', label: 'TDS/TCS' },
    { value: 'AdvanceTax', label: 'Advance Tax' }
  ];

  isLoading = true;
  isSaving = false;

  /* ═══════════════════════════════════════════════
     TDS/TCS Payment state
     ═══════════════════════════════════════════════ */
  tdsType = 'TDS';
  tdsTypeOptions: SelectOption[] = [
    { value: 'TDS', label: 'TDS' },
    { value: 'TCS', label: 'TCS' }
  ];
  tdsWarehouseId = 0;
  tdsWarehouseOptions: SelectOption[] = [];
  tdsLedgerId = 0;
  tdsLedgerOptions: SelectOption[] = [];
  tdsFromDate = '';
  tdsToDate = '';
  tdsSection = '';
  tdsCashBankId = 0;
  tdsCashBankOptions: SelectOption[] = [];
  tdsTransactionNo = '';
  tdsTransactionDate = '';
  tdsReferenceNo = '';
  tdsAmount = 0;
  tdsChargeAmount = 0;
  tdsTotalAmount = 0;
  tdsChargeLedgerOptions: SelectOption[] = [];
  tdsRows: TdsRow[] = [];
  tdsDateFormat = '';

  /* ═══════════════════════════════════════════════
     Advance Tax Reconciliation state
     ═══════════════════════════════════════════════ */
  advDocumentType = '';
  advDocTypeOptions: SelectOption[] = [
    { value: '', label: '--Select--' },
    { value: 'Sales', label: 'Sales' },
    { value: 'Purchase', label: 'Purchase' },
    { value: 'Sales Return', label: 'Sales Return' },
    { value: 'Purchase Return', label: 'Purchase Return' },
    { value: 'Transfer In', label: 'Transfer In' },
    { value: 'Transfer Out', label: 'Transfer Out' },
    { value: 'Voucher In', label: 'Voucher In' },
    { value: 'Voucher Out', label: 'Voucher Out' },
    { value: 'Payment', label: 'Payment' }
  ];
  advFromAreaId = 0;
  advToAreaId = 0;
  advTaxAreaOptions: SelectOption[] = [];
  advLedgerId = 0;
  advLedgerOptions: SelectOption[] = [];
  advFromDate = '';
  advToDate = '';
  advReco = '';
  advRecoOptions: SelectOption[] = [
    { value: '', label: '--Select--' },
    { value: 'Yes', label: 'Yes' },
    { value: 'No', label: 'No' }
  ];
  advRows: AdvanceTaxRow[] = [];
  advIsRecoAll = false;
  advIsSelectAll = false;
  advSearching = false;
  advDateFormat = '';

  constructor(
    private taxPaymentService: TaxPaymentService,
    private notify: NotificationService,
    private auth: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const now = new Date();
    const oneMonthAgo = new Date(now);
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);

    this.tdsFromDate = this.toDateStr(oneMonthAgo);
    this.tdsToDate = this.toDateStr(now);
    this.tdsTransactionDate = this.toDateStr(now);

    this.advFromDate = this.toDateStr(oneMonthAgo);
    this.advToDate = this.toDateStr(now);

    this.isLoading = false;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ═══════════════════════════════════════════════
     Top-level tab change
     ═══════════════════════════════════════════════ */
  onPaymentTypeChange(val: string): void {
    this.paymentType = val;
    if (val === 'TDS/TCS') {
      this.loadTdsLookups();
    } else if (val === 'AdvanceTax') {
      this.loadAdvanceTaxLookups();
    }
  }

  /* ═══════════════════════════════════════════════════════════
     TDS/TCS — Load, Search, Save
     ═══════════════════════════════════════════════════════════ */

  private loadTdsLookups(): void {
    if (this.tdsWarehouseOptions.length > 0) return; // already loaded
    this.isLoading = true;
    const email = this.auth.getCurrentUser()?.email ?? '';
    this.taxPaymentService.getTdsTcsLookups(email)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            const d = res.data;
            this.tdsWarehouseOptions = (d.warehouses ?? []).map((w: any) => ({ value: w.warehouseId, label: w.name }));
            this.tdsCashBankOptions = (d.cashOrBank ?? []).map((c: any) => ({ value: c.ledgerId, label: c.ledgerName }));
            this.tdsWarehouseId = d.defaultWarehouseId || 0;
            this.tdsDateFormat = d.company?.dateFormat || '';
            this.loadTdsLedgers();
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load lookups');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  onTdsTypeChange(): void {
    this.loadTdsLedgers();
  }

  private loadTdsLedgers(): void {
    this.taxPaymentService.getTdsTcsLedgers(this.tdsType)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.tdsLedgerOptions = (res.data ?? []).map((l: any) => ({ value: l.ledgerId, label: l.ledgerName }));
            this.tdsLedgerId = 0;
          }
          this.cdr.detectChanges();
        },
        error: () => this.notify.error('Failed to load ledgers')
      });
  }

  tdsSearch(): void {
    if (this.tdsFromDate >= this.tdsToDate) {
      this.notify.error('To date cannot be less than From date');
      return;
    }
    if (this.tdsWarehouseId <= 0) {
      this.notify.error('Select Warehouse');
      return;
    }
    this.isLoading = true;
    const req = {
      fromDate: this.tdsFromDate,
      toDate: this.tdsToDate,
      taxType: this.tdsType,
      partyId: this.tdsLedgerId,
      warehouseId: this.tdsWarehouseId,
      section: this.tdsSection
    };
    this.taxPaymentService.searchTdsTcs(req)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.tdsRows = (res.data ?? []).map((r: any) => ({ ...r, isSelected: false, paymentChargeLedgerId: 0 }));
            this.loadChargeLedgers();
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to search');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  private loadChargeLedgers(): void {
    this.taxPaymentService.getChargeLedgers(this.tdsWarehouseId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.tdsChargeLedgerOptions = (res.data ?? []).map((l: any) => ({ value: l.value, label: l.name }));
          }
          this.cdr.detectChanges();
        }
      });
  }

  onTdsSelectChange(row: TdsRow): void {
    // Only one row can be selected at a time
    for (const r of this.tdsRows) {
      if (r.id !== row.id) r.isSelected = false;
    }
  }

  onTdsPaymentAmountChange(row: TdsRow): void {
    this.tdsAmount = 0;
    this.tdsTotalAmount = 0;
    if (row.paymentAmount > row.recoAmount) {
      this.notify.error('Payment Amount Cannot be greater than Reconciled Amount');
      return;
    }
    if (row.paymentAmount <= 0) {
      this.notify.error('Payment Amount Cannot be less or equal 0');
      return;
    }
    this.tdsAmount = row.paymentAmount;
    this.tdsTotalAmount = this.tdsAmount + this.tdsChargeAmount;
  }

  onTdsChargeAmountChange(row: TdsRow): void {
    this.tdsChargeAmount = 0;
    this.tdsTotalAmount = 0;
    if (row.paymentChargeAmount < 0) {
      this.notify.error('Payment Charge Amount Cannot be less than 0');
      return;
    }
    this.tdsChargeAmount = row.paymentChargeAmount;
    this.tdsTotalAmount = this.tdsAmount + this.tdsChargeAmount;
  }

  tdsSave(): void {
    if (this.tdsCashBankId <= 0) {
      this.notify.error('Choose Bank Account');
      return;
    }
    if (!this.tdsTransactionNo?.trim()) {
      this.notify.error('Enter Transaction No');
      return;
    }
    if (this.tdsTransactionDate > this.toDateStr(new Date())) {
      this.notify.error('Transaction Date cannot be greater than current Date');
      return;
    }
    const selectedRows = this.tdsRows.filter(r => r.isSelected);
    if (selectedRows.length === 0) {
      this.notify.error('No Rows Selected To Update');
      return;
    }
    if (selectedRows.length > 1) {
      this.notify.error('Multiple Rows Selection Not Allowed');
      return;
    }
    const item = selectedRows[0];
    if (item.paymentAmount <= 0) {
      this.notify.error('Payment Amount Cannot be less or equal 0');
      return;
    }
    if (item.paymentAmount > item.recoAmount) {
      this.notify.error('Payment Amount Cannot be greater than Reconciled Amount');
      return;
    }
    if (item.paymentChargeAmount < 0) {
      this.notify.error('Payment Charge Amount Cannot be less than 0');
      return;
    }
    if (item.paymentChargeLedgerId <= 0) {
      this.notify.error('Please Choose Payment Charge Ledger');
      return;
    }
    this.isSaving = true;
    const req = {
      itemId: item.id,
      section: item.tds_TCSSection,
      tdsTcsMasterId: item.tds_TCSMasterId,
      taxType: item.taxType,
      warehouseId: this.tdsWarehouseId,
      paymentAmount: item.paymentAmount,
      paymentChargeAmount: item.paymentChargeAmount,
      paymentChargeLedgerId: item.paymentChargeLedgerId,
      cashBankLedgerId: this.tdsCashBankId,
      transactionDate: this.tdsTransactionDate,
      transactionNo: this.tdsTransactionNo,
      referenceNo: this.tdsReferenceNo
    };
    this.taxPaymentService.saveTdsTcs(req)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.tdsAmount = item.paymentAmount;
            this.tdsChargeAmount = item.paymentChargeAmount;
            this.tdsTotalAmount = this.tdsAmount + this.tdsChargeAmount;
            this.notify.success('Successfully Saved');
            this.tdsSearch();
          } else {
            this.notify.error(res?.message || 'Failed to save');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to save');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  /* ═══════════════════════════════════════════════════════════
     Advance Tax — Load, Search, Save
     ═══════════════════════════════════════════════════════════ */

  private loadAdvanceTaxLookups(): void {
    if (this.advLedgerOptions.length > 0) return; // already loaded
    this.isLoading = true;
    this.taxPaymentService.getAdvanceTaxLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            const d = res.data;
            this.advLedgerOptions = (d.ledgers ?? []).map((l: any) => ({ value: l.ledgerId, label: l.ledgerName }));
            this.advTaxAreaOptions = [
              { value: 0, label: '--Select--' },
              ...(d.taxAreas ?? []).map((t: any) => ({ value: t.id, label: t.taxArea }))
            ];
            this.advDateFormat = d.company?.dateFormat || '';
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load lookups');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  advSearch(): void {
    if (this.advFromDate >= this.advToDate) {
      this.notify.error('To date cannot be less than From date');
      return;
    }
    this.advSearching = true;
    this.advIsRecoAll = false;
    this.advIsSelectAll = false;
    const req = {
      fromDate: this.advFromDate,
      toDate: this.advToDate,
      documentType: this.advDocumentType,
      partyId: this.advLedgerId,
      isRecon: this.advReco,
      fromTaxAreaId: this.advFromAreaId,
      toTaxAreaId: this.advToAreaId
    };
    this.taxPaymentService.searchAdvanceTax(req)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.advRows = (res.data ?? []).map((r: any) => ({
              ...r,
              isSelected: false,
              isRecoToUpdate: r.isRecoToUpdate ?? r.isReco
            }));
          }
          this.advSearching = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to search');
          this.advSearching = false;
          this.cdr.detectChanges();
        }
      });
  }

  /* ── Advance Tax checkbox logic ── */
  onAdvRecoChange(row: AdvanceTaxRow): void {
    if (row.isRecoToUpdate) {
      row.isSelected = true;
    } else {
      row.isSelected = false;
    }
  }

  onAdvSelectChange(row: AdvanceTaxRow): void {
    if (row.isReco) {
      row.isSelected = false;
      this.notify.error('Cannot edit this Recon is Already Done');
    }
  }

  onAdvRecoAllChange(): void {
    if (this.advIsRecoAll) {
      const eligible = this.advRows.filter(r => !r.isReco);
      if (eligible.length > 0) {
        eligible.forEach(r => { r.isRecoToUpdate = true; r.isSelected = true; });
      } else {
        this.advIsRecoAll = false;
        this.advIsSelectAll = false;
        this.notify.error('No Eligible Item found to Select');
        this.advRows.forEach(r => { r.isSelected = false; r.isRecoToUpdate = r.isReco; });
      }
    } else {
      this.advRows.forEach(r => { r.isRecoToUpdate = r.isReco; r.isSelected = false; });
    }
  }

  onAdvSelectAllChange(): void {
    if (this.advIsSelectAll) {
      const eligible = this.advRows.filter(r => !r.isReco);
      if (eligible.length > 0) {
        eligible.forEach(r => { r.isSelected = true; });
      } else {
        this.advIsSelectAll = false;
        this.notify.error('No Eligible Item found to Select');
        this.advRows.forEach(r => { r.isSelected = false; });
      }
    } else {
      this.advRows.forEach(r => { r.isSelected = false; });
    }
  }

  onAdvTaxPercentChange(row: AdvanceTaxRow): void {
    if (row.taxPercent < 0) {
      this.notify.error('TaxPercent Cannot be less than 0%');
      return;
    }
    if (row.taxPercent > 100) {
      this.notify.error('TaxPercent Cannot be greater than 100%');
      return;
    }
    if (!row.isReco) {
      const orderTotal = this.advRows
        .filter(r => r.voucherNo === row.voucherNo && r.voucherTypeId === row.voucherTypeId && r.orderMasterId === row.orderMasterId)
        .reduce((sum, r) => sum + r.taxPercent, 0);
      if (orderTotal < 0) {
        this.notify.error('TaxPercent Cannot be less than 0% for this Invoice');
        return;
      }
      if (orderTotal > 100) {
        this.notify.error('TaxPercent Cannot be greater than 100% for this Invoice');
        return;
      }
      // Recalculate tax amount for UI: taxAmount = productGrossAmount * taxPercent / 100
      row.taxAmount = Math.round((row.productGrossAmount * row.taxPercent) / 100 * 100) / 100;
    }
  }

  advSave(): void {
    // Build the list to update (same logic as Blazor PopulateAdvanceTaxLedgerToUpdate)
    const selectedItems = this.advRows.filter(r => r.isSelected);
    if (selectedItems.length === 0) {
      this.notify.error('No Rows Selected To Update');
      return;
    }

    // Get all rows that share (orderMasterId, voucherTypeId, voucherNo) with any selected item
    const masterKeys = new Set(selectedItems.map(r => `${r.orderMasterId}_${r.voucherTypeId}_${r.voucherNo}`));
    const itemsToUpdate = this.advRows.filter(r => masterKeys.has(`${r.orderMasterId}_${r.voucherTypeId}_${r.voucherNo}`));

    // Validate
    for (const item of itemsToUpdate) {
      if (item.monthYear > this.toDateStr(new Date())) {
        this.notify.error('MonthYear Cannot be Greater than Current Date');
        return;
      }
      if (item.taxPercent < 0) {
        this.notify.error('TaxPercent Cannot be less than 0%');
        return;
      }
      if (item.taxPercent > 100) {
        this.notify.error('TaxPercent Cannot be greater than 100%');
        return;
      }
    }

    this.isSaving = true;
    const req = {
      items: itemsToUpdate.map(r => ({
        advanceTaxLedgerID: r.advanceTaxLedgerID,
        orderMasterId: r.orderMasterId,
        orderDetailId: r.orderDetailId,
        voucherTypeId: r.voucherTypeId,
        voucherNo: r.voucherNo,
        documentType: r.documentType,
        isRecoToUpdate: r.isRecoToUpdate,
        taxPercent: r.taxPercent,
        monthYear: r.monthYear,
        tenantId: r.tenantId,
        createdBy: r.createdBy,
        createdDate: r.createdDate,
        taxCalculateMasterHeaderID: r.taxCalculateMasterHeaderID,
        taxCalculateMasterLineID: r.taxCalculateMasterLineID,
        taxComponent: r.taxComponent,
        taxDutiesLedgerId: r.taxDutiesLedgerId,
        taxType: r.taxType,
        fromTaxRegNo: r.fromTaxRegNo,
        fromTaxAreaName: r.fromTaxAreaName,
        fromTaxAreaId: r.fromTaxAreaId,
        toTaxAreaName: r.toTaxAreaName,
        toTaxAreaId: r.toTaxAreaId,
        toTaxRegNo: r.toTaxRegNo
      }))
    };

    this.taxPaymentService.saveAdvanceTax(req)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.notify.success(res.message || 'Successfully Updated');
            this.advSearch();
          } else {
            this.notify.error(res?.message || 'Failed to save');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to save');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  /* ── Utilities ── */
  today = new Date();

  toDateStr(d: Date): string {
    return d.toISOString().split('T')[0];
  }
}
