import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { TaxReconciliationService } from '../../services/tax-reconciliation.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

/* ── TDS/TCS master option ── */
interface TdsMasterOption {
  id: number;
  name: string;
  sectionCode: string;
  ratePercent: number;
  surchargePercent: number;
  cessPercent: number;
}

/* ── TDS/TCS Reconciliation row ── */
interface TdsRecoRow {
  id: number;
  partyName: string;
  panNumber: string;
  postingDate: string;
  invoiceNumber: string;
  documentType: string;
  tds_TCSMasterId: number;
  tds_TCSSection: string;
  tds_TCSRatePercent: number;
  tds_TCSAmount: number;
  tds_TCSSurchargePercent: number;
  tds_TCSSurchargeAmount: number;
  tds_TCSCessPercent: number;
  tds_TCSCessAmount: number;
  tds_TCSAmountIncludingSurchargeCess: number;
  totalAmountAfterTDS_TCSDeduction: number;
  totalAmount: number;
  isReco: boolean;
  monthYear: string;
  masterId: number;
  detailId: number;
  voucherTypeId: number;
  taxType: string;
  netAmount: number;
  taxAmount: number;
  detailNetAmount: number;
  detailTaxAmount: number;
  isRecoToUpdate: boolean;
  isSelected: boolean;
}

/* ── Advance Tax Reconciliation row ── */
interface AdvanceTaxRecoRow {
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
  fromTaxRegNoVal: string;
  fromTaxAreaNameVal: string;
  toTaxAreaNameVal: string;
  toTaxRegNoVal: string;
  isRecoToUpdate: boolean;
  isSelected: boolean;
}

/**
 * Tax Reconciliation Page — matches Blazor ReconciliationPage.razor
 * Two sub-tabs:
 *   1. TDS/TCS Reconciliation — TdsTcsReconciliationPage.razor
 *   2. Advance Tax Reconciliation — AdvanceTaxReconciliationPage.razor
 */
