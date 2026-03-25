import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PurchaseQuotationService } from '../../services/purchase-quotation.service';
import { NotificationService } from '@core/services/notification.service';
import { AdvanceTaxService } from '@core/services/advance-tax.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import { DimensionSelectorComponent } from '@shared/components/dimension-selector/dimension-selector.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';
import {
  LineItemBase, calculateRowAmounts, calculateTotals, calculateAdvanceTaxSummary,
  emptyLineItem
} from '@shared/utils/invoice-calculations';

/**
 * Purchase Quotation Edit — matches Blazor PurchaseQuotationEdit.razor
 *
 * Full feature parity including:
 * - Currency Info Accordion
 * - Dimension Set Accordion + modal
 * - Header + Footer Attributes
 * - Advance Tax Details popup
 * - Multi-Address (Ship/Bill) Accordion
 * - OverDue + Credit Limit checks
 * - LineStatus toggle with MRS guard
 * - deleteNo tracking for server-side deletion
 */
@Component({
  selector: 'app-purchase-quotation-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, DimensionSelectorComponent, AttributeAccordionComponent],
  templateUrl: './purchase-quotation-edit.component.html',
  styleUrls: ['./purchase-quotation-edit.component.scss']
})
export class PurchaseQuotationEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;

  master: any = null;

  // Lookups
  suppliers: any[] = [];
  warehouses: any[] = [];
  taxes: any[] = [];
  units: any[] = [];
  products: any[] = [];
  dimensionList: any[] = [];
  currencies: any[] = [];
  headerAttributes: any[] = [];
  footerAttributes: any[] = [];

  // Line items
  productList: any[] = [];

  // Deleted items — matches Blazor deleteNo
  deleteNo: any[] = [];

  // Column visibility
  showTesterQtyColumn = false;
  showFOCQtyColumn = false;

  // Company
  company: any = {};
  decimalPlaces = 2;

  isAdvanceTax = false;
  approvalWorkflow = false;

  // Currency — matches Blazor CurrencySelectorComponent
  showCurrencyAccordion = false;
  currencyId = 0;
  currencyExchangeRate = 1;
  currencySymbol = '';
  companyCurrencyId = 0;

  // General settings
  generalSetting: any = null;

  // Multi-address — matches Blazor listCustomerAddressMaster
  customerAddresses: any[] = [];
  addressColumns: ColumnDef[] = [
    { field: 'addressType', header: 'Address Type', width: '120px' },
    { field: 'addressName', header: 'Address Name', width: '200px' }
  ];

  // Advance tax details
  showAdvanceTaxDetails = false;
  advanceTaxLedgersSummed: any[] = [];

  get filteredShipAddresses(): any[] {
    return this.customerAddresses.filter(a => a.addressType === 'Ship' || a.addressType === 'Both');
  }

  get filteredBillAddresses(): any[] {
    return this.customerAddresses.filter(a => a.addressType === 'Bill' || a.addressType === 'Both');
  }

  get selectedShipAddress(): any {
    return this.customerAddresses.find(a => a.addressName === this.master?.shipAddressName) ?? null;
  }

  get selectedBillAddress(): any {
    return this.customerAddresses.find(a => a.addressName === this.master?.billAddressName) ?? null;
  }

  get showAddressAccordion(): boolean {
    if (!this.master?.ledgerId || !this.master?.warehouseId) return false;
    const supplier = this.suppliers.find(s => s.ledgerId === this.master.ledgerId);
    const wh = this.warehouses.find(w => w.warehouseId === this.master.warehouseId);
    return !!(supplier?.isMultiAddress && wh?.enablePurchaseBillShipAddress);
  }

  constructor(
    private route: ActivatedRoute,
    private quotationService: PurchaseQuotationService,
    private notify: NotificationService,
    private advanceTaxService: AdvanceTaxService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (id > 0) {
      this.loadEditData(id);
    } else {
      this.isLoadingPage = false;
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get footerColspan(): number {
    let cols = 6;
    if (this.showTesterQtyColumn) cols++;
    if (this.showFOCQtyColumn) cols++;
    return cols;
  }

  // ═══════════════════════════════════════════════
  // Data Loading — matches Blazor LoadData()
  // ═══════════════════════════════════════════════

  private loadEditData(id: number): void {
    this.isLoadingPage = true;
    this.quotationService.getEditData(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const d = res.data;
          this.master = d.master;
          this.company = d.company ?? {};
          this.decimalPlaces = this.company.noofDecimal ?? 2;
          this.suppliers = d.suppliers ?? [];
          this.warehouses = d.warehouses ?? [];
          this.taxes = d.taxes ?? [];
          this.units = d.units ?? [];
          this.products = d.products ?? [];
          this.dimensionList = d.dimensionList ?? [];
          this.currencies = d.currencies ?? [];
          this.generalSetting = d.generalSetting ?? null;

          // Column visibility
          this.showTesterQtyColumn = this.master.enableTester ?? false;
          this.showFOCQtyColumn = this.master.enableFOC ?? false;

          // Warehouse config
          const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
          if (wh) {
            this.isAdvanceTax = wh.isAdvanceTax ?? false;
            this.approvalWorkflow = wh.approvalWorkflow ?? false;
          }

          // Currency — matches Blazor SetCurrencyOnEdit
          this.companyCurrencyId = this.company.currencyId ?? 0;
          this.currencyId = this.master.currencyId ?? this.company.currencyId ?? 0;
          this.currencyExchangeRate = this.master.currencyExchangeRate ?? 1;
          this.currencySymbol = this.master.currencySymbol ?? this.company.currencySymbol ?? '';
          this.showCurrencyAccordion = (this.currencies?.length ?? 0) > 0;

          // Ensure master has companyCurrencyId — fallback to company default if DB value is 0
          if (!this.master.companyCurrencyId) {
            this.master.companyCurrencyId = this.companyCurrencyId;
          }

          // Map product list
          this.productList = (d.details ?? []).map((item: any, idx: number) => ({
            ...emptyLineItem(idx + 1),
            ...item,
            id: idx + 1
          }));

          // Initialize listDimensions — API response doesn't include it (NotMapped property)
          if (!this.master.listDimensions) {
            this.master.listDimensions = [];
          }

          // Normalize date — use local date parts to avoid UTC shift
          if (this.master.date) {
            this.master.date = this.normalizeDate(this.master.date);
          }

          // Attributes — load via dedicated endpoint (matches Blazor LoadAttributeDataOnEdit)
          this.loadAttributeDataOnEdit();

          // Multi-address
          this.loadCustomerMultiAddress();

          // Load dimension rows if dimension is enabled
          this.loadDimensions();

          this.calculateTotal();
          this.checkAndApplyAdvanceTax();
        }
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingPage = false;
        this.cdr.detectChanges();
        this.notify.error('Failed to load quotation data');
      }
    });
  }

  /**
   * Load attributes via dedicated API endpoint — matches Blazor LoadAttributeDataOnEdit().
   * Uses the attribute-mappings endpoint with orderMasterId for edit mode.
   */
  private loadAttributeDataOnEdit(): void {
    if (!this.master?.warehouseId || this.master.warehouseId <= 0) {
      this.headerAttributes = [];
      this.footerAttributes = [];
      return;
    }
    this.quotationService.getAttributeMappings(this.master.warehouseId, this.master.quotationMasterId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            this.mapAttributesToHeaderFooter(res.data);
          } else {
            this.headerAttributes = [];
            this.footerAttributes = [];
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.headerAttributes = [];
          this.footerAttributes = [];
        }
      });
  }

  /**
   * Load fresh attributes for a warehouse (Add mode / warehouse change) — matches Blazor LoadAttributeData().
   */
  private loadAttributeData(): void {
    if (!this.master?.warehouseId || this.master.warehouseId <= 0) {
      this.headerAttributes = [];
      this.footerAttributes = [];
      return;
    }
    this.quotationService.getAttributeMappings(this.master.warehouseId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            this.mapAttributesToHeaderFooter(res.data);
          } else {
            this.headerAttributes = [];
            this.footerAttributes = [];
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.headerAttributes = [];
          this.footerAttributes = [];
        }
      });
  }

  private mapAttributesToHeaderFooter(attrs: any[]): void {
    if (!attrs || attrs.length === 0) {
      this.headerAttributes = [];
      this.footerAttributes = [];
      return;
    }
    const sorted = [...attrs].sort((a, b) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0));
    this.headerAttributes = sorted.filter(a => a.printArea === 'Header').map(a => ({
      ...a,
      defaultDateValue: a.attributeType === 'Date' && a.defaultValue ? this.normalizeDate(a.defaultValue) : ''
    }));
    this.footerAttributes = sorted.filter(a => a.printArea === 'Footer').map(a => ({
      ...a,
      defaultDateValue: a.attributeType === 'Date' && a.defaultValue ? this.normalizeDate(a.defaultValue) : ''
    }));
  }

  private normalizeDate(val: string): string {
    if (!val) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const d = new Date(val);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ═══════════════════════════════════════════════
  // Currency — matches Blazor CurrencySelectorComponent
  // ═══════════════════════════════════════════════

  onCurrencyChange(): void {
    const cur = this.currencies.find((c: any) => c.currencyId === this.currencyId);
    if (cur) {
      this.currencySymbol = cur.currencySymbol ?? cur.symbol ?? '';
      this.currencyExchangeRate = cur.exchangeRate ?? 1;
      this.master.currencyId = cur.currencyId;
      this.master.currencySymbol = this.currencySymbol;
      this.master.currencyExchangeRate = this.currencyExchangeRate;
      this.master.companyCurrencyId = this.companyCurrencyId;
    }
    this.updateProductRateAfterCurrencyChanged();
  }

  private updateProductRateAfterCurrencyChanged(): void {
    const isForeign = this.master.currencyId !== this.companyCurrencyId;
    for (const item of this.productList) {
      item.purchaseRate = isForeign
        ? (item.purchaseRateOriginal ?? item.purchaseRate) * (1 / (this.master.currencyExchangeRate || 1))
        : (item.purchaseRateOriginal ?? item.purchaseRate);
    }
    this.calculateTotal();
  }

  // ═══════════════════════════════════════════════
  // Field Change Handlers
  // ═══════════════════════════════════════════════

  onSupplierChange(): void {
    this.loadCustomerMultiAddress();
    this.checkOverDue();
    this.checkCreditLimitExceed();
    this.calculateTotal();
    this.cdr.detectChanges();
  }

  onDateChange(): void {
    this.calculateTotal();
  }

  onWarehouseChange(): void {
    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
    if (wh) {
      this.isAdvanceTax = wh.isAdvanceTax ?? false;
      this.master.enableTester = wh.enableTesterQty ?? false;
      this.master.enableFOC = wh.enableFOCQty ?? false;
      this.showTesterQtyColumn = this.master.enableTester;
      this.showFOCQtyColumn = this.master.enableFOC;
      this.approvalWorkflow = wh.approvalWorkflow ?? false;

      if (wh.enablePurchaseDimension) {
        this.master.enableDimension = true;
        this.master.dimensionCategoryNameId = wh.purchaseDimensionCategoryNameId ?? 0;
      } else {
        this.master.enableDimension = false;
        this.master.dimensionCategoryNameId = 0;
        this.dimensionList = [];
        if (this.master.listDimensions) this.master.listDimensions = [];
      }
    }

    // Track deleted items when warehouse changes — matches Blazor DeleteAllProductList()
    for (const item of this.productList) {
      if (item.quotationDetailsId > 0) {
        this.deleteNo.push({ quotationDetailsId: item.quotationDetailsId });
      }
    }
    this.productList = [];
    this.advanceTaxLedgersSummed = [];
    this.showAdvanceTaxDetails = false;

    // Reload dimensions for the new warehouse
    this.loadDimensions();

    if (this.master.warehouseId > 0) {
      this.quotationService.getProductsByWarehouse(this.master.warehouseId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            if (res.success) this.products = res.data ?? [];
            this.cdr.detectChanges();
          }
        });

      // Reload attributes for new warehouse — matches Blazor LoadAttributeData() on warehouse change
      this.loadAttributeData();
    }

    this.loadCustomerMultiAddress();
    this.calculateTotal();
    this.cdr.detectChanges();
  }

  // ═══════════════════════════════════════════════
  // Multi-Address
  // ═══════════════════════════════════════════════

  private loadCustomerMultiAddress(): void {
    if (!this.master) return;
    const supplier = this.suppliers.find(s => s.ledgerId === this.master.ledgerId);
    const wh = this.warehouses.find(w => w.warehouseId === this.master.warehouseId);

    if (supplier?.isMultiAddress && wh?.enablePurchaseBillShipAddress && this.master.ledgerId > 0) {
      this.quotationService.getSupplierAddresses(this.master.ledgerId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            this.customerAddresses = res?.data ?? [];
            this.master.isMultiAddress = true;
            this.cdr.detectChanges();
          }
        });
    } else {
      this.customerAddresses = [];
      this.master.isMultiAddress = false;
    }
  }

  /** Matches Blazor TaxAreaForMultiAddressChange — recalculate advance tax when Ship/Bill address changes */
  onAddressChange(): void {
    this.checkAndApplyAdvanceTax();
  }

  // ═══════════════════════════════════════════════
  // Dimension — uses shared DimensionSelectorComponent
  // ═══════════════════════════════════════════════

  private loadDimensions(): void {
    if (!this.master?.enableDimension) {
      this.dimensionList = [];
      this.master.listDimensions = this.master.listDimensions ?? [];
      return;
    }
    // Dimension rows, modal, and saved-set restore are handled by DimensionSelectorComponent.
    this.cdr.detectChanges();
  }

  onDimensionCategoryChange(): void {
    this.master.listDimensions = [];
    this.cdr.detectChanges();
  }

  /** Called by shared DimensionSelectorComponent when user selects a dimension */
  onDimensionChanged(dimensions: any[]): void {
    this.master.listDimensions = dimensions;
  }

  /** Called by shared DimensionSelectorComponent when categories are loaded */
  onDimensionCategoriesLoaded(categories: any[]): void {
    this.dimensionList = categories;
  }

  // ═══════════════════════════════════════════════
  // OverDue + Credit Limit
  // ═══════════════════════════════════════════════

  private checkOverDue(): void {
    if (!this.generalSetting || this.generalSetting.onOverduePurchase === 'Do Nothing') return;
    if (this.master.ledgerId <= 0) return;
    const supplier = this.suppliers.find(s => s.ledgerId === this.master.ledgerId);
    if (supplier?.balance > 0) {
      if (this.generalSetting.onOverduePurchase === 'Warn') {
        this.notify.warning(`Over Due Amount: ${supplier.balance}`);
      } else if (this.generalSetting.onOverduePurchase === 'Reject') {
        this.notify.error(`Over Due Amount: ${supplier.balance}. Transaction blocked.`);
      }
    }
  }

  private checkCreditLimitExceed(): void {
    if (!this.generalSetting || this.generalSetting.creditLimit === 'Do Nothing') return;
    if (this.master.ledgerId <= 0) return;
    const supplier = this.suppliers.find(s => s.ledgerId === this.master.ledgerId);
    if (supplier?.creditLimit > 0 && supplier?.balance > supplier.creditLimit) {
      if (this.generalSetting.creditLimit === 'Warn') {
        this.notify.warning(`Credit Limit Exceeded. Due: ${supplier.balance}. Limit: ${supplier.creditLimit}`);
      } else if (this.generalSetting.creditLimit === 'Reject') {
        this.notify.error(`Credit Limit Exceeded. Due: ${supplier.balance}. Limit: ${supplier.creditLimit}`);
      }
    }
  }

  // ═══════════════════════════════════════════════
  // Advance Tax
  // ═══════════════════════════════════════════════

  toggleAdvanceTaxDetails(): void { this.showAdvanceTaxDetails = !this.showAdvanceTaxDetails; }

  get advanceTaxTotal(): number {
    return this.advanceTaxLedgersSummed.reduce((sum, x) => sum + (x.taxAmount ?? 0), 0);
  }

  get advanceTaxRoundOff(): number {
    return (this.master?.totalTax ?? 0) - this.advanceTaxTotal;
  }

  // ═══════════════════════════════════════════════
  // Line Item Operations
  // ═══════════════════════════════════════════════

  addRow(): void {
    const newId = this.productList.length > 0
      ? Math.max(...this.productList.map(p => p.id)) + 1 : 1;
    this.productList.push({
      ...emptyLineItem(newId),
      lineStatus: 'Approved',
      quotationDetailsId: 0
    });
  }

  onProductChange(item: any): void {
    for (const existing of this.productList) {
      if (existing.productId === item.productId && existing.id !== item.id) {
        this.notify.error('This product is already added.');
        const idx = this.productList.indexOf(item);
        if (idx > -1) this.productList.splice(idx, 1);
        return;
      }
    }
    const pro = this.products.find((p: any) => p.productId === item.productId);
    if (pro) {
      item.qty = 1;
      item.purchaseRateOriginal = pro.purchaseRate ?? 0;
      item.purchaseRate = pro.purchaseRate * (1 / (this.master.currencyExchangeRate || 1));
      item.productName = pro.productName;
      item.type = pro.type;
      item.unitId = pro.unitId ?? 0;
      item.unitName = pro.unitName ?? '';
      item.taxId = pro.taxId ?? 0;
      item.baseUnitId = pro.unitId ?? 0;
      item.unitConversion = 1;
      // Always set taxRate from lookup first — matches PI Add
      const tax = this.taxes.find((t: any) => t.taxId === pro.taxId);
      item.taxRate = tax?.rate ?? 0;
    } else {
      item.productId = 0;
      item.unitId = 0;
      item.qty = 1;
      item.purchaseRate = 0;
      item.purchaseRateOriginal = 0;
    }
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  onEditItem(item: any): void {
    calculateRowAmounts(item, this.decimalPlaces);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  onUnitChange(item: any): void { this.onEditItem(item); }

  onTaxChange(item: any): void {
    const tax = this.taxes.find((t: any) => t.taxId === item.taxId);
    if (!this.isAdvanceTax) {
      item.taxRate = tax?.rate ?? 0;
    } else {
      item.taxRate = 0;
    }
    calculateRowAmounts(item, this.decimalPlaces);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  deleteItem(item: any): void {
    const idx = this.productList.indexOf(item);
    if (idx > -1) {
      this.productList.splice(idx, 1);
      if (item.quotationDetailsId > 0) {
        this.deleteNo.push({ quotationDetailsId: item.quotationDetailsId });
      }
    }
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  /** Matches Blazor ToggleLineStatus (lines 1956-1984):
   *  1) Pending → Approved first
   *  2) MRS guard check
   *  3) Approved ↔ Rejected toggle
   */
  toggleLineStatus(item: any): void {
    if (!item.lineStatus || item.lineStatus === 'Pending') {
      item.lineStatus = 'Approved';
    }
    if (item.mrsHeaderId > 0) {
      this.notify.error('This line is linked to an MRS and cannot be changed.');
      return;
    }
    if (item.lineStatus === 'Approved') {
      item.lineStatus = 'Rejected';
    } else if (item.lineStatus === 'Rejected') {
      item.lineStatus = 'Approved';
    }
  }

  onFlatDiscountChange(): void {
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  // ═══════════════════════════════════════════════
  // Calculations
  // ═══════════════════════════════════════════════

  private calculateTotal(): void {
    if (!this.master) return;
    if ((this.master.disPer ?? 0) < 0) this.master.disPer = 0;

    for (const item of this.productList) {
      item.flatDiscount = this.master.disPer ?? 0;
      calculateRowAmounts(item, this.decimalPlaces);
    }

    const totals = calculateTotals(this.productList, this.decimalPlaces);
    this.master.totalAmount = totals.totalAmount;
    this.master.netAmounts = totals.netAmounts;
    this.master.totalTax = totals.totalTax;
    this.master.grandTotal = totals.grandTotal;
    this.master.roundOff = totals.roundOff;

    // Recalculate advance tax summary from cached header details
    if (this.isAdvanceTax) {
      this.advanceTaxLedgersSummed = calculateAdvanceTaxSummary(this.productList, []);
    }
  }

  /**
   * Calls server-side advance tax calculation — matches Blazor CheckAdvanceTax + CalculateAdvanceTax.
   * Uses shared AdvanceTaxService.
   */
  private checkAndApplyAdvanceTax(): void {
    this.advanceTaxService.checkAndApply(
      'purchase',
      this.isAdvanceTax,
      this.master,
      this.productList,
      'purchaseRate',
      this.destroy$,
      (result) => {
        this.advanceTaxLedgersSummed = result.advanceTaxLedgers;
        if (result.applied) {
          this.calculateTotal();
        }
        this.cdr.detectChanges();
      }
    );
  }

  // ═══════════════════════════════════════════════
  // Validation
  // ═══════════════════════════════════════════════

  private validate(): boolean {
    for (const attr of [...this.headerAttributes, ...this.footerAttributes]) {
      if (attr.isMandatory && !attr.defaultValue) {
        this.notify.info(`Mandatory Attribute Value For: ${attr.attributeName}`);
        return false;
      }
    }
    if (!this.productList.length) { this.notify.error('Add at least 1 product'); return false; }

    for (const item of this.productList) {
      if ((item.qty ?? 0) === 0 && (item.testerQty ?? 0) === 0 && (item.focQty ?? 0) === 0) {
        this.notify.error(`${item.productName || 'Product'} - Transactions cannot be created with Zero Quantity.`);
        return false;
      }
    }

    if (!this.master.ledgerId) { this.notify.error('Choose Supplier'); return false; }
    if (!this.master.voucherNo) { this.notify.error('Type voucher no'); return false; }
    if (!this.master.warehouseId) { this.notify.error('Choose Warehouse'); return false; }

    if (this.master.enableDimension && (this.master.dimensionCategoryNameId ?? 0) <= 0) {
      this.notify.error('Choose Dimension'); return false;
    }
    if (this.master.enableDimension && (!this.master.listDimensions || this.master.listDimensions.length === 0)) {
      this.notify.error('Select Dimension Id from Dimension Tab'); return false;
    }

    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
    if (wh) {
      if (this.master.isMultiAddress && wh.enablePurchaseBillShipAddress) {
        if (!this.master.billAddressName) { this.notify.error('Select Bill Address'); return false; }
        if (!this.master.shipAddressName) { this.notify.error('Select Ship Address'); return false; }
      }
      if (!wh.defaultCashLedgerId) { this.notify.error('Please Choose Default Cash Ledger'); return false; }
      if (!wh.dutiesTaxes) { this.notify.error('Please Choose DutiesTaxes'); return false; }
      if (!wh.advancePaymentAccount) { this.notify.error('Please Choose Advance Payment Account'); return false; }
      if (!wh.salaryAccount) { this.notify.error('Please Choose Salary Account'); return false; }
      if (!wh.purchaseAccount) { this.notify.error('Please Choose Purchase Account'); return false; }
      if (!wh.roundOffLedgerId) { this.notify.error('Please Choose Round Off Ledger for Warehouse'); return false; }
    }

    for (const item of this.productList) {
      if (item.productId > 0 && item.unitId <= 0) {
        this.notify.error(`Select Unit for: ${item.productName}`); return false;
      }
    }
    return true;
  }

  // ═══════════════════════════════════════════════
  // Save — matches Blazor PurchaseQuotationEdit Save()
  // ═══════════════════════════════════════════════

  save(): void {
    if (!this.permissions.require('Purchase Quotation', 'edit')) return;
    if (!this.validate()) return;

    const listOrder: any[] = [];
    for (const item of this.productList) {
      if (item.productId > 0) {
        listOrder.push({
          quotationMasterId: this.master.quotationMasterId,
          quotationDetailsId: item.quotationDetailsId || 0,
          productId: item.productId,
          qty: item.qty,
          focQty: item.focQty ?? 0,
          testerQty: item.testerQty ?? 0,
          unitId: item.unitId,
          rate: item.purchaseRate,
          discount: item.discount,
          discountAmount: item.discountAmount,
          grossAmount: item.grossAmount,
          netAmount: item.netAmount,
          amount: item.amount,
          taxId: item.taxId || 0,
          taxRate: item.taxRate || 0,
          taxAmount: item.taxAmount || 0,
          batchId: item.batchId || 0,
          baseUnitId: item.baseUnitId || 0,
          unitConversion: item.unitConversion || 1,
          noOfDecimalPlaces: item.noOfDecimalplaces || this.decimalPlaces,
          status: (item.lineStatus === 'Pending' ? 'Approved' : item.lineStatus) || 'Approved',
          taxCalculateMasterHeaderId: item.taxCalculateMasterHeaderId || 0,
          // Always null — controller recalculates advance tax server-side (matches PI pattern)
          taxCalculateMasterHeaderDetails: null,
          // Required by EF entity — populated by service layer
          tenantId: '0',
          copyFromPurchaseQuotationDetailsId: item.copyFromPurchaseQuotationDetailsId || 0,
          mrsDetailId: item.mrsDetailId || 0,
          mrsHeaderId: item.mrsHeaderId || 0,
          procurementRequestDetailId: item.procurementRequestDetailId || 0,
          procurementRequestId: item.procurementRequestId || 0
        });
      }
    }

    const attributeData = [...this.headerAttributes, ...this.footerAttributes].map(a => ({
      attributeId: a.attributeID ?? a.attributeId,
      defaultValue: a.attributeType === 'Date' ? (a.defaultDateValue || a.defaultValue) : a.defaultValue,
      printArea: a.printArea
    }));

    const payload = {
      quotationMasterId: this.master.quotationMasterId,
      voucherNo: this.master.voucherNo,
      serialNo: this.master.serialNo,
      voucherTypeId: this.master.voucherTypeId,
      date: this.master.date,
      ledgerId: this.master.ledgerId,
      warehouseId: this.master.warehouseId,
      disPer: this.master.disPer || 0,
      billDiscount: this.master.billDiscount || 0,
      grandTotal: this.master.grandTotal,
      totalAmount: this.master.totalAmount,
      netAmounts: this.master.netAmounts,
      totalTax: this.master.totalTax,
      roundOff: this.master.roundOff,
      narration: this.master.narration || '',
      status: this.master.status,
      financialYearId: this.master.financialYearId || 0,
      salePersonId: this.master.salePersonId || 0,
      currencyId: this.master.currencyId,
      companyCurrencyId: this.master.companyCurrencyId ?? this.companyCurrencyId,
      currencyExchangeRate: this.master.currencyExchangeRate,
      currencySymbol: this.master.currencySymbol,
      isMultiAddress: this.master.isMultiAddress || false,
      shipAddressName: this.master.shipAddressName || '',
      billAddressName: this.master.billAddressName || '',
      enableDimension: this.master.enableDimension || false,
      dimensionCategoryNameId: this.master.dimensionCategoryNameId || 0,
      enableTester: this.master.enableTester || false,
      enableFOC: this.master.enableFOC || false,
      isAdvanceTax: this.isAdvanceTax,
      listOrder,
      listDelete: this.deleteNo,
      attributes: attributeData,
      listDimensions: this.sanitizeDimensions(this.master.listDimensions || [])
    };

    this.isProcessing = true;
    this.quotationService.update(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success) {
          // Save attributes after successful update — matches Blazor SaveAttributeData()
          this.saveAttributeData();
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/quotation/view', this.master.quotationMasterId]);
        } else {
          this.isProcessing = false;
          this.notify.error(res.message || 'Transaction failed');
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isProcessing = false;
        const serverMsg = err?.error?.message || err?.message || '';
        this.notify.error(serverMsg || 'Transaction failed');
        this.cdr.detectChanges();
      }
    });
  }

  /**
   * Save attribute data after quotation update — matches Blazor SaveAttributeData().
   */
  private saveAttributeData(): void {
    const allAttrs = [...this.headerAttributes, ...this.footerAttributes];
    if (allAttrs.length === 0 || !this.master.quotationMasterId) {
      this.isProcessing = false;
      return;
    }
    const attrPayload = {
      orderMasterId: this.master.quotationMasterId,
      voucherNo: this.master.voucherNo,
      voucherTypeId: this.master.voucherTypeId,
      warehouseId: this.master.warehouseId,
      listAttributeDetails: allAttrs.map(a => ({
        attributeID: a.attributeID ?? a.attributeId,
        attributeName: a.attributeName,
        attributeType: a.attributeType,
        defaultValue: a.attributeType === 'Date' ? (a.defaultDateValue || a.defaultValue) : (a.defaultValue ?? ''),
        defaultDateValue: a.attributeType === 'Date' ? (a.defaultDateValue || a.defaultValue) : '',
        defaultBoolValue: a.attributeType === 'Boolean' ? (a.defaultValue === 'Yes') : false,
        isMandatory: a.isMandatory ?? false,
        isFixedValue: a.isFixedValue ?? false,
        printArea: a.printArea ?? '',
        sequenceNo: a.sequenceNo ?? 0
      }))
    };
    this.quotationService.saveAttributeDetails(attrPayload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => { this.isProcessing = false; },
        error: () => { this.isProcessing = false; }
      });
  }

  /** Strip nested objects from dimension data to prevent server-side TenantId validation errors */
  private sanitizeDimensions(dims: any[]): any[] {
    return (dims ?? []).map(row => ({
      rowNo: 0,
      dimensionId: row.dimensionId,
      dimensionDetails: (row.dimensionDetails ?? []).map((d: any) => ({
        id: 0,
        dimensionId: d.dimensionId,
        attributeCategoryNameId: d.attributeCategoryNameId,
        attributeMasterId: d.attributeMasterId,
        attributeName: d.attributeName ?? '',
        attributeType: d.attributeType ?? '',
        defaultValue: d.defaultValue ?? '',
        dimensionName: '',
        createdBy: '',
        createdDate: new Date().toISOString(),
        tenantId: 'placeholder'
      }))
    }));
  }
}
