import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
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
 * Purchase Order Edit — matches Blazor PurchaseOrderEdit.razor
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
 * - Reference No + Expected Receiving Date fields (PO-specific)
 * - Line validation before delete/qty change
 */
@Component({
  selector: 'app-purchase-order-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, BatchDetailsModalComponent, DimensionSelectorComponent, AttributeAccordionComponent],
  templateUrl: './purchase-order-edit.component.html',
  styleUrls: ['./purchase-order-edit.component.scss']
})
export class PurchaseOrderEditComponent implements OnInit, OnDestroy {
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

  // Batch details per product row — matches Blazor Dictionary<int, List<OrderBatchDetails>> productBatchDetails
  productBatchDetails: Map<number, any[]> = new Map();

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

  // Batch modal — uses shared BatchDetailsModalComponent
  showBatchModal = false;
  currentBatchDetails: any[] = [];
  currentBatchRowId = 0;
  batchModalProductName = '';
  batchModalQty = 0;
  batchModalTesterQty = 0;
  batchModalFocQty = 0;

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
    private orderService: PurchaseOrderService,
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
    this.orderService.getEditData(id).pipe(takeUntil(this.destroy$)).subscribe({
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

          // Ensure master has companyCurrencyId
          if (!this.master.companyCurrencyId) {
            this.master.companyCurrencyId = this.companyCurrencyId;
          }

          // Map product list
          this.productList = (d.details ?? []).map((item: any, idx: number) => ({
            ...emptyLineItem(idx + 1),
            ...item,
            id: idx + 1
          }));

          // Initialize listDimensions
          if (!this.master.listDimensions) {
            this.master.listDimensions = [];
          }

          // Normalize dates
          if (this.master.date) {
            this.master.date = this.normalizeDate(this.master.date);
          }
          if (this.master.expectedReceivingDate) {
            this.master.expectedReceivingDate = this.normalizeDate(this.master.expectedReceivingDate);
          }

          // Attributes — load via dedicated endpoint
          this.loadAttributeDataOnEdit();

          // Multi-address
          this.loadCustomerMultiAddress();

          // Load dimension rows if dimension is enabled
          this.loadDimensions();

          this.calculateTotal();
          this.checkAndApplyAdvanceTax();

          // Auto-populate batch details for existing products — matches Blazor PopulateBatchDetailsInitially
          for (const item of this.productList) {
            if (item.productId > 0) {
              this.loadBatchDetailsForProduct(item);
            }
          }
        }
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingPage = false;
        this.cdr.detectChanges();
        this.notify.error('Failed to load order data');
      }
    });
  }

  private loadAttributeDataOnEdit(): void {
    if (!this.master?.warehouseId || this.master.warehouseId <= 0) {
      this.headerAttributes = [];
      this.footerAttributes = [];
      return;
    }
    this.orderService.getAttributeMappings(this.master.warehouseId, this.master.purchaseOrderId)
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

  private loadAttributeData(): void {
    if (!this.master?.warehouseId || this.master.warehouseId <= 0) {
      this.headerAttributes = [];
      this.footerAttributes = [];
      return;
    }
    this.orderService.getAttributeMappings(this.master.warehouseId)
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
      // Normalize: API returns attributeValuesList from C# AttributeValuesList
      attributeValues: a.attributeValues || a.attributeValuesList || [],
      defaultDateValue: a.attributeType === 'Date' && a.defaultValue ? this.normalizeDate(a.defaultValue) : ''
    }));
    this.footerAttributes = sorted.filter(a => a.printArea === 'Footer').map(a => ({
      ...a,
      attributeValues: a.attributeValues || a.attributeValuesList || [],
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
      if (item.purchaseOrderDetailsId > 0) {
        this.deleteNo.push({ purchaseOrderDetailsId: item.purchaseOrderDetailsId });
      }
    }
    this.productList = [];
    this.productBatchDetails.clear();
    this.advanceTaxLedgersSummed = [];
    this.showAdvanceTaxDetails = false;

    // Reload dimensions for the new warehouse
    this.loadDimensions();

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
      this.orderService.getSupplierAddresses(this.master.ledgerId)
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
      purchaseOrderDetailsId: 0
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

  onEditItem(item: any): void {
    calculateRowAmounts(item, this.decimalPlaces);
    // Update batch default quantities when qty changes
    this.refreshBatchQuantities(item);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  /** Refresh default batch entry quantities to match updated line qty */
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
      if (item.purchaseOrderDetailsId > 0) {
        this.deleteNo.push({ purchaseOrderDetailsId: item.purchaseOrderDetailsId });
      }
    }
    // Remove batch details
    this.productBatchDetails.delete(item.id);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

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
  // Save — matches Blazor PurchaseOrderEdit Save()
  // ═══════════════════════════════════════════════

  save(): void {
    if (!this.permissions.require('Purchase Order', 'edit')) return;
    if (!this.validate()) return;

    const listOrder: any[] = [];
    for (const item of this.productList) {
      if (item.productId > 0) {
        listOrder.push({
          purchaseOrderId: this.master.purchaseOrderId,
          purchaseOrderDetailsId: item.purchaseOrderDetailsId || 0,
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
          taxCalculateMasterHeaderDetails: null,
          rowId: item.id,
          tenantId: '0',
          copyFromPurchaseOrderDetailsId: item.copyFromPurchaseOrderDetailsId || 0,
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
      purchaseOrderId: this.master.purchaseOrderId,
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
      reference: this.master.reference || '',
      expectedReceivingDate: this.master.expectedReceivingDate || null,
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
      listBatch: this.buildListBatch(),
      listDelete: this.deleteNo,
      attributes: attributeData,
      listDimensions: this.sanitizeDimensions(this.master.listDimensions || [])
    };

    this.isProcessing = true;
    this.orderService.update(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success) {
          this.saveAttributeData();
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/order/view', this.master.purchaseOrderId]);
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
          orderBatchDetailsID: bd.orderBatchDetailsID || 0,
          // Required fields — server overwrites in PurchaseOrderService.Update()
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

  private saveAttributeData(): void {
    const allAttrs = [...this.headerAttributes, ...this.footerAttributes];
    if (allAttrs.length === 0 || !this.master.purchaseOrderId) {
      this.isProcessing = false;
      return;
    }
    const attrPayload = {
      orderMasterId: this.master.purchaseOrderId,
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
}