@Component({
  selector: 'app-tax-reconciliation',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './tax-reconciliation.component.html',
  styleUrls: ['./tax-reconciliation.component.scss']
})
export class TaxReconciliationComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  /* ── Top-level tab ── */
  reconciliationType = '';
  reconTypeOptions: SelectOption[] = [
    { value: 'TDS/TCS', label: 'TDS/TCS' },
    { value: 'AdvanceTax', label: 'Advance Tax' }
  ];

  isLoading = true;
  isSaving = false;

  /* ═══════════════════════════════════════════════
     TDS/TCS Reconciliation state
     ═══════════════════════════════════════════════ */
  tdsType = 'TDS';
  tdsTypeOptions: SelectOption[] = [
    { value: 'TDS', label: 'TDS' },
    { value: 'TCS', label: 'TCS' }
  ];
  tdsLedgerId = 0;
  tdsLedgerOptions: SelectOption[] = [];
  tdsFromDate = '';
  tdsToDate = '';
  tdsReco = '';
  tdsRecoOptions: SelectOption[] = [
    { value: '', label: '--Select--' },
    { value: 'Yes', label: 'Yes' },
    { value: 'No', label: 'No' }
  ];
  tdsRows: TdsRecoRow[] = [];
  tdsMasters: TdsMasterOption[] = [];
  tdsSectionOptions: SelectOption[] = [];
  tdsIsRecoAll = false;
  tdsIsSelectAll = false;
  tdsSearching = false;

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
  advRows: AdvanceTaxRecoRow[] = [];
  advIsRecoAll = false;
  advIsSelectAll = false;
  advSearching = false;

  constructor(
    private recoService: TaxReconciliationService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const now = new Date();
    const oneMonthAgo = new Date(now);
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);

    this.tdsFromDate = this.toDateStr(oneMonthAgo);
    this.tdsToDate = this.toDateStr(now);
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
  onReconTypeChange(val: string): void {
    this.reconciliationType = val;
    if (val === 'TDS/TCS') {
      this.loadTdsRecoLookups();
    } else if (val === 'AdvanceTax') {
      this.loadAdvanceTaxRecoLookups();
    }
  }

  /* ═══════════════════════════════════════════════════════════
     TDS/TCS Reconciliation — Load, Search, Save
     ═══════════════════════════════════════════════════════════ */

  private loadTdsRecoLookups(): void {
    if (this.tdsMasters.length > 0) return;
    this.isLoading = true;
    this.recoService.getTdsTcsRecoLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            const d = res.data;
            this.tdsMasters = (d.tdsMasters ?? []).map((m: any) => ({
              id: m.id,
              name: m.name,
              sectionCode: m.sectionCode,
              ratePercent: m.ratePercent,
              surchargePercent: m.surchargePercent,
              cessPercent: m.cessPercent
            }));
            this.tdsSectionOptions = this.tdsMasters.map(m => ({
              value: m.id,
              label: m.sectionCode
            }));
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
    this.recoService.getTdsTcsRecoLedgers(this.tdsType)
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
    this.tdsSearching = true;
    this.tdsIsRecoAll = false;
    this.tdsIsSelectAll = false;
    const req = {
      fromDate: this.tdsFromDate,
      toDate: this.tdsToDate,
      taxType: this.tdsType,
      partyId: this.tdsLedgerId,
      reco: this.tdsReco
    };
    this.recoService.searchTdsTcsReco(req)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.tdsRows = (res.data ?? []).map((r: any) => ({
              ...r,
              isRecoToUpdate: r.isReco ?? false,
              isSelected: false,
              monthYear: r.monthYear ?? this.toDateStr(new Date())
            }));
          }
          this.tdsSearching = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to search');
          this.tdsSearching = false;
          this.cdr.detectChanges();
        }
      });
  }

  /* ── Section change → client-side TDS recalculation ── */
  onTdsSectionChanged(row: TdsRecoRow): void {
    if (row.isReco) return;
    const master = this.tdsMasters.find(m => m.id === row.tds_TCSMasterId);
    if (!master) return;

    row.tds_TCSRatePercent = master.ratePercent;
    row.tds_TCSCessPercent = master.cessPercent;
    row.tds_TCSSurchargePercent = master.surchargePercent;
    row.tds_TCSSection = master.sectionCode;

    const netAmt = row.detailNetAmount;
    const tdsAmt = Math.round(netAmt * master.ratePercent / 100 * 100) / 100;
    const surchargeAmt = Math.round(netAmt * master.surchargePercent / 100 * 100) / 100;
    const cessAmt = Math.round(netAmt * master.cessPercent / 100 * 100) / 100;

    if (row.documentType === 'Purchase Invoice') {
      row.tds_TCSAmount = tdsAmt;
      row.tds_TCSSurchargeAmount = surchargeAmt;
      row.tds_TCSCessAmount = cessAmt;
      row.tds_TCSAmountIncludingSurchargeCess = tdsAmt + surchargeAmt + cessAmt;
      row.totalAmountAfterTDS_TCSDeduction = (netAmt - (tdsAmt + surchargeAmt + cessAmt)) + row.detailTaxAmount;
    } else if (row.documentType === 'Purchase Return') {
      row.tds_TCSAmount = tdsAmt * -1;
      row.tds_TCSSurchargeAmount = surchargeAmt * -1;
      row.tds_TCSCessAmount = cessAmt * -1;
      row.tds_TCSAmountIncludingSurchargeCess = (tdsAmt + surchargeAmt + cessAmt) * -1;
      row.totalAmountAfterTDS_TCSDeduction = (netAmt - (tdsAmt + surchargeAmt + cessAmt)) + row.detailTaxAmount;
    }
  }

  /* ── Reco checkbox per row ── */
  onTdsRecoChanged(row: TdsRecoRow): void {
    row.isSelected = row.isRecoToUpdate;
  }

  /* ── Select checkbox per row ── */
  onTdsSelectChanged(row: TdsRecoRow): void {
    if (row.isReco) {
      row.isSelected = false;
      this.notify.error('Cannot edit this — Recon is Already Done');
    }
  }

  /* ── Reco All header checkbox ── */
  onTdsRecoAllChanged(): void {
    if (this.tdsIsRecoAll) {
      const eligible = this.tdsRows.filter(r => !r.isReco);
      if (eligible.length > 0) {
        eligible.forEach(r => { r.isRecoToUpdate = true; r.isSelected = true; });
      } else {
        this.tdsIsRecoAll = false;
        this.tdsIsSelectAll = false;
        this.notify.error('No Eligible Item found to Select');
        this.tdsRows.forEach(r => { r.isSelected = false; r.isRecoToUpdate = r.isReco; });
      }
    } else {
      this.tdsRows.forEach(r => { r.isRecoToUpdate = r.isReco; r.isSelected = false; });
    }
  }

  /* ── Select All header checkbox ── */
  onTdsSelectAllChanged(): void {
    if (this.tdsIsSelectAll) {
      const eligible = this.tdsRows.filter(r => !r.isReco);
      if (eligible.length > 0) {
        eligible.forEach(r => { r.isSelected = true; });
      } else {
        this.tdsIsSelectAll = false;
        this.notify.error('No Eligible Item found to Select');
        this.tdsRows.forEach(r => { r.isSelected = false; });
      }
    } else {
      this.tdsRows.forEach(r => { r.isSelected = false; });
    }
  }

  tdsSave(): void {
    const selectedRows = this.tdsRows.filter(r => r.isSelected);
    if (selectedRows.length === 0) {
      this.notify.error('No Rows Selected To Update');
      return;
    }
    const today = this.toDateStr(new Date());
    for (const row of selectedRows) {
      if (row.monthYear > today) {
        this.notify.error('MonthYear Cannot be Greater than Current Date');
        return;
      }
    }

    this.isSaving = true;
    const items = selectedRows.map(r => {
      const d = new Date(r.monthYear);
      return {
        invoiceNumber: r.invoiceNumber,
        masterId: r.masterId,
        detailId: r.detailId,
        voucherTypeId: r.voucherTypeId,
        documentType: r.documentType,
        tds_TCSRatePercent: r.tds_TCSRatePercent,
        tds_TCSSection: r.tds_TCSSection,
        tds_TCSMasterId: r.tds_TCSMasterId,
        tds_TCSCessPercent: r.tds_TCSCessPercent,
        tds_TCSSurchargePercent: r.tds_TCSSurchargePercent,
        day: d.getDate(),
        month: d.getMonth() + 1,
        year: d.getFullYear(),
        panNumber: r.panNumber,
        isRecoToUpdate: r.isRecoToUpdate
      };
    });

    this.recoService.saveTdsTcsReco({ items })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.notify.success(res.message || 'Saved successfully');
            this.tdsSearch();
          } else {
            this.notify.error(res?.message || 'Save failed');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'Save failed');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  /* ═══════════════════════════════════════════════════════════
     Advance Tax Reconciliation — Load, Search, Save
     ═══════════════════════════════════════════════════════════ */

  private loadAdvanceTaxRecoLookups(): void {
    if (this.advTaxAreaOptions.length > 0) return;
    this.isLoading = true;
    this.recoService.getAdvanceTaxRecoLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            const d = res.data;
            this.advTaxAreaOptions = [
              { value: 0, label: '--Select--' },
              ...(d.taxAreas ?? []).map((t: any) => ({ value: t.id, label: t.taxArea }))
            ];
            this.advLedgerOptions = (d.ledgers ?? []).map((l: any) => ({ value: l.ledgerId, label: l.ledgerName }));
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
      reco: this.advReco,
      fromTaxAreaId: this.advFromAreaId,
      toTaxAreaId: this.advToAreaId
    };
    this.recoService.searchAdvanceTaxReco(req)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.advRows = (res.data ?? []).map((r: any) => ({
              ...r,
              isRecoToUpdate: r.isReco ?? false,
              isSelected: false,
              monthYear: r.monthYear ?? this.toDateStr(new Date())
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

  /* ── Tax percent change → client-side recalc ── */
  onAdvTaxPercentChanged(row: AdvanceTaxRecoRow): void {
    if (row.taxPercent < 0) {
      this.notify.error('TaxPercent Cannot be less than 0%');
      return;
    }
    if (row.taxPercent > 100) {
      this.notify.error('TaxPercent Cannot be greater than 100%');
      return;
    }
    if (row.isReco) return;

    // Validate total tax percent per line
    const lineTotalPercent = this.advRows
      .filter(r => r.voucherNo === row.voucherNo && r.voucherTypeId === row.voucherTypeId
        && r.orderMasterId === row.orderMasterId && r.orderDetailId === row.orderDetailId)
      .reduce((sum, r) => sum + (r.taxPercent || 0), 0);

    // Validate total tax percent per invoice
    const invoiceTotalPercent = this.advRows
      .filter(r => r.voucherNo === row.voucherNo && r.voucherTypeId === row.voucherTypeId
        && r.orderMasterId === row.orderMasterId)
      .reduce((sum, r) => sum + (r.taxPercent || 0), 0);

    if (invoiceTotalPercent < 0) {
      this.notify.error('TaxPercent Cannot be less than 0% for this Invoice');
      return;
    }
    if (invoiceTotalPercent > 100) {
      this.notify.error('TaxPercent Cannot be greater than 100% for this Invoice');
      return;
    }

    // Recalculate tax amount for UI
    row.taxAmount = Math.round(row.productGrossAmount * row.taxPercent / 100 * 100) / 100;
  }

  /* ── Reco checkbox per row ── */
  onAdvRecoChanged(row: AdvanceTaxRecoRow): void {
    row.isSelected = row.isRecoToUpdate;
  }

  /* ── Select checkbox per row ── */
  onAdvSelectChanged(row: AdvanceTaxRecoRow): void {
    if (row.isReco) {
      row.isSelected = false;
      this.notify.error('Cannot edit this — Recon is Already Done');
    }
  }

  /* ── Reco All header checkbox ── */
  onAdvRecoAllChanged(): void {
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

  /* ── Select All header checkbox ── */
  onAdvSelectAllChanged(): void {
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

  advSave(): void {
    const selectedRows = this.advRows.filter(r => r.isSelected);
    if (selectedRows.length === 0) {
      this.notify.error('No Rows Selected To Update');
      return;
    }
    const today = this.toDateStr(new Date());
    for (const row of selectedRows) {
      if (row.monthYear > today) {
        this.notify.error('MonthYear Cannot be Greater than Current Date');
        return;
      }
      if (row.taxPercent < 0) {
        this.notify.error('TaxPercent Cannot be less than 0%');
        return;
      }
      if (row.taxPercent > 100) {
        this.notify.error('TaxPercent Cannot be greater than 100%');
        return;
      }
    }

    this.isSaving = true;
    const mapItem = (r: AdvanceTaxRecoRow) => ({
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
    });

    const items = selectedRows.map(mapItem);
    const allItems = this.advRows.map(mapItem);

    this.recoService.saveAdvanceTaxReco({ items, allItems })
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.notify.success(res.message || 'Saved successfully');
            this.advSearch();
          } else {
            this.notify.error(res?.message || 'Save failed');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'Save failed');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  /* ── Helpers ── */
  today = new Date();

  toDateStr(d: Date): string {
    return d.toISOString().split('T')[0];
  }
}
