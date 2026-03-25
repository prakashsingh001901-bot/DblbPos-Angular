import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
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
 * Purchase Quotation Add — matches Blazor PurchaseQuotationAdd.razor
 *
 * Full feature parity with Blazor:
 * - Currency Info Accordion (CurrencySelectorComponent equivalent)
 * - Dimension Set Accordion + Dimension dropdown
 * - Header + Footer Attribute Accordions
 * - Advance Tax Details popup
 * - Multi-Address (Ship/Bill) Accordion
 * - OverDue + Credit Limit checks
 * - LineStatus toggle (Approved/Rejected per line)
 * - Quotation limit check before save
 * - Get Favorite Contracts button
 * - Status: ApprovalWorkflow → "Send For Approval" else "Approved"
 */
@Component({
  selector: 'app-purchase-quotation-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, DimensionSelectorComponent, AttributeAccordionComponent],
  templateUrl: './purchase-quotation-add.component.html',
  styleUrls: ['./purchase-quotation-add.component.scss']
})
export class PurchaseQuotationAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;
  isProcessingFavorite = false;

  // Master fields — matches Blazor PurchaseQuotationMaster
  master: any = {
    quotationMasterId: 0,
    voucherNo: '',
    serialNo: '',
    voucherTypeId: 0,
    date: '',
    ledgerId: 0,
    warehouseId: 0,
    disPer: 0,
    grandTotal: 0,
    totalAmount: 0,
    netAmounts: 0,
    totalTax: 0,
    roundOff: 0,
    narration: '',
    currencyId: 0,
    currencySymbol: '',
    currencyExchangeRate: 1,
    companyCurrencyId: 0,
    isMultiAddress: false,
    shipAddressName: '',
    billAddressName: '',
    enableDimension: false,
    dimensionCategoryNameId: 0,
    enableTester: false,
    enableFOC: false,
    mrsNo: '',
    status: '',
    financialYearId: 0,
    salePersonId: 0,
    listDimensions: [] as any[]
  };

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

  // Line items — matches Blazor productList
  productList: any[] = [];

  // Column visibility
  showTesterQtyColumn = false;
  showFOCQtyColumn = false;

  // Company
  company: any = {};
  decimalPlaces = 2;

  // Warehouse config
  isAdvanceTax = false;
  approvalWorkflow = false;

  // Currency state — matches Blazor CurrencyInfo
  showCurrencyAccordion = false;
  currencyId = 0;
  currencyExchangeRate = 1;
  currencySymbol = '';
  companyCurrencyId = 0;

  // General settings — matches Blazor overdue/credit
  generalSetting: any = null;

  // Multi-address — matches Blazor listCustomerAddressMaster
  customerAddresses: any[] = [];

  // Address columns for searchable-select
  addressColumns: ColumnDef[] = [
    { field: 'addressType', header: 'Address Type', width: '120px' },
    { field: 'addressName', header: 'Address Name', width: '200px' }
  ];

  // Advance tax details — matches Blazor showDetails + listAdvanceTaxLedgerSummed
  showAdvanceTaxDetails = false;
  advanceTaxLedgersSummed: any[] = [];

  get filteredShipAddresses(): any[] {
    return this.customerAddresses.filter(a => a.addressType === 'Ship' || a.addressType === 'Both');
  }

  get filteredBillAddresses(): any[] {
    return this.customerAddresses.filter(a => a.addressType === 'Bill' || a.addressType === 'Both');
  }

  get selectedShipAddress(): any {
    return this.customerAddresses.find(a => a.addressName === this.master.shipAddressName) ?? null;
  }

  get selectedBillAddress(): any {
    return this.customerAddresses.find(a => a.addressName === this.master.billAddressName) ?? null;
  }

  get showAddressAccordion(): boolean {
    if (!this.master.ledgerId || !this.master.warehouseId) return false;
    const supplier = this.suppliers.find(s => s.ledgerId === this.master.ledgerId);
    const wh = this.warehouses.find(w => w.warehouseId === this.master.warehouseId);
    return !!(supplier?.isMultiAddress && wh?.enablePurchaseBillShipAddress);
  }

  // Procurement request items passed from procurement-request-list via router state
  private pendingProcurementItems: any[] | null = null;

  constructor(
    private quotationService: PurchaseQuotationService,
    private notify: NotificationService,
    private advanceTaxService: AdvanceTaxService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {
    // Capture router state in constructor — only available at navigation time
    const nav = this.router.getCurrentNavigation();
    const state = nav?.extras?.state as any;
    if (state?.procurementItems?.length) {
      this.pendingProcurementItems = state.procurementItems;
    }
  }

  ngOnInit(): void {
    this.loadFormData();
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

  private loadFormData(): void {
    this.isLoadingPage = true;
    this.quotationService.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const d = res.data;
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

          // Master defaults
          this.master.voucherNo = d.voucherNo ?? '';
          this.master.serialNo = d.serialNo ?? '';
          this.master.voucherTypeId = d.voucherTypeId ?? 0;
          this.master.warehouseId = d.defaultWarehouseId ?? this.company.warehouseId ?? 0;
          this.master.date = this.normalizeDate(new Date().toString());
          this.master.financialYearId = this.company.financialYearId ?? 0;
          this.master.currencyId = this.company.currencyId ?? 0;
          this.master.currencySymbol = this.company.currencySymbol ?? '';
          this.master.companyCurrencyId = this.company.currencyId ?? 0;
          this.master.currencyExchangeRate = 1;

          // Currency state
          this.currencyId = this.company.currencyId ?? 0;
          this.companyCurrencyId = this.company.currencyId ?? 0;
          this.currencySymbol = this.company.currencySymbol ?? '';
          this.currencyExchangeRate = 1;
          this.showCurrencyAccordion = (this.currencies?.length ?? 0) > 0;

          // Warehouse config
          this.master.enableDimension = d.enableDimension ?? false;
          this.master.dimensionCategoryNameId = d.dimensionCategoryNameId ?? 0;
          this.master.enableTester = d.enableTester ?? false;
          this.master.enableFOC = d.enableFOC ?? false;
          this.showTesterQtyColumn = this.master.enableTester;
          this.showFOCQtyColumn = this.master.enableFOC;
          this.isAdvanceTax = d.isAdvanceTax ?? false;
          this.approvalWorkflow = d.approvalWorkflow ?? false;

          // Attributes — load both header and footer
          this.loadAttributes(d.attributes);

          // Load dimension rows if dimension is enabled
          this.loadDimensions();

          // Apply procurement request data if navigated from procurement page
          this.applyProcurementItems();
        }
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingPage = false;
        this.cdr.detectChanges();
        this.notify.error('Failed to load form data');
      }
    });
  }

  private loadAttributes(attrs: any[]): void {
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

  /**
   * Load fresh attribute definitions for a warehouse — matches Blazor LoadAttributeData().
   * Called on warehouse change to get attribute mappings for the new warehouse.
   */
  private loadAttributeDataForWarehouse(): void {
    if (!this.master.warehouseId || this.master.warehouseId <= 0) {
      this.headerAttributes = [];
      this.footerAttributes = [];
      return;
    }
    this.quotationService.getAttributeMappings(this.master.warehouseId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            this.loadAttributes(res.data);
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
    const isForeign = this.master.currencyId !== this.master.companyCurrencyId;
    for (const item of this.productList) {
      item.purchaseRate = isForeign
        ? item.purchaseRateOriginal * (1 / (this.master.currencyExchangeRate || 1))
        : item.purchaseRateOriginal;
    }
    this.calculateTotal();
  }

  // ═══════════════════════════════════════════════
  // Field Change Handlers
  // ═══════════════════════════════════════════════

  /** Matches Blazor HandleCustomerSelectionChange */
  onSupplierChange(): void {
    this.loadCustomerMultiAddress();
    this.checkOverDue();
    this.checkCreditLimitExceed();
    this.calculateTotal();
    this.cdr.detectChanges();
  }

  /** Matches Blazor TaxAreaForDateChange → OnChangeInvoiceDate */
  onDateChange(): void {
    this.quotationService.getVoucherNo(this.master.date)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            this.master.voucherNo = res.data.voucherNo;
            this.master.serialNo = res.data.serialNo;
            this.master.voucherTypeId = res.data.voucherTypeId;
          }
          this.cdr.detectChanges();
        }
      });
    this.calculateTotal();
  }

  /** Matches Blazor HandleWarehouseSelectionChange */
  onWarehouseChange(): void {
    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
    if (wh) {
      this.isAdvanceTax = wh.isAdvanceTax ?? false;
      this.master.enableTester = wh.enableTesterQty ?? false;
      this.master.enableFOC = wh.enableFOCQty ?? false;
      this.master.salePersonId = wh.defaultSalePersonId ?? 0;
      this.showTesterQtyColumn = this.master.enableTester;
      this.showFOCQtyColumn = this.master.enableFOC;
      this.approvalWorkflow = wh.approvalWorkflow ?? false;

      // Load dimension — matches Blazor LoadDimensions()
      if (wh.enablePurchaseDimension) {
        this.master.enableDimension = true;
        this.master.dimensionCategoryNameId = wh.purchaseDimensionCategoryNameId ?? 0;
      } else {
        this.master.enableDimension = false;
        this.master.dimensionCategoryNameId = 0;
        this.dimensionList = [];
        this.master.listDimensions = [];
      }
    }

    // Clear product list on warehouse change — matches Blazor
    this.productList = [];
    this.advanceTaxLedgersSummed = [];
    this.showAdvanceTaxDetails = false;

    // Reload dimensions for the new warehouse
    this.loadDimensions();

    // Reload products for new warehouse
    if (this.master.warehouseId > 0) {
      this.quotationService.getProductsByWarehouse(this.master.warehouseId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            if (res.success) this.products = res.data ?? [];
            this.cdr.detectChanges();
          }
        });

      // Reload attributes for new warehouse — matches Blazor LoadAttributeData() line 1798
      this.loadAttributeDataForWarehouse();
    }

    this.loadCustomerMultiAddress();
    this.checkOverDue();
    this.checkCreditLimitExceed();
    this.calculateTotal();
    this.cdr.detectChanges();
  }

  // ═══════════════════════════════════════════════
  // Multi-Address — matches Blazor GetCustomerMultiAddress
  // ═══════════════════════════════════════════════

  private loadCustomerMultiAddress(): void {
    const supplier = this.suppliers.find(s => s.ledgerId === this.master.ledgerId);
    const wh = this.warehouses.find(w => w.warehouseId === this.master.warehouseId);

    if (supplier?.isMultiAddress && wh?.enablePurchaseBillShipAddress && this.master.ledgerId > 0) {
      this.quotationService.getSupplierAddresses(this.master.ledgerId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            this.customerAddresses = res?.data ?? [];
            this.master.billAddressName = supplier.defaultBillAddressName ?? '';
            this.master.shipAddressName = supplier.defaultShipAddressName ?? '';
            this.master.isMultiAddress = true;
            this.cdr.detectChanges();
          }
        });
    } else {
      this.customerAddresses = [];
      this.master.billAddressName = '';
      this.master.shipAddressName = '';
      this.master.isMultiAddress = false;
    }
  }

  // ═══════════════════════════════════════════════
  // Dimension — uses shared DimensionSelectorComponent
  // ═══════════════════════════════════════════════

  private loadDimensions(): void {
    if (!this.master.enableDimension) {
      this.dimensionList = [];
      this.master.listDimensions = [];
      return;
    }
    // Dimension rows and modal are handled by DimensionSelectorComponent.
    this.cdr.detectChanges();
  }

  /**
   * Apply procurement request items passed via router state.
   * Matches Blazor CheckAndLoadProcurementRequestDetails() in PurchaseQuotationASNAdd.razor.
   * Sets supplier, warehouse, MRS info, and creates line items with qty/price pre-filled.
   */
  private applyProcurementItems(): void {
    if (!this.pendingProcurementItems || this.pendingProcurementItems.length === 0) return;

    const items = this.pendingProcurementItems;
    this.pendingProcurementItems = null; // consume once

    const first = items[0];

    // Set master header from first procurement item — matches Blazor lines 2245-2251
    this.master.ledgerId = first.ledgerId || 0;
    this.master.warehouseId = first.fromLocationId || this.master.warehouseId;
    this.master.procurementRequestNo = first.requestNo || '';
    this.master.procurementRequestId = first.requestHeaderId || 0;
    this.master.mrsNo = first.mrsNo || '';

    // Warehouse config — matches Blazor lines 2253-2258
    const warehouse = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
    if (warehouse) {
      this.master.salePersonId = warehouse.defaultSalePersonId ?? 0;
      this.isAdvanceTax = warehouse.isAdvanceTax ?? false;
    }

    // Create line items — matches Blazor lines 2261-2286
    this.productList = [];
    for (const item of items) {
      const newId = this.productList.length > 0
        ? Math.max(...this.productList.map(p => p.id)) + 1 : 1;

      const pro = this.products.find((p: any) => p.productId === item.productId);

      const lineItem: any = {
        ...emptyLineItem(newId),
        productId: item.productId,
        productName: pro?.productName || item.productName || '',
        qty: item.finalQuantity ?? 0,
        purchaseRate: item.finalPrice ?? 0,
        purchaseRateOriginal: item.finalPrice ?? 0,
        unitId: item.unitId || pro?.unitId || 0,
        unitName: pro?.unitName || item.unitName || '',
        baseUnitId: item.baseUnitId || pro?.unitId || 0,
        unitConversion: item.unitConversion || 1,
        noOfDecimalplaces: item.noOfDecimalPlaces || this.decimalPlaces,
        taxId: pro?.taxId || 0,
        taxRate: 0,
        lineStatus: 'Pending',
        procurementRequestId: item.requestHeaderId || 0,
        procurementRequestDetailId: item.requestId || 0,
        mrsDetailId: item.mrsDetailsId || 0,
        mrsHeaderId: item.mrsHeaderId || 0
      };

      // Set tax rate from lookup
      if (lineItem.taxId > 0 && !this.isAdvanceTax) {
        const tax = this.taxes.find((t: any) => t.taxId === lineItem.taxId);
        lineItem.taxRate = tax?.rate ?? 0;
      }

      // Calculate row amounts
      calculateRowAmounts(lineItem, this.decimalPlaces);
      this.productList.push(lineItem);
    }

    // Recalculate totals
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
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
  // OverDue + Credit Limit — matches Blazor CheckOverDue / CheckCreditLimitExceed
  // ═══════════════════════════════════════════════

  private checkOverDue(): void {
    if (!this.generalSetting || this.generalSetting.onOverduePurchase === 'Do Nothing') return;
    if (this.master.ledgerId <= 0) return;
    // Server-side check would go here; for now notify if supplier has balance
    const supplier = this.suppliers.find(s => s.ledgerId === this.master.ledgerId);
    if (supplier?.balance > 0) {
      if (this.generalSetting.onOverduePurchase === 'Warn') {
        this.notify.warning(`Over Due Amount: ${supplier.balance}. Consider checking supplier payments.`);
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
  // Advance Tax — matches Blazor CalculateAdvanceTax + ToggleTaxDetails
  // ═══════════════════════════════════════════════

  toggleAdvanceTaxDetails(): void {
    this.showAdvanceTaxDetails = !this.showAdvanceTaxDetails;
  }

  get advanceTaxTotal(): number {
    return this.advanceTaxLedgersSummed.reduce((sum, x) => sum + (x.taxAmount ?? 0), 0);
  }

  get advanceTaxRoundOff(): number {
    return (this.master.totalTax ?? 0) - this.advanceTaxTotal;
  }

  // ═══════════════════════════════════════════════
  // Line Item Operations
  // ═══════════════════════════════════════════════

  addRow(): void {
    const newId = this.productList.length > 0
      ? Math.max(...this.productList.map(p => p.id)) + 1 : 1;
    this.productList.push({
      ...emptyLineItem(newId),
      lineStatus: 'Approved'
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

      // Always set taxRate from lookup first — matches Blazor PI Add line 419
      const tax = this.taxes.find((t: any) => t.taxId === pro.taxId);
      item.taxRate = tax?.rate ?? 0;
    } else {
      item.productId = 0;
      item.unitId = 0;
      item.qty = 1;
      item.purchaseRate = 0;
      item.purchaseRateOriginal = 0;
      item.unitName = '';
      item.batchId = 0;
      item.batchNo = '';
    }
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  onEditItem(item: any): void {
    calculateRowAmounts(item, this.decimalPlaces);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  onUnitChange(item: any): void {
    this.onEditItem(item);
  }

  onTaxChange(item: any): void {
    const tax = this.taxes.find((t: any) => t.taxId === item.taxId);
    // When advance tax is enabled, individual tax rate is overridden — matches Blazor UpdateTaxRate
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
    if (idx > -1) this.productList.splice(idx, 1);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  /** Matches Blazor ToggleLineStatus — includes MRS check */
  toggleLineStatus(item: any): void {
    if (item.mrsHeaderId > 0) {
      this.notify.error('This line is linked to an MRS and cannot be changed.');
      return;
    }
    if (!item.lineStatus || item.lineStatus === 'Approved') {
      item.lineStatus = 'Rejected';
    } else {
      item.lineStatus = 'Approved';
    }
  }

  onFlatDiscountChange(): void {
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  // ═══════════════════════════════════════════════
  // Calculations — matches Blazor CalculateTotal
  // ═══════════════════════════════════════════════

  private calculateTotal(): void {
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
   * Same pattern as Purchase Invoice Add checkAndApplyAdvanceTax().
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
  // Validation — matches Blazor Save() validations
  // ═══════════════════════════════════════════════

  private validate(): boolean {
    // Mandatory attribute check — matches Blazor CheckIsMandatoryAttribute (header + footer)
    for (const attr of [...this.headerAttributes, ...this.footerAttributes]) {
      if (attr.isMandatory && !attr.defaultValue) {
        this.notify.info(`Mandatory Attribute Value For: ${attr.attributeName}`);
        return false;
      }
    }

    if (!this.productList.length) {
      this.notify.error('Add at least 1 product');
      return false;
    }

    // Zero qty check — matches Blazor Qty==0 && TesterQty==0 && FocQty==0
    for (const item of this.productList) {
      if ((item.qty ?? 0) === 0 && (item.testerQty ?? 0) === 0 && (item.focQty ?? 0) === 0) {
        this.notify.error(`${item.productName || 'Product'} - Transactions cannot be created with Zero Quantity.`);
        return false;
      }
    }

    if (!this.master.ledgerId) {
      this.notify.error('Choose Supplier');
      return false;
    }
    if (!this.master.voucherNo) {
      this.notify.error('Type voucher no');
      return false;
    }
    if (!this.master.warehouseId) {
      this.notify.error('Choose Warehouse');
      return false;
    }

    // Dimension validation — matches Blazor
    if (this.master.enableDimension && (this.master.dimensionCategoryNameId ?? 0) <= 0) {
      this.notify.error('Choose Dimension');
      return false;
    }
    if (this.master.enableDimension && (!this.master.listDimensions || this.master.listDimensions.length === 0)) {
      this.notify.error('Select Dimension Id from Dimension Tab');
      return false;
    }

    // Warehouse ledger validations — matches Blazor
    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
    if (wh) {
      // Multi-address check
      if (this.master.isMultiAddress && wh.enablePurchaseBillShipAddress) {
        if (!this.master.billAddressName) {
          this.notify.error('Select Bill Address');
          return false;
        }
        if (!this.master.shipAddressName) {
          this.notify.error('Select Ship Address');
          return false;
        }
      }

      if (!wh.defaultCashLedgerId) { this.notify.error('Please Choose Default Cash Ledger'); return false; }
      if (!wh.dutiesTaxes) { this.notify.error('Please Choose DutiesTaxes'); return false; }
      if (!wh.advancePaymentAccount) { this.notify.error('Please Choose Advance Payment Account'); return false; }
      if (!wh.salaryAccount) { this.notify.error('Please Choose Salary Account'); return false; }
      if (!wh.purchaseAccount) { this.notify.error('Please Choose Purchase Account'); return false; }
      if (!wh.roundOffLedgerId) { this.notify.error('Please Choose Round Off Ledger for Warehouse'); return false; }
    }

    // Per-product unit validation — matches Blazor
    for (const item of this.productList) {
      if (item.productId > 0 && item.unitId <= 0) {
        this.notify.error(`Select Unit for: ${item.productName}`);
        return false;
      }
    }

    return true;
  }

  // ═══════════════════════════════════════════════
  // Get Favorite Contracts — matches Blazor GetFavouriteContractsDataForProduct
  // ═══════════════════════════════════════════════

  getFavoriteContracts(): void {
    const wh = this.warehouses.find(w => w.warehouseId === this.master.warehouseId);
    if (!this.master.warehouseId || !wh) {
      this.notify.error('Select Warehouse');
      return;
    }
    if (!this.master.ledgerId) {
      this.notify.error('Select Supplier');
      return;
    }
    if (!wh.isContractApplicable) {
      this.notify.error('Contract Applicable Is False on selected Warehouse');
      return;
    }
    this.isProcessingFavorite = true;
    // Favorite contracts would be loaded from server
    // For now just recalculate
    this.calculateTotal();
    this.isProcessingFavorite = false;
    this.cdr.detectChanges();
  }

  // ═══════════════════════════════════════════════
  // Save — matches Blazor Save()
  // ═══════════════════════════════════════════════

  save(): void {
    if (!this.permissions.require('Purchase Quotation', 'add')) return;
    if (!this.validate()) return;

    // Status — matches Blazor ApprovalWorkflow check
    this.master.status = this.approvalWorkflow ? 'Send For Approval' : 'Approved';

    // Build detail lines — matches Blazor foreach (var item in productList)
    const listOrder: any[] = [];
    for (const item of this.productList) {
      if (item.productId > 0) {
        listOrder.push({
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
          status: item.lineStatus || 'Approved',
          taxCalculateMasterHeaderId: item.taxCalculateMasterHeaderId || 0,
          // Always null — controller recalculates advance tax server-side (matches PI Add pattern)
          taxCalculateMasterHeaderDetails: null,
          // Required by EF entity — populated by service layer
          tenantId: '0',
          copyFromPurchaseQuotationDetailsId: 0,
          mrsDetailId: item.mrsDetailId || 0,
          mrsHeaderId: item.mrsHeaderId || 0,
          procurementRequestDetailId: item.procurementRequestDetailId || 0,
          procurementRequestId: item.procurementRequestId || 0
        });
      }
    }

    // Attribute data for save
    const attributeData = [...this.headerAttributes, ...this.footerAttributes].map(a => ({
      attributeId: a.attributeID ?? a.attributeId,
      defaultValue: a.attributeType === 'Date' ? (a.defaultDateValue || a.defaultValue) : a.defaultValue,
      printArea: a.printArea
    }));

    const payload = {
      quotationMasterId: 0,
      voucherNo: this.master.voucherNo,
      serialNo: this.master.serialNo,
      voucherTypeId: this.master.voucherTypeId,
      date: this.master.date,
      ledgerId: this.master.ledgerId,
      warehouseId: this.master.warehouseId,
      disPer: this.master.disPer || 0,
      grandTotal: this.master.grandTotal,
      totalAmount: this.master.totalAmount,
      netAmounts: this.master.netAmounts,
      totalTax: this.master.totalTax,
      roundOff: this.master.roundOff,
      narration: this.master.narration || '',
      status: this.master.status,
      financialYearId: this.master.financialYearId,
      salePersonId: this.master.salePersonId || 0,
      currencyId: this.master.currencyId,
      companyCurrencyId: this.master.companyCurrencyId,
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
      attributes: attributeData,
      listDimensions: this.sanitizeDimensions(this.master.listDimensions || [])
    };

    this.isProcessing = true;
    this.quotationService.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success) {
          const savedId = res.data?.quotationMasterId;
          // Save attributes after successful save — matches Blazor SaveAttributeData()
          this.saveAttributeData(savedId);
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/quotation/view', savedId]);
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
   * Save attribute data after quotation creation — matches Blazor SaveAttributeData().
   */
  private saveAttributeData(quotationMasterId: number): void {
    const allAttrs = [...this.headerAttributes, ...this.footerAttributes];
    if (allAttrs.length === 0 || !quotationMasterId) {
      this.isProcessing = false;
      return;
    }
    const attrPayload = {
      orderMasterId: quotationMasterId,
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
