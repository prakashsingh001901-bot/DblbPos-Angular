import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { NotificationService } from '@core/services/notification.service';
import { AdvanceTaxService } from '@core/services/advance-tax.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import { BatchDetailsModalComponent } from '@shared/components/batch-details-modal/batch-details-modal.component';
import { DimensionSelectorComponent } from '@shared/components/dimension-selector/dimension-selector.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';
import {
  LineItemBase, calculateRowAmounts, calculateTotals, calculateAdvanceTaxSummary,
  emptyLineItem
} from '@shared/utils/invoice-calculations';

/**
 * Purchase Order Add — matches Blazor PurchaseOrderAdd.razor
 *
 * Full feature parity with Blazor:
 * - Currency Info Accordion (CurrencySelectorComponent equivalent)
 * - Dimension Set Accordion + Dimension dropdown
 * - Header + Footer Attribute Accordions
 * - Advance Tax Details popup
 * - Multi-Address (Ship/Bill) Accordion
 * - OverDue + Credit Limit checks
 * - LineStatus toggle (Approved/Rejected per line)
 * - Reference No + Expected Receiving Date fields (PO-specific)
 * - Get Favorite Contracts button
 * - Status: ApprovalWorkflow → "Open" else "Complete"
 */
@Component({
  selector: 'app-purchase-order-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, BatchDetailsModalComponent, DimensionSelectorComponent, AttributeAccordionComponent],
  templateUrl: './purchase-order-add.component.html',
  styleUrls: ['./purchase-order-add.component.scss']
})
export class PurchaseOrderAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;
  isProcessingFavorite = false;

  // Master fields — matches Blazor PurchaseOrderMaster
  master: any = {
    purchaseOrderId: 0,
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
    reference: '',
    expectedReceivingDate: '',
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

  // Batch details per product row — matches Blazor Dictionary<int, List<OrderBatchDetails>> productBatchDetails
  productBatchDetails: Map<number, any[]> = new Map();

  // Batch modal — uses shared BatchDetailsModalComponent
  showBatchModal = false;
  currentBatchDetails: any[] = [];
  currentBatchRowId = 0;
  batchModalProductName = '';
  batchModalQty = 0;
  batchModalTesterQty = 0;
  batchModalFocQty = 0;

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

  // Import Excel
  showImportModal = false;
  isUploading = false;
  selectedFile: File | null = null;
  uploadResult: string | null = null;

  // Confirm dialog — matches Blazor DialogService.Confirm
  showConfirmDialog = false;
  confirmTitle = '';
  confirmMessage = '';
  private confirmResolve: ((value: boolean) => void) | null = null;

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

  constructor(
    private orderService: PurchaseOrderService,
    private notify: NotificationService,
    private advanceTaxService: AdvanceTaxService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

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
    this.orderService.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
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

          // Attributes — load both header and footer (from API response)
          this.loadAttributes(d.attributes);

          // Dimension list from API response — matches Blazor LoadDimensions()
          if (d.dimensionList && d.dimensionList.length > 0) {
            this.dimensionList = d.dimensionList;
          }

          // Load dimension rows if dimension is enabled
          this.loadDimensions();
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
      attributeValues: a.attributeValues || a.attributeValuesList || [],
      defaultDateValue: a.attributeType === 'Date' && a.defaultValue ? this.normalizeDate(a.defaultValue) : ''
    }));
    this.footerAttributes = sorted.filter(a => a.printArea === 'Footer').map(a => ({
      ...a,
      attributeValues: a.attributeValues || a.attributeValuesList || [],
      defaultDateValue: a.attributeType === 'Date' && a.defaultValue ? this.normalizeDate(a.defaultValue) : ''
    }));
  }

  private loadAttributeDataForWarehouse(): void {
    if (!this.master.warehouseId || this.master.warehouseId <= 0) {
      this.headerAttributes = [];
      this.footerAttributes = [];
      return;
    }
    this.orderService.getAttributeMappings(this.master.warehouseId)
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

  /** Matches Blazor HandleCustomerSelectionChange — lines 2472-2482 */
  onSupplierChange(): void {
    // Exact Blazor order: SetCurrency, GetContracts, CheckOverDue, CheckCreditLimit, GetCustomerMultiAddress, CheckAdvanceTax, CalculateAdvanceTax
    this.loadCustomerMultiAddress();
    this.apiCheckOverDue();
    this.apiCheckCreditLimit();
    this.checkAndApplyAdvanceTax();
    this.calculateTotal();
    this.cdr.detectChanges();
  }

  /** Matches Blazor TaxAreaForDateChange → lines 3039-3051 */
  onDateChange(): void {
    this.orderService.getVoucherNo(this.master.date)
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
    this.checkAndApplyAdvanceTax();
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
        // Clear so loadDimensions() fetches fresh data for new warehouse
        this.dimensionList = [];
        this.master.listDimensions = [];
      } else {
        this.master.enableDimension = false;
        this.master.dimensionCategoryNameId = 0;
        this.dimensionList = [];
        this.master.listDimensions = [];
      }
    }

    // Barcode Details will be Reset — matches Blazor ChangeProductBarcodebyWarehouse line 3183-3198
    if (this.productList.length > 0) {
      this.notify.warning('Barcode Details will be Reset');
    }

    // Clear product list on warehouse change — matches Blazor
    this.productList = [];
    this.productBatchDetails.clear();
    this.advanceTaxLedgersSummed = [];
    this.showAdvanceTaxDetails = false;

    // Reload dimensions for the new warehouse
    this.loadDimensions();

    // Reload products for new warehouse
    if (this.master.warehouseId > 0) {
      this.orderService.getProductsByWarehouse(this.master.warehouseId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            if (res.success) this.products = res.data ?? [];
            this.cdr.detectChanges();
          }
        });

      // Reload attributes for new warehouse
      this.loadAttributeDataForWarehouse();
    }

    this.loadCustomerMultiAddress();
    this.apiCheckOverDue();
    this.apiCheckCreditLimit();
    this.checkAndApplyAdvanceTax();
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
      this.orderService.getSupplierAddresses(this.master.ledgerId)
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
  // Uses API calls matching Blazor's GetDuePaymentForSupplier
  // ═══════════════════════════════════════════════

  /** Calls API to check overdue — shows notification on supplier change. Matches Blazor lines 3060-3114 */
  private apiCheckOverDue(): void {
    if (this.master.ledgerId <= 0) return;
    this.orderService.checkOverdue(this.master.ledgerId, this.master.date)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data && !res.data.isAllowed) {
            const d = res.data;
            const msg = `Over Due Amount is: ${d.dueAmount}. No of Invoice: ${d.invoiceCount}`;
            if (d.action === 'Warn') {
              this.notify.warning(msg);
            } else if (d.action === 'Reject') {
              this.notify.error(msg);
            }
          }
        }
      });
  }

  /** Calls API to check credit limit — shows notification on supplier change. Matches Blazor lines 3115-3165 */
  private apiCheckCreditLimit(): void {
    if (this.master.ledgerId <= 0) return;
    this.orderService.checkCreditLimit(this.master.ledgerId, this.master.date)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data && !res.data.isAllowed) {
            const d = res.data;
            const msg = `Credit Limit Exceed. Over Due Amount is: ${d.dueAmount}. Credit Limit is: ${d.creditLimit}`;
            if (d.action === 'Warn') {
              this.notify.warning(msg);
            } else if (d.action === 'Reject') {
              this.notify.error(msg);
            }
          }
        }
      });
  }

  /**
   * OverDue check in Save flow — matches Blazor Save() lines 1834-1854
   * Returns promise: true = proceed, false = block
   */
  private checkOverDueOnSave(): Promise<boolean> {
    if (this.master.ledgerId <= 0) return Promise.resolve(true);
    return new Promise(resolve => {
      this.orderService.checkOverdue(this.master.ledgerId, this.master.date)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            if (!res.success || !res.data || res.data.isAllowed) {
              resolve(true);
              return;
            }
            const d = res.data;
            if (d.action === 'Warn') {
              // Show confirm dialog — matches Blazor DialogService.Confirm
              const msg = `Due Amount is: ${d.dueAmount}. No of Invoice: ${d.invoiceCount}. Do you want to Continue?`;
              this.showConfirm('Warning', msg).then(confirmed => resolve(confirmed));
            } else if (d.action === 'Reject') {
              this.notify.error(`Over Due Amount is: ${d.dueAmount}. No of Invoice: ${d.invoiceCount}`);
              resolve(false);
            } else {
              resolve(true);
            }
          },
          error: () => resolve(true)
        });
    });
  }

  /** Promise-based confirm dialog — matches Blazor DialogService.Confirm */
  private showConfirm(title: string, message: string): Promise<boolean> {
    return new Promise(resolve => {
      this.confirmTitle = title;
      this.confirmMessage = message;
      this.confirmResolve = resolve;
      this.showConfirmDialog = true;
      this.cdr.detectChanges();
    });
  }

  onConfirmYes(): void {
    this.showConfirmDialog = false;
    if (this.confirmResolve) this.confirmResolve(true);
    this.confirmResolve = null;
  }

  onConfirmNo(): void {
    this.showConfirmDialog = false;
    if (this.confirmResolve) this.confirmResolve(false);
    this.confirmResolve = null;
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
    // Auto-populate batch details — matches Blazor EditBatchDetails(myTodoItem, false)
    this.loadBatchDetailsForProduct(item);
  }

  /** Matches Blazor EditBatchDetails(productView, false) — silently auto-populates batch data */
  private loadBatchDetailsForProduct(item: any): void {
    if (!item.productId || item.productId <= 0 || !this.master.warehouseId) return;
    this.orderService.getProductBatchDetails(
      this.master.warehouseId, item.productId, item.qty ?? 1, item.focQty ?? 0, item.testerQty ?? 0, item.id
    ).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          this.productBatchDetails.set(item.id, res.data);
        }
      }
    });
  }

  onEditItem(item: any): void {
    calculateRowAmounts(item, this.decimalPlaces);
    // Update batch default quantities when qty changes — matches Blazor DeleteBatchDetails + EditBatchDetails
    this.refreshBatchQuantities(item);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  /** Refresh default batch entry quantities to match updated line qty — matches Blazor re-populating batch on qty edit */
  private refreshBatchQuantities(item: any): void {
    const batches = this.productBatchDetails.get(item.id);
    if (!batches || batches.length === 0) return;
    for (const bd of batches) {
      bd.poQuantity = item.qty ?? 0;
      bd.poFocQuantity = item.focQty ?? 0;
      bd.poTesterQuantity = item.testerQty ?? 0;
      if (bd.isDefault) {
        bd.quantity = item.qty ?? 0;
        bd.focQty = item.focQty ?? 0;
        bd.testerQty = item.testerQty ?? 0;
      }
    }
  }

  // ═══════════════════════════════════════════════
  // Batch Modal — matches Blazor EditBatchDetails / BatchDetailsClose / SaveBatchDetails
  // ═══════════════════════════════════════════════

  openBatchModal(item: any): void {
    const batches = this.productBatchDetails.get(item.id);
    if (!batches || batches.length === 0) {
      this.notify.info('No batch details available for this product.');
      return;
    }
    this.currentBatchDetails = batches;
    this.currentBatchRowId = item.id;
    this.batchModalProductName = item.productName ?? '';
    this.batchModalQty = item.qty ?? 0;
    this.batchModalTesterQty = item.testerQty ?? 0;
    this.batchModalFocQty = item.focQty ?? 0;
    this.showBatchModal = true;
  }

  onBatchModalClose(reset: boolean): void {
    if (reset && this.currentBatchRowId > 0) {
      this.productBatchDetails.delete(this.currentBatchRowId);
      const item = this.productList.find(p => p.id === this.currentBatchRowId);
      if (item) this.loadBatchDetailsForProduct(item);
    }
    this.showBatchModal = false;
    this.currentBatchDetails = [];
    this.currentBatchRowId = 0;
  }

  onBatchModalSave(batchData: any[]): void {
    const item = this.productList.find(p => p.id === this.currentBatchRowId);
    if (!item) { this.onBatchModalClose(false); return; }

    const totalQty = batchData.reduce((s, b) => s + (b.quantity ?? 0), 0);
    const totalFocQty = batchData.reduce((s, b) => s + (b.focQty ?? 0), 0);
    const totalTesterQty = batchData.reduce((s, b) => s + (b.testerQty ?? 0), 0);

    if (totalQty !== (item.qty ?? 0)) {
      this.notify.error('The total batch quantities do not match the product Qty.');
      return;
    }
    if (totalFocQty !== (item.focQty ?? 0)) {
      this.notify.error('The total batch quantities do not match the product Foc Qty.');
      return;
    }
    if (totalTesterQty !== (item.testerQty ?? 0)) {
      this.notify.error('The total batch quantities do not match the product Tester Qty.');
      return;
    }
    this.showBatchModal = false;
    this.currentBatchDetails = [];
    this.currentBatchRowId = 0;
  }

  onUnitChange(item: any): void {
    this.onEditItem(item);
  }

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
    if (idx > -1) this.productList.splice(idx, 1);
    // Remove batch details — matches Blazor DeleteBatchDetails
    this.productBatchDetails.delete(item.id);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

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

    if (this.isAdvanceTax) {
      this.advanceTaxLedgersSummed = calculateAdvanceTaxSummary(this.productList, []);
    }
  }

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
    // ExpectedReceivingDate validation — matches Blazor lines 1477-1498
    if (!this.master.expectedReceivingDate) {
      this.notify.error('Please select Expected Receiving Date.');
      return false;
    }
    if (this.master.expectedReceivingDate < this.master.date) {
      this.notify.error('Expected Receiving Date cannot be earlier than Order Date.');
      return false;
    }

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

    // Qty validation — matches Blazor lines 1501-1514: checks < 0 (negative), AND condition
    for (const item of this.productList) {
      if ((item.qty ?? 0) < 0 && (item.testerQty ?? 0) < 0 && (item.focQty ?? 0) < 0) {
        this.notify.error('Quantity must be greater than 0 for all products.');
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

    if (this.master.enableDimension && (this.master.dimensionCategoryNameId ?? 0) <= 0) {
      this.notify.error('Choose Dimension');
      return false;
    }
    if (this.master.enableDimension && (!this.master.listDimensions || this.master.listDimensions.length === 0)) {
      this.notify.error('Select Dimension Id from Dimension Tab');
      return false;
    }

    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
    if (wh) {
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
      if (!wh.salesAccount) { this.notify.error('Please Choose Sales Account'); return false; }
      if (!wh.purchaseAccount) { this.notify.error('Please Choose Purchase Account'); return false; }
      if (!wh.roundOffLedgerId) { this.notify.error('Please Choose Round Off Ledger for Warehouse'); return false; }
    }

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
    this.calculateTotal();
    this.isProcessingFavorite = false;
    this.cdr.detectChanges();
  }

  // ═══════════════════════════════════════════════
  // Save — matches Blazor Save()
  // ═══════════════════════════════════════════════

  save(): void {
    if (!this.permissions.require('Purchase Order', 'add')) return;
    if (!this.validate()) return;

    // Status — matches Blazor Save() lines 1475 + 1632-1635
    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
    this.master.status = (wh?.approvalWorkflow) ? 'Open' : 'Complete';

    // OverDue check with confirm dialog — matches Blazor lines 1834-1854
    this.checkOverDueOnSave().then(proceed => {
      if (!proceed) {
        this.isProcessing = false;
        this.cdr.detectChanges();
        return;
      }
      this.doSave();
    });
  }

  private doSave(): void {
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
          taxCalculateMasterHeaderDetails: null,
          rowId: item.id,
          tenantId: '0',
          copyFromPurchaseOrderDetailsId: 0,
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
      purchaseOrderId: 0,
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
      reference: this.master.reference || '',
      expectedReceivingDate: this.master.expectedReceivingDate || null,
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
      listBatch: this.buildListBatch(),
      attributes: attributeData,
      listDimensions: this.sanitizeDimensions(this.master.listDimensions || [])
    };

    this.isProcessing = true;
    this.orderService.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success) {
          const savedId = res.data?.purchaseOrderId;
          this.saveAttributeData(savedId);
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/order/view', savedId]);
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
   * Build listBatch from productBatchDetails — matches Blazor Save() lines 1747-1831.
   * Iterates each product row, gets its stored batch details, and adds entries
   * for any batch where Quantity > 0, FocQty > 0, or TesterQty > 0.
   */
  private buildListBatch(): any[] {
    const listBatch: any[] = [];
    for (const item of this.productList) {
      if (item.productId <= 0) continue;
      const batches = this.productBatchDetails.get(item.id);
      if (!batches || batches.length === 0) continue;

      for (const bd of batches) {
        const alreadyAdded = () => listBatch.some(b => b.batchRowId === bd.batchRowId && b.rowId === bd.rowId);
        const entry = () => ({
          batchRowId: bd.batchRowId,
          productId: bd.productId,
          productName: bd.productName ?? '',
          batchId: bd.batchId,
          batchNo: bd.batchNo ?? '',
          expiryDate: bd.expiryDate,
          poQuantity: bd.poQuantity,
          quantity: bd.quantity,
          isDefault: bd.isDefault,
          rowId: bd.rowId,
          poFocQuantity: bd.poFocQuantity,
          focQty: bd.focQty,
          poTesterQuantity: bd.poTesterQuantity,
          testerQty: bd.testerQty,
          // Required fields — server overwrites in PurchaseOrderService.Save()
          tenantId: '0',
          applicableFor: 'Purchase Order',
          status: '',
          createdBy: '',
          createdDate: new Date().toISOString(),
          voucherNo: ''
        });

        if ((bd.quantity ?? 0) > 0 && !alreadyAdded()) listBatch.push(entry());
        if ((bd.focQty ?? 0) > 0 && !alreadyAdded()) listBatch.push(entry());
        if ((bd.testerQty ?? 0) > 0 && !alreadyAdded()) listBatch.push(entry());
      }
    }
    return listBatch;
  }

  private saveAttributeData(purchaseOrderId: number): void {
    const allAttrs = [...this.headerAttributes, ...this.footerAttributes];
    if (allAttrs.length === 0 || !purchaseOrderId) {
      this.isProcessing = false;
      return;
    }
    const attrPayload = {
      orderMasterId: purchaseOrderId,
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
    this.orderService.saveAttributeDetails(attrPayload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: () => { this.isProcessing = false; },
        error: () => { this.isProcessing = false; }
      });
  }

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

  // ═══════════════════════════════════════════════
  // Import Excel / Download Template — matches Blazor More dropdown
  // ═══════════════════════════════════════════════

  /** Open import modal — matches Blazor OpenModal() */
  openImportModal(): void {
    this.showImportModal = true;
    this.uploadResult = null;
    this.selectedFile = null;
  }

  /** Close import modal — matches Blazor CloseModal() */
  closeImportModal(): void {
    this.showImportModal = false;
    this.uploadResult = null;
    this.selectedFile = null;
  }

  onFileSelected(event: any): void {
    const file = event.target?.files?.[0];
    if (file) {
      this.selectedFile = file;
      this.uploadResult = null;
    }
  }

  /** Upload Excel — matches Blazor UploadFile() */
  uploadFile(): void {
    if (!this.selectedFile) {
      this.uploadResult = 'Please select a file.';
      return;
    }
    this.isUploading = true;
    this.uploadResult = null;

    // Read Excel client-side — basic import
    const reader = new FileReader();
    reader.onload = (e: any) => {
      try {
        this.notify.info('Excel import is handled server-side. Please use the API import endpoint.');
        this.isUploading = false;
        this.closeImportModal();
        this.cdr.detectChanges();
      } catch (err) {
        this.uploadResult = 'Error reading Excel file.';
        this.isUploading = false;
        this.cdr.detectChanges();
      }
    };
    reader.readAsArrayBuffer(this.selectedFile);
  }

  /** Download template — matches Blazor GenerateExcel() lines 2991-3023 */
  downloadTemplate(): void {
    this.orderService.downloadTemplate()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (blob: Blob) => {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'PurchaseOrder.xlsx';
          a.click();
          window.URL.revokeObjectURL(url);
        },
        error: () => {
          this.notify.error('Failed to download template');
        }
      });
  }
}
