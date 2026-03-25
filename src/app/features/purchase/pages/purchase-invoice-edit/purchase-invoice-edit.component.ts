import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { AdvanceTaxService } from '@core/services/advance-tax.service';
import { PermissionService } from '@core/services/permission.service';
import { PurchaseInvoiceService } from '../../services/purchase-invoice.service';
import { SearchableSelectComponent, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import { BatchDetailsModalComponent } from '@shared/components/batch-details-modal/batch-details-modal.component';
import { DimensionSelectorComponent } from '@shared/components/dimension-selector/dimension-selector.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';
import {
  PurchaseLineItem, SupplierLookup, TaxLookup,
  WarehouseLookup, UnitLookup, ProductLookup, SalePurchPerson,
  BatchLookup, CompanyInfo, GeneralSettingInfo,
  SupplierAddress, OrderBatchDetail, TdsMasterLookup, CurrencyLookup,
  ProductBarcodeInfo, PurchaseAsnLookup, PostedGrnLookup,
  DimensionCategoryLookup, AttributeMasterDetail, DimensionRowView,
  emptyLineItem, calculateRowAmounts, calculatePurchaseTotals,
  calculateAdvanceTaxSummary, AdvanceTaxLedger
} from '@core/models/purchase.models';

/**
 * Purchase Invoice Edit — matches Blazor PurchaseInvoiceEdit.razor
 *
 * Key differences from Add:
 * - Loads existing invoice data on init via getEditData API
 * - Server-side security: API validates returnStatus, TDS/AdvanceTax reco, migrationId
 * - Client-side security: Validates on load + blocks direct URL access
 * - Tracks deleted line items (listDelete) for DB removal
 * - Approval workflow: disables supplier/warehouse/product changes when approvalWorkFlow=true
 * - Draft→Approved: generates new VoucherNo. Approved→Approved: keeps existing VoucherNo
 * - Cancel navigates to view page, not list page
 */
@Component({
  selector: 'app-purchase-invoice-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, BatchDetailsModalComponent, DimensionSelectorComponent, AttributeAccordionComponent],
  templateUrl: './purchase-invoice-edit.component.html',
  styleUrls: ['./purchase-invoice-edit.component.scss']
})
export class PurchaseInvoiceEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isSavingDraft = false;
  isSavingApprove = false;
  loadError = '';

  // ── Route param ──
  invoiceId = 0;

  // ── Lookups ──
  suppliers: SupplierLookup[] = [];
  taxes: TaxLookup[] = [];
  warehouses: WarehouseLookup[] = [];
  units: UnitLookup[] = [];
  allBatches: BatchLookup[] = [];
  products: ProductLookup[] = [];
  salePurchPersons: SalePurchPerson[] = [];
  tdsMasters: TdsMasterLookup[] = [];
  currencies: CurrencyLookup[] = [];
  company!: CompanyInfo;
  generalSetting!: GeneralSettingInfo;

  // ── Advance Tax — matches Blazor isAdvanceTax + CalculateAdvanceTax ──
  isAdvanceTax = false;
  showAdvanceTaxDetails = false;
  advanceTaxLedgersSummed: AdvanceTaxLedger[] = [];

  // ── Master (header) — loaded from existing invoice ──
  purchaseMasterId = 0;
  voucherNo = '';
  voucherTypeId = 0;
  serialNo = '';
  ledgerId = 0;
  warehouseId = 0;
  voucherDate = '';
  dueDate = '';
  vendorInvoiceNo = '';
  reference = '';
  salePersonId = 0;
  narration = '';
  disPer = 0;
  paymentStatus = '';
  currencyExchangeRate = 1;
  currencySymbol = '';
  currencyId = 0;
  companyCurrencyId = 0;
  financialYearId = 0;
  companyRCurrencyId = 0;
  purchaseOrderMasterId = 0;
  asnMasterId = 0;
  grnMasterId = 0;

  // ── ASN / GRN lookups — matches Blazor listPurchaseASN / listPostedGRN ──
  listPurchaseASN: PurchaseAsnLookup[] = [];
  listPostedGRN: PostedGrnLookup[] = [];

  // ── Dimension — matches Blazor EnableDimension + dimensionList + DimensionSetSelectorComponent ──
  enableDimension = false;
  dimensionCategoryNameId = 0;
  dimensionList: DimensionCategoryLookup[] = [];
  listDimensions: DimensionRowView[] = [];

  // ── Header/Footer Attributes — matches Blazor listAllAttributeMaster ──
  listAllAttributeMaster: AttributeMasterDetail[] = [];

  // ── Currency Info accordion — matches Blazor CurrencySelectorComponent ──
  showCurrencyAccordion = false;

  // ── Computed totals ──
  totalAmount = 0;
  netAmounts = 0;
  totalTax = 0;
  totalTdsAmount = 0;
  grandTotal = 0;
  roundOff = 0;

  /** Advance tax round-off — matches Blazor: roundOffAmount = master.TotalTax - listAdvanceTaxLedgerSummed.Sum(td => td.TaxAmount) */
  get advanceTaxRoundOff(): number {
    if (!this.isAdvanceTax || this.advanceTaxLedgersSummed.length === 0) return 0;
    const summedTax = this.advanceTaxLedgersSummed.reduce((s, a) => s + (a.taxAmount || 0), 0);
    return Math.round((this.totalTax - summedTax) * 100) / 100;
  }
  get advanceTaxTotal(): number {
    return this.advanceTaxLedgersSummed.reduce((s, a) => s + (a.taxAmount || 0), 0);
  }

  // ── Line items ──
  lineItems: PurchaseLineItem[] = [];
  private nextItemId = 1;

  // ── Deleted items — matches Blazor deleteNo / listDelete ──
  private deletedDetailIds: number[] = [];

  // ── Feature toggles (from warehouse config) ──
  showTesterQtyColumn = false;
  showFOCQtyColumn = false;

  // ── Approval workflow — matches Blazor approvalWorkFlow / disabledByapprovalWorkFlow ──
  approvalWorkFlow = false;
  disabledByApprovalWorkFlow = false;

  // ── Grid column definitions ──
  supplierColumns: ColumnDef[] = [
    { field: 'ledgerName', header: 'Supplier Name', width: '260px' },
    { field: 'balance', header: 'Balance', width: '140px' }
  ];
  productColumns: ColumnDef[] = [
    { field: 'skuNo', header: 'SKU No', width: '140px' },
    { field: 'productName', header: 'Product Name', width: '140px' },
    { field: 'currentStock', header: 'Stock', width: '100px' },
    { field: 'type', header: 'Type', width: '80px' },
    { field: 'nonInventory', header: 'NonInventory', width: '80px', format: (v: any) => v ? 'Yes' : 'No' }
  ];
  addressColumns: ColumnDef[] = [
    { field: 'addressType', header: 'Address Type', width: '140px' },
    { field: 'addressName', header: 'Address Name', width: '200px' }
  ];

  // ── Batch details modal ──
  showBatchModal = false;
  batchDetails: OrderBatchDetail[] = [];
  batchModalProductName = '';
  batchModalQty = 0;
  batchModalTesterQty = 0;
  batchModalFocQty = 0;
  private batchModalRowId = 0;
  productBatchDetails: Map<number, OrderBatchDetail[]> = new Map();

  // ── Supplier TDS ──
  supplierTdsLiable = false;
  tdsPercent = 0;
  tdsCessPercent = 0;
  tdsSurchargePercent = 0;

  // ── Multi-address ──
  supplierAddresses: SupplierAddress[] = [];
  showMultiAddress = false;
  shipAddressName = '';
  billAddressName = '';
  isMultiAddress = false;

  get filteredShipAddresses(): SupplierAddress[] {
    return this.supplierAddresses.filter(a => a.addressType === 'Ship' || a.addressType === 'Both');
  }
  get filteredBillAddresses(): SupplierAddress[] {
    return this.supplierAddresses.filter(a => a.addressType === 'Bill' || a.addressType === 'Both');
  }
  get selectedShipAddress(): SupplierAddress | undefined {
    return this.supplierAddresses.find(a => a.addressName === this.shipAddressName);
  }
  get selectedBillAddress(): SupplierAddress | undefined {
    return this.supplierAddresses.find(a => a.addressName === this.billAddressName);
  }

  get isDraft(): boolean { return this.paymentStatus === 'Draft'; }
  get isApproved(): boolean { return this.paymentStatus === 'Approved'; }

  constructor(
    private purchaseService: PurchaseInvoiceService,
    private notify: NotificationService,
    private advanceTaxService: AdvanceTaxService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.invoiceId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.invoiceId <= 0) {
      this.loadError = 'Invalid invoice ID';
      this.isLoading = false;
      return;
    }
    this.loadEditData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ════════════════════════════════════════════════════════
  // Data Loading — matches Blazor LoadData()
  // ════════════════════════════════════════════════════════

  private loadEditData(): void {
    this.isLoading = true;
    this.loadError = '';
    this.purchaseService.getEditData(this.invoiceId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (!res.success) {
          this.loadError = res.message || 'Cannot edit this invoice';
          this.isLoading = false;
          this.cdr.detectChanges();
          return;
        }
        const d = res.data;
        this.populateFromEditData(d);
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        const msg = err?.error?.message || err?.message || '';
        this.loadError = msg.includes('Timeout') || msg.includes('timeout')
          ? 'Server is taking too long to respond. Please try again.'
          : 'Failed to load invoice data';
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /** Retry loading edit data — exposed for template retry button */
  retryLoad(): void {
    this.loadEditData();
  }

  private populateFromEditData(d: any): void {
    // Lookups
    this.suppliers = d.suppliers ?? [];
    this.taxes = d.taxes ?? [];
    this.warehouses = d.warehouses ?? [];
    this.units = d.units ?? [];
    this.allBatches = d.batches ?? [];
    this.products = d.products ?? [];
    this.salePurchPersons = d.salePurchPersons ?? [];
    this.tdsMasters = d.tdsMasters ?? [];
    this.currencies = d.currencies ?? [];
    this.company = d.company;
    this.generalSetting = d.generalSetting;

    // Warehouse flags
    this.isAdvanceTax = d.isAdvanceTax ?? false;
    this.approvalWorkFlow = d.approvalWorkFlow ?? false;
    this.disabledByApprovalWorkFlow = this.approvalWorkFlow;

    // Master header — matches Blazor LoadData → master = await _purchase.GetbyId(id)
    const m = d.master;
    this.purchaseMasterId = m.purchaseMasterId;
    this.voucherNo = m.voucherNo ?? '';
    this.voucherTypeId = m.voucherTypeId ?? 0;
    this.serialNo = m.serialNo ?? '';
    this.ledgerId = m.ledgerId ?? 0;
    this.warehouseId = m.warehouseId ?? 0;
    this.voucherDate = m.date ? m.date.split('T')[0] : '';
    this.dueDate = m.dueDate ? m.dueDate.split('T')[0] : '';
    this.vendorInvoiceNo = m.vendorInvoiceNo ?? '';
    this.reference = m.reference ?? '';
    this.salePersonId = m.salePersonId ?? 0;
    this.narration = m.narration ?? '';
    this.disPer = m.disPer ?? 0;
    this.paymentStatus = m.paymentStatus ?? 'Draft';
    this.currencyExchangeRate = m.currencyExchangeRate ?? 1;
    this.currencySymbol = m.currencySymbol || this.company?.currencySymbol || '';
    this.currencyId = m.currencyId ?? 0;
    this.companyCurrencyId = this.company?.currencyId ?? 0;
    this.financialYearId = m.financialYearId ?? this.company?.financialYearId ?? 0;
    this.companyRCurrencyId = this.company?.rCurrencyId ?? 0;
    this.purchaseOrderMasterId = m.purchaseOrderMasterId ?? 0;
    this.asnMasterId = m.asnMasterId ?? 0;
    this.grnMasterId = m.grnMasterId ?? 0;

    this.showTesterQtyColumn = m.enableTester ?? false;
    this.showFOCQtyColumn = m.enableFOC ?? false;

    // Dimension — matches Blazor: if (master.EnableDimension == true)
    this.enableDimension = m.enableDimension ?? false;
    this.dimensionCategoryNameId = m.dimensionCategoryNameId ?? 0;

    // ASN / GRN — loaded from edit data (always read-only in edit)
    this.listPurchaseASN = d.listPurchaseASN ?? [];
    this.listPostedGRN = d.listPostedGRN ?? [];

    // Line items — matches Blazor LoadData lines 1352-1354: reassign Id sequentially
    const rawProducts = d.productList ?? [];
    this.lineItems = rawProducts.map((p: any, idx: number) => this.mapProductToLineItem(p, idx + 1));
    this.nextItemId = this.lineItems.length > 0 ? Math.max(...this.lineItems.map(i => i.id)) + 1 : 1;

    // Supplier TDS
    this.applySupplierTds();

    // Multi-address
    this.loadSupplierAddressesFromEdit(m);

    // Recalculate everything — matches Blazor LoadData → CalculateTotal
    this.recalculateAll();

    // Populate batch details from saved data — matches Blazor PopulateBatchDetailsInitially
    // Uses listOrderBatchDetails from the API response (saved batch data from DB)
    this.populateBatchDetailsFromSaved(rawProducts);

    // Check advance tax
    this.checkAndApplyAdvanceTax();

    // Load dimension categories — matches Blazor: if (master.EnableDimension == true) { dimensionList = ... }
    if (this.enableDimension) {
      this.loadDimensionCategories();
    }

    // Load attribute data on edit — matches Blazor LoadAttributeDataOnEdit()
    this.loadAttributeDataOnEdit();

    // Currency accordion — show if currencies are available
    this.showCurrencyAccordion = (this.currencies?.length ?? 0) > 0;
  }

  private mapProductToLineItem(p: any, seqId?: number): PurchaseLineItem {
    return {
      id: seqId ?? p.id ?? 0,
      productId: p.productId ?? 0,
      productName: p.productName ?? '',
      qty: p.qty ?? 0,
      testerQty: p.testerQty ?? 0,
      focQty: p.focQty ?? 0,
      unitId: p.unitId ?? 0,
      unitName: p.unitName ?? '',
      baseUnitId: p.baseUnitId ?? p.unitId ?? 0,
      purchaseRate: p.purchaseRate ?? 0,
      purchaseRateOriginal: (p.purchaseRate ?? 0) / (1 / (this.currencyExchangeRate || 1)),
      discount: p.discount ?? 0,
      discountAmount: p.discountAmount ?? 0,
      flatDiscount: this.disPer,
      taxId: p.taxId ?? 0,
      taxRate: p.taxRate ?? 0,
      taxAmount: p.taxAmount ?? 0,
      grossAmount: p.grossAmount ?? 0,
      netAmount: p.netAmount ?? 0,
      netAmountForTds: 0,
      amount: p.amount ?? 0,
      totalAmount: p.totalAmount ?? 0,
      batchId: p.batchId ?? 0,
      batchNo: p.batchNo ?? '',
      purchaseOrderDetailsId: p.purchaseOrderDetailsId ?? 0,
      tdsPercent: p.tdsPercent ?? 0,
      tdsAmount: p.tdsAmount ?? 0,
      tdsCessPercent: p.tdsCessPercent ?? 0,
      tdsCessAmount: p.tdsCessAmount ?? 0,
      tdsSurchargePercent: p.tdsSurchargePercent ?? 0,
      tdsSurchargeAmount: p.tdsSurchargeAmount ?? 0,
      purchaseAccountLedgerId: p.purchaseAccountLedgerId ?? 0,
      unitConversion: p.unitConversion ?? 1,
      noOfDecimalplaces: p.noOfDecimalplaces ?? 2,
      taxCalculateMasterHeaderId: p.taxCalculateMasterHeaderId ?? 0,
      taxCalculateMasterHeaderDetails: p.taxCalculateMasterHeaderDetails ?? null,
      advancePaymentRatio: 1,
      // Edit-specific: track the existing PurchaseDetailsId
      purchaseDetailsId: p.purchaseDetailsId ?? 0
    } as any;
  }

  private applySupplierTds(): void {
    const supplier = this.suppliers.find(s => s.ledgerId === this.ledgerId);
    if (supplier) {
      this.supplierTdsLiable = supplier.tdsLiable ?? false;
      if (this.supplierTdsLiable && supplier.tdsMasterID > 0) {
        const tdsMaster = this.tdsMasters.find(t => t.tdsMasterId === supplier.tdsMasterID);
        if (tdsMaster) {
          this.tdsPercent = tdsMaster.ratePercent ?? 0;
          this.tdsSurchargePercent = tdsMaster.surchargePercent ?? 0;
          this.tdsCessPercent = tdsMaster.secondaryAndHigherEducationCessPercent ?? 0;
        }
      }
    }
  }

  private loadSupplierAddressesFromEdit(m: any): void {
    this.isMultiAddress = m.isMultiAddress ?? false;
    this.shipAddressName = m.shipAddressName ?? '';
    this.billAddressName = m.billAddressName ?? '';

    const supplier = this.suppliers.find(s => s.ledgerId === this.ledgerId);
    const warehouse = this.warehouses.find(w => w.warehouseId === this.warehouseId);
    if (supplier?.isMultiAddress && warehouse?.enablePurchaseBillShipAddress && this.ledgerId > 0) {
      this.purchaseService.getSupplierAddresses(this.ledgerId).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res.success) {
            this.supplierAddresses = res.data ?? [];
            this.showMultiAddress = this.supplierAddresses.length > 0;
            this.cdr.detectChanges();
          }
        }
      });
    }
  }

  // ════════════════════════════════════════════════════════
  // Supplier Selection — matches Blazor HandleCustomerSelectionChange
  // ════════════════════════════════════════════════════════

  onSupplierChange(): void {
    const supplier = this.suppliers.find(s => s.ledgerId === this.ledgerId);
    if (!supplier) {
      this.supplierTdsLiable = false;
      this.tdsPercent = 0;
      this.tdsCessPercent = 0;
      this.tdsSurchargePercent = 0;
      this.supplierAddresses = [];
      this.showMultiAddress = false;
      this.recalculateAll();
      return;
    }

    this.supplierTdsLiable = supplier.tdsLiable ?? false;
    if (this.supplierTdsLiable && supplier.tdsMasterID > 0) {
      const tdsMaster = this.tdsMasters.find(t => t.tdsMasterId === supplier.tdsMasterID);
      if (tdsMaster) {
        this.tdsPercent = tdsMaster.ratePercent ?? 0;
        this.tdsSurchargePercent = tdsMaster.surchargePercent ?? 0;
        this.tdsCessPercent = tdsMaster.secondaryAndHigherEducationCessPercent ?? 0;
      }
    } else {
      this.tdsPercent = 0;
      this.tdsCessPercent = 0;
      this.tdsSurchargePercent = 0;
    }

    if (supplier.creditDays > 0) {
      const due = new Date(this.voucherDate);
      due.setDate(due.getDate() + supplier.creditDays);
      this.dueDate = due.toISOString().split('T')[0];
    }

    this.isMultiAddress = supplier.isMultiAddress ?? false;
    this.loadSupplierAddresses(supplier);
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  private loadSupplierAddresses(supplier: SupplierLookup): void {
    const warehouse = this.warehouses.find(w => w.warehouseId === this.warehouseId);
    if (supplier.isMultiAddress && warehouse?.enablePurchaseBillShipAddress) {
      this.purchaseService.getSupplierAddresses(supplier.ledgerId).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res.success) {
            this.supplierAddresses = res.data ?? [];
            this.showMultiAddress = this.supplierAddresses.length > 0;
            this.billAddressName = supplier.defaultBillAddressName ?? '';
            this.shipAddressName = supplier.defaultShipAddressName ?? '';
            this.cdr.detectChanges();
          }
        }
      });
    } else {
      this.supplierAddresses = [];
      this.showMultiAddress = false;
      this.billAddressName = '';
      this.shipAddressName = '';
    }
  }

  // ════════════════════════════════════════════════════════
  // Warehouse Selection — matches Blazor HandleWarehouseSelectionChange
  // ════════════════════════════════════════════════════════

  onWarehouseChange(): void {
    this.notify.warning('Barcode Details will be Reset');
    this.applyWarehouseDefaults();
    this.lineItems = [];
    this.productBatchDetails.clear();
    this.deletedDetailIds = [];
    this.advanceTaxLedgersSummed = [];
    this.showAdvanceTaxDetails = false;
    this.addLineItem();

    if (this.warehouseId > 0) {
      this.purchaseService.getProductsByWarehouse(this.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res.success) {
            this.products = res.data ?? [];
            this.cdr.detectChanges();
          }
        }
      });
    }

    if (this.ledgerId > 0) {
      const supplier = this.suppliers.find(s => s.ledgerId === this.ledgerId);
      if (supplier) this.loadSupplierAddresses(supplier);
    }

    this.recalculateAll();
  }

  private applyWarehouseDefaults(): void {
    const warehouse = this.warehouses.find(w => w.warehouseId === this.warehouseId);
    if (warehouse) {
      this.showTesterQtyColumn = warehouse.enableTesterQty ?? false;
      this.showFOCQtyColumn = warehouse.enableFOCQty ?? false;
      this.salePersonId = warehouse.defaultPurchasePersonId ?? 0;
      this.isAdvanceTax = warehouse.isAdvanceTax ?? false;
    }
  }

  // ════════════════════════════════════════════════════════
  // Line Items — matches Blazor product management
  // ════════════════════════════════════════════════════════

  addLineItem(): void {
    this.lineItems.push(emptyLineItem(this.nextItemId++));
  }

  onProductChange(item: PurchaseLineItem): void {
    const isDuplicate = this.lineItems.some(
      li => li.productId === item.productId && li.id !== item.id && item.productId > 0
    );
    if (isDuplicate) {
      this.notify.error('This product is already added.');
      item.productId = 0;
      return;
    }

    const product = this.products.find(p => p.productId === item.productId);
    if (product) {
      item.productName = product.productName;
      item.qty = 1;
      item.purchaseRateOriginal = product.purchaseRate;
      item.purchaseRate = product.purchaseRate * (1 / this.currencyExchangeRate);
      item.unitId = product.unitId;
      item.unitName = product.unitName;
      item.taxId = product.taxId;

      const tax = this.taxes.find(t => t.taxId === product.taxId);
      item.taxRate = this.isAdvanceTax ? 0 : (tax?.rate ?? 0);

      this.calculateItemAmounts(item);
      this.setProductUnitConversion(item);
      this.recalculateAll();
      this.checkAndApplyAdvanceTax();
    } else {
      item.productName = '';
      item.qty = 0;
      item.purchaseRate = 0;
      item.purchaseRateOriginal = 0;
      item.taxId = 0;
      item.taxRate = 0;
      item.unitId = 0;
      item.unitName = '';
      item.baseUnitId = 0;
      item.unitConversion = 1;
      this.calculateItemAmounts(item);
      this.recalculateAll();
      this.checkAndApplyAdvanceTax();
    }
  }

  onTaxChange(item: PurchaseLineItem): void {
    const tax = this.taxes.find(t => t.taxId === item.taxId);
    if (!this.isAdvanceTax) {
      item.taxRate = tax?.rate ?? 0;
    } else {
      item.taxRate = 0;
    }
    this.calculateItemAmounts(item);
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  onUnitChange(item: PurchaseLineItem): void {
    this.notify.warning('Batch Details will be reset');
    this.calculateItemAmounts(item);
    this.setProductUnitConversion(item);
    this.recalculateAll();
  }

  onVoucherDateChange(): void {
    const supplier = this.suppliers.find(s => s.ledgerId === this.ledgerId);
    if (supplier && supplier.creditDays > 0) {
      const due = new Date(this.voucherDate);
      due.setDate(due.getDate() + supplier.creditDays);
      this.dueDate = due.toISOString().split('T')[0];
    }
    this.checkAndApplyAdvanceTax();
  }

  onQtyChange(item: PurchaseLineItem): void {
    this.notify.warning('Batch Details will be reset');
    this.calculateItemAmounts(item);
    this.deleteBatchDetails(item);
    this.initBatchDetailsForItem(item);
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  onRateChange(item: PurchaseLineItem): void {
    this.notify.warning('Batch Details will be reset');
    this.calculateItemAmounts(item);
    this.deleteBatchDetails(item);
    this.initBatchDetailsForItem(item);
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  onDiscountChange(item: PurchaseLineItem): void {
    if ((item.discount || 0) > 100) {
      item.discount = 100;
      this.notify.error('Discount percentage cannot be more than 100%');
    }
    if ((item.discount || 0) < 0) {
      item.discount = 0;
      this.notify.error('Discount percentage cannot be negative');
    }
    this.notify.warning('Batch Details will be reset');
    this.calculateItemAmounts(item);
    this.deleteBatchDetails(item);
    this.initBatchDetailsForItem(item);
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  /** Delete line item — matches Blazor DeleteItem: tracks PurchaseDetailsId for server removal */
  deleteLineItem(id: number): void {
    const item = this.lineItems.find(i => i.id === id);
    if (item) {
      const detailId = (item as any).purchaseDetailsId;
      if (detailId && detailId > 0) {
        this.deletedDetailIds.push(detailId);
      }
    }
    this.lineItems = this.lineItems.filter(i => i.id !== id);
    this.productBatchDetails.delete(id);
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  onFlatDiscountChange(): void {
    if (this.disPer < 0) this.disPer = 0;
    if (this.disPer > 100) this.disPer = 100;
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  // ════════════════════════════════════════════════════════
  // Calculations — matches Blazor CalculateRowAmounts + CalculateTotal
  // ════════════════════════════════════════════════════════

  private calculateItemAmounts(item: PurchaseLineItem): void {
    item.flatDiscount = this.disPer;
    item.tdsPercent = this.supplierTdsLiable ? this.tdsPercent : 0;
    item.tdsCessPercent = this.supplierTdsLiable ? this.tdsCessPercent : 0;
    item.tdsSurchargePercent = this.supplierTdsLiable ? this.tdsSurchargePercent : 0;
    calculateRowAmounts(item, this.company?.noofDecimal ?? 2);
  }

  private recalculateAll(): void {
    const dp = this.company?.noofDecimal ?? 2;
    for (const item of this.lineItems) {
      item.flatDiscount = this.disPer;
      item.tdsPercent = this.supplierTdsLiable ? this.tdsPercent : 0;
      item.tdsCessPercent = this.supplierTdsLiable ? this.tdsCessPercent : 0;
      item.tdsSurchargePercent = this.supplierTdsLiable ? this.tdsSurchargePercent : 0;
      item.advancePaymentRatio = 1;
      calculateRowAmounts(item, dp);
    }
    const totals = calculatePurchaseTotals(this.lineItems, dp);
    this.totalAmount = totals.totalAmount;
    this.netAmounts = totals.netAmounts;
    this.totalTax = totals.totalTax;
    this.totalTdsAmount = totals.totalTdsAmount;
    this.grandTotal = totals.grandTotal;
    this.roundOff = totals.roundOff;

    if (this.isAdvanceTax) {
      this.advanceTaxLedgersSummed = calculateAdvanceTaxSummary(this.lineItems, []);
    } else {
      this.advanceTaxLedgersSummed = [];
    }
  }

  toggleAdvanceTaxDetails(): void {
    this.showAdvanceTaxDetails = !this.showAdvanceTaxDetails;
  }

  private checkAndApplyAdvanceTax(): void {
    this.advanceTaxService.checkAndApply(
      'purchase',
      this.isAdvanceTax,
      { warehouseId: this.warehouseId, ledgerId: this.ledgerId, date: this.voucherDate, shipAddressName: this.shipAddressName, billAddressName: this.billAddressName },
      this.lineItems,
      'purchaseRate',
      this.destroy$,
      (result) => {
        this.advanceTaxLedgersSummed = result.advanceTaxLedgers;
        if (result.applied) {
          this.recalculateAll();
        }
        this.cdr.detectChanges();
      }
    );
  }

  // ════════════════════════════════════════════════════════
  // Batch Details — matches Blazor EditBatchDetails / SaveBatchDetails
  // ════════════════════════════════════════════════════════

  private deleteBatchDetails(item: PurchaseLineItem): void {
    this.productBatchDetails.delete(item.id);
  }

  /**
   * Set BaseUnitId + UnitConversion from product/unit lookups — matches Blazor SetProductUnitConversion.
   * Fetches PUOM conversion via API when unitId differs from product's base unit.
   */
  private setProductUnitConversion(item: PurchaseLineItem): void {
    if (item.productId <= 0) return;
    item.unitConversion = 1;

    const selectedProduct = this.products.find(p => p.productId === item.productId);
    const selectedUnit = this.units.find(u => u.unitId === item.unitId);

    item.noOfDecimalplaces = (selectedUnit?.noOfDecimalplaces && selectedUnit.noOfDecimalplaces > 0)
      ? selectedUnit.noOfDecimalplaces
      : (this.company?.noofDecimal ?? 2);

    if (selectedProduct) {
      item.baseUnitId = selectedProduct.unitId;

      if (item.unitId !== selectedProduct.unitId) {
        this.purchaseService.getUnitConversionByProduct(item.productId)
          .pipe(takeUntil(this.destroy$))
          .subscribe({
            next: (res: any) => {
              if (res.success && res.data) {
                const match = (res.data as any[]).find(
                  (u: any) => u.baseUnitId === selectedProduct.unitId && u.unitId === item.unitId
                );
                if (match) {
                  item.unitConversion = match.unitConversion ?? 1;
                }
              }
              this.deleteBatchDetails(item);
              this.initBatchDetailsForItem(item);
              this.cdr.detectChanges();
            },
            error: () => {
              this.deleteBatchDetails(item);
              this.initBatchDetailsForItem(item);
            }
          });
      } else {
        item.unitConversion = 1;
        this.deleteBatchDetails(item);
        this.initBatchDetailsForItem(item);
      }
    } else {
      this.deleteBatchDetails(item);
      this.initBatchDetailsForItem(item);
    }
  }

  openBatchModal(item: PurchaseLineItem): void {
    this.batchModalRowId = item.id;
    this.batchModalProductName = item.productName;
    this.batchModalQty = item.qty;
    this.batchModalTesterQty = item.testerQty;
    this.batchModalFocQty = item.focQty;

    if (this.productBatchDetails.has(item.id)) {
      const existing = this.productBatchDetails.get(item.id)!;
      if (existing.length > 0) {
        this.batchDetails = JSON.parse(JSON.stringify(existing));
        this.showBatchModal = true;
      } else {
        this.notify.error('Batch Details not found.');
      }
      return;
    }
    this.fetchAndCacheBatchDetails(item, true);
  }

  private fetchAndCacheBatchDetails(item: PurchaseLineItem, showModal: boolean): void {
    if (item.productId <= 0 || this.warehouseId <= 0) {
      if (showModal) this.notify.error('Batch Details not found.');
      return;
    }

    if (this.productBatchDetails.has(item.id)) {
      if (showModal) {
        const existing = this.productBatchDetails.get(item.id)!;
        if (existing.length > 0) {
          this.batchDetails = JSON.parse(JSON.stringify(existing));
          this.showBatchModal = true;
        } else {
          this.notify.error('Batch Details not found.');
        }
      }
      return;
    }

    this.purchaseService.getProductBarcodes(this.warehouseId, item.productId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const barcodes: ProductBarcodeInfo[] = res.success ? (res.data ?? []) : [];
          const details = this.buildBatchDetailsFromBarcodes(item, barcodes);
          this.productBatchDetails.set(item.id, details);

          if (showModal) {
            if (details.length > 0) {
              this.batchDetails = JSON.parse(JSON.stringify(details));
              this.showBatchModal = true;
            } else {
              this.notify.error('Batch Details not found.');
            }
            this.cdr.detectChanges();
          }
        },
        error: () => {
          this.productBatchDetails.set(item.id, []);
          if (showModal) this.notify.error('Batch Details not found.');
        }
      });
  }

  private buildBatchDetailsFromBarcodes(item: PurchaseLineItem, barcodes: ProductBarcodeInfo[]): OrderBatchDetail[] {
    if (!barcodes || barcodes.length === 0) return [];

    return barcodes.map((barcode, idx) => ({
      batchRowId: idx + 1,
      productId: barcode.productId,
      productName: item.productName,
      batchId: barcode.batchId,
      batchNo: barcode.batchNo ?? barcode.barcodeNo,
      expiryDate: barcode.expiryDate ?? '',
      totalQuantity: barcode.quantity ?? 0,
      poQuantity: item.qty,
      quantity: barcode.defaultBarcode ? item.qty : 0,
      isDefault: barcode.defaultBarcode,
      rowId: item.id,
      focQty: barcode.defaultBarcode ? item.focQty : 0,
      testerQty: barcode.defaultBarcode ? item.testerQty : 0,
      poFocQuantity: item.focQty,
      poTesterQuantity: item.testerQty
    }));
  }

  private initBatchDetailsForItem(item: PurchaseLineItem): void {
    if (item.productId <= 0) return;
    this.fetchAndCacheBatchDetails(item, false);
  }

  /**
   * Populate batch details from saved DB data — matches Blazor PopulateBatchDetailsInitially.
   * Fetches ALL barcodes from the warehouse for each product, then merges with saved batch data.
   * This ensures the batch modal shows all available barcodes (not just saved ones),
   * with saved quantities preserved for matching barcodes.
   */
  private populateBatchDetailsFromSaved(rawProducts: any[]): void {
    for (let idx = 0; idx < rawProducts.length; idx++) {
      const raw = rawProducts[idx];
      const item = this.lineItems[idx];
      if (!item || item.productId <= 0) continue;

      const savedBatches: any[] = raw.listOrderBatchDetails ?? [];

      // Fetch ALL barcodes from API and merge with saved data — matches Blazor
      this.purchaseService.getProductBarcodes(this.warehouseId, item.productId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            const barcodes: ProductBarcodeInfo[] = res.success ? (res.data ?? []) : [];
            const details: OrderBatchDetail[] = [];

            for (let bIdx = 0; bIdx < barcodes.length; bIdx++) {
              const barcode = barcodes[bIdx];
              // Find matching saved batch by batchId — matches Blazor line 4265
              const savedMatch = savedBatches.find(
                (b: any) => b.batchId === barcode.batchId
              );

              if (savedMatch) {
                // Use saved data with fresh available qty — matches Blazor lines 4270-4305
                details.push({
                  batchRowId: details.length + 1,
                  productId: barcode.productId,
                  productName: item.productName,
                  batchId: barcode.batchId,
                  batchNo: savedMatch.batchNo ?? barcode.batchNo ?? barcode.barcodeNo,
                  expiryDate: savedMatch.expiryDate ?? barcode.expiryDate ?? '',
                  totalQuantity: barcode.quantity ?? 0,
                  poQuantity: savedMatch.poQuantity ?? item.qty,
                  quantity: savedMatch.quantity ?? 0,
                  isDefault: savedMatch.isDefault ?? barcode.defaultBarcode,
                  rowId: item.id,
                  focQty: savedMatch.focQty ?? 0,
                  testerQty: savedMatch.testerQty ?? 0,
                  poFocQuantity: savedMatch.poFocQuantity ?? item.focQty,
                  poTesterQuantity: savedMatch.poTesterQuantity ?? item.testerQty,
                  detailId: savedMatch.detailId ?? 0,
                  masterId: savedMatch.masterId ?? 0,
                  orderBatchDetailsID: savedMatch.orderBatchDetailsID ?? 0,
                  createdBy: savedMatch.createdBy ?? '',
                  createdDate: savedMatch.createdDate ?? '',
                  applicableFor: savedMatch.applicableFor ?? '',
                  status: savedMatch.status ?? '',
                  voucherNo: savedMatch.voucherNo ?? '',
                  voucherTypeId: savedMatch.voucherTypeId ?? 0
                });
              } else {
                // No saved data for this barcode — fresh row — matches Blazor lines 4309-4341
                details.push({
                  batchRowId: details.length + 1,
                  productId: barcode.productId,
                  productName: item.productName,
                  batchId: barcode.batchId,
                  batchNo: barcode.batchNo ?? barcode.barcodeNo,
                  expiryDate: barcode.expiryDate ?? '',
                  totalQuantity: barcode.quantity ?? 0,
                  poQuantity: item.qty,
                  quantity: barcode.defaultBarcode ? item.qty : 0,
                  isDefault: barcode.defaultBarcode,
                  rowId: item.id,
                  focQty: barcode.defaultBarcode ? item.focQty : 0,
                  testerQty: barcode.defaultBarcode ? item.testerQty : 0,
                  poFocQuantity: item.focQty,
                  poTesterQuantity: item.testerQty
                });
              }
            }

            if (details.length > 0) {
              this.productBatchDetails.set(item.id, details);
            }
            this.cdr.detectChanges();
          },
          error: () => {
            // Fallback: use saved data only
            if (savedBatches.length > 0) {
              const details: OrderBatchDetail[] = savedBatches.map((b: any, bIdx: number) => ({
                batchRowId: bIdx + 1,
                productId: b.productId ?? item.productId,
                productName: b.productName ?? item.productName,
                batchId: b.batchId ?? 0,
                batchNo: b.batchNo ?? '',
                expiryDate: b.expiryDate ?? '',
                totalQuantity: b.quantity ?? 0,
                poQuantity: b.poQuantity ?? item.qty,
                quantity: b.quantity ?? 0,
                isDefault: b.isDefault ?? false,
                rowId: item.id,
                focQty: b.focQty ?? 0,
                testerQty: b.testerQty ?? 0,
                poFocQuantity: b.poFocQuantity ?? item.focQty,
                poTesterQuantity: b.poTesterQuantity ?? item.testerQty,
                detailId: b.detailId ?? 0,
                masterId: b.masterId ?? 0,
                orderBatchDetailsID: b.orderBatchDetailsID ?? 0,
                createdBy: b.createdBy ?? '',
                createdDate: b.createdDate ?? '',
                applicableFor: b.applicableFor ?? '',
                status: b.status ?? '',
                voucherNo: b.voucherNo ?? '',
                voucherTypeId: b.voucherTypeId ?? 0
              }));
              this.productBatchDetails.set(item.id, details);
            } else {
              this.initBatchDetailsForItem(item);
            }
          }
        });
    }
  }

  saveBatchDetails(): void {
    const item = this.lineItems.find(i => i.id === this.batchModalRowId);
    if (item) {
      const totalQty = this.batchDetails.reduce((s, b) => s + (b.quantity || 0), 0);
      const totalFocQty = this.batchDetails.reduce((s, b) => s + (b.focQty || 0), 0);
      const totalTesterQty = this.batchDetails.reduce((s, b) => s + (b.testerQty || 0), 0);

      if (totalQty !== item.qty) {
        this.notify.error('The total batch quantities do not match the product Qty.');
        return;
      }
      if (totalFocQty !== item.focQty) {
        this.notify.error('The total batch quantities do not match the product Foc Qty.');
        return;
      }
      if (totalTesterQty !== item.testerQty) {
        this.notify.error('The total batch quantities do not match the product Tester Qty.');
        return;
      }
    }

    this.productBatchDetails.set(this.batchModalRowId, JSON.parse(JSON.stringify(this.batchDetails)));
    this.showBatchModal = false;
  }

  closeBatchModal(): void {
    // Just close without saving changes — discard the modal edits.
    // The original cached data in productBatchDetails is preserved since
    // we only cloned into batchDetails for the modal.
    this.showBatchModal = false;
  }

  /** Reset batch details and close modal — matches Blazor BatchDetailsClose(rowId) */
  resetBatchDetails(): void {
    const item = this.lineItems.find(i => i.id === this.batchModalRowId);
    if (item) {
      this.productBatchDetails.delete(item.id);
      this.initBatchDetailsForItem(item);
    }
    this.showBatchModal = false;
  }

  // ════════════════════════════════════════════════════════
  // Validation — matches Blazor Save() validation chain
  // ════════════════════════════════════════════════════════

  private validate(): boolean {
    // Mandatory attribute check — matches Blazor CheckIsMandatoryAttribute
    if (!this.checkIsMandatoryAttribute()) return false;

    const validItems = this.lineItems.filter(i => i.productId > 0);
    if (validItems.length === 0) {
      this.notify.error('Add at least 1 product');
      return false;
    }
    for (const item of validItems) {
      if (item.qty === 0 && item.testerQty === 0 && item.focQty === 0) {
        this.notify.error(`${item.productName} - Transactions cannot be created with Zero Quantity`);
        return false;
      }
      if (item.unitId <= 0) {
        this.notify.error(`Select Unit for: ${item.productName}`);
        return false;
      }
      if (item.unitId !== item.baseUnitId && (item.unitConversion ?? 0) <= 0) {
        this.notify.error(`Valid Product UnitOfMeasure Not found for ${item.productName}`);
        return false;
      }
      if (item.taxId === 0) {
        if (this.company?.defaultTaxId && this.company.defaultTaxId > 0) {
          item.taxId = this.company.defaultTaxId;
          const tax = this.taxes.find(t => t.taxId === item.taxId);
          item.taxRate = tax?.rate ?? 0;
          this.calculateItemAmounts(item);
        } else {
          this.notify.error(`${item.productName} - Transactions cannot be created Default Tax not found`);
          return false;
        }
      }
    }
    if (this.ledgerId === 0) { this.notify.error('Choose Supplier'); return false; }
    if (!this.voucherNo) { this.notify.error('Type voucher no'); return false; }
    if (this.warehouseId === 0) { this.notify.error('Choose Warehouse'); return false; }
    if (this.salePersonId === 0) { this.notify.error('Choose PurchasePerson'); return false; }

    // Dimension validation — matches Blazor lines 1868-1875
    if (this.enableDimension && this.dimensionCategoryNameId <= 0) {
      this.notify.error('Choose Dimension');
      return false;
    }
    if (this.enableDimension && (!this.listDimensions || this.listDimensions.length === 0)) {
      this.notify.error('Select Dimension Id from Dimension Tab');
      return false;
    }

    const warehouse = this.warehouses.find(w => w.warehouseId === this.warehouseId);
    if (warehouse) {
      if (!warehouse.defaultCashLedgerId) { this.notify.error('Please Choose Default Cash Ledger'); return false; }
      if (!warehouse.dutiesTaxes) { this.notify.error('Please Choose DutiesTaxes'); return false; }
      if (!warehouse.advancePaymentAccount) { this.notify.error('Please Choose Advance Payment Account'); return false; }
      if (!warehouse.salaryAccount) { this.notify.error('Please Choose Salary Account'); return false; }
      if (!warehouse.salesAccount) { this.notify.error('Please Choose Sales Account'); return false; }
      if (!warehouse.purchaseAccount) { this.notify.error('Please Choose Purchase Account'); return false; }
      if (!warehouse.roundOffLedgerId) { this.notify.error('Please Choose Round Off Ledger for Warehouse'); return false; }
      if (this.supplierTdsLiable && !warehouse.tdsLedgerId) { this.notify.error('Please choose TDS Ledger for Warehouse'); return false; }

      if (this.isMultiAddress && warehouse.enablePurchaseBillShipAddress) {
        if (!this.billAddressName) { this.notify.error('Select Bill Address'); return false; }
        if (!this.shipAddressName) { this.notify.error('Select Ship Address'); return false; }
      }

      if (warehouse.warehouseMethod && warehouse.warehouseMethod !== 'Basic') {
        for (const item of validItems) {
          const prod = this.products.find(p => p.productId === item.productId);
          if (prod && prod.type !== 'Service' && !prod.nonInventory) {
            // When PurchaseOrderMasterId == 0, all non-service/non-inventory blocked
            // When PurchaseOrderMasterId > 0, only items NOT from PO (purchaseOrderDetailsId == 0) blocked
            if (this.purchaseOrderMasterId === 0 || (item as any).purchaseOrderDetailsId === 0) {
              this.notify.error(`Only 'Service' or 'NonInventory' Allowed In case of WarehouseMethod Other than 'Basic Or Empty',Cannot Add Product: ${prod.productName}`);
              return false;
            }
          }
        }
      }
    }

    // Global batch check — matches Blazor: productBatchDetails == null || Count == 0
    if (this.productBatchDetails.size === 0) {
      this.notify.error('Choose Batch');
      return false;
    }

    // Batch validation
    for (const item of validItems) {
      if (!this.productBatchDetails.has(item.id)) {
        this.notify.error(`Choose Batch For Product: ${item.productName}`);
        return false;
      }
      const batches = this.productBatchDetails.get(item.id)!;
      const sumQty = batches.reduce((s, b) => s + (b.quantity || 0), 0);
      const sumFoc = batches.reduce((s, b) => s + (b.focQty || 0), 0);
      const sumTester = batches.reduce((s, b) => s + (b.testerQty || 0), 0);
      if (item.qty !== sumQty) { this.notify.error(`Total Batch Qty in not correct for Product: ${item.productName}`); return false; }
      if (item.testerQty !== sumTester) { this.notify.error(`Total Batch Tester Qty in not correct for Product: ${item.productName}`); return false; }
      if (item.focQty !== sumFoc) { this.notify.error(`Total Batch Foc Qty in not correct for Product: ${item.productName}`); return false; }
    }

    return true;
  }

  // ════════════════════════════════════════════════════════
  // Build payload — matches Blazor master + listOrder + listBatch + listDelete
  // ════════════════════════════════════════════════════════

  private buildPayload(): any {
    const validItems = this.lineItems.filter(i => i.productId > 0);
    const warehouse = this.warehouses.find(w => w.warehouseId === this.warehouseId);

    const listOrder = validItems.map(item => ({
      purchaseMasterId: this.purchaseMasterId,
      purchaseDetailsId: (item as any).purchaseDetailsId ?? 0,
      productId: item.productId,
      qty: item.qty,
      unitId: item.unitId,
      rate: item.purchaseRate,
      discount: item.discount,
      discountAmount: item.discountAmount,
      taxId: item.taxId || 1,
      taxRate: item.taxRate,
      taxAmount: item.taxAmount,
      batchId: item.batchId,
      grossAmount: item.grossAmount,
      netAmount: item.netAmount,
      amount: item.amount,
      testerQty: item.testerQty,
      focQty: item.focQty,
      rowId: item.id,
      orderDetailsId: item.purchaseOrderDetailsId,
      tdsAmount: item.tdsAmount,
      tdsPercent: item.tdsPercent,
      tdsCessPercent: item.tdsCessPercent,
      tdsCessAmount: item.tdsCessAmount,
      tdsSurchargeAmount: item.tdsSurchargeAmount,
      tdsSurchargePercent: item.tdsSurchargePercent,
      totalTdsAmount: (item.tdsAmount || 0) + (item.tdsCessAmount || 0) + (item.tdsSurchargeAmount || 0),
      baseUnitId: item.baseUnitId,
      unitConversion: item.unitConversion,
      noOfDecimalPlaces: item.noOfDecimalplaces,
      accountLedgerId: item.purchaseAccountLedgerId,
      taxCalculateMasterHeaderId: item.taxCalculateMasterHeaderId,
      taxCalculateMasterHeaderDetails: null,
      tenantId: '0'
    }));

    const listBatch: any[] = [];
    for (const item of validItems) {
      const batches = this.productBatchDetails.get(item.id) ?? [];
      for (const b of batches) {
        if (b.quantity > 0 || b.focQty > 0 || b.testerQty > 0) {
          const isDuplicate = listBatch.some(
            existing => existing.batchRowId === b.batchRowId && existing.rowId === b.rowId
          );
          if (!isDuplicate) {
            listBatch.push({
              batchRowId: b.batchRowId,
              productId: b.productId,
              productName: b.productName ?? '',
              batchId: b.batchId,
              batchNo: b.batchNo ?? '',
              expiryDate: b.expiryDate || null,
              poQuantity: b.poQuantity,
              quantity: b.quantity,
              isDefault: b.isDefault,
              rowId: b.rowId,
              focQty: b.focQty,
              testerQty: b.testerQty,
              poFocQuantity: b.poFocQuantity,
              poTesterQuantity: b.poTesterQuantity,
              detailId: b.detailId ?? 0,
              masterId: b.masterId ?? 0,
              orderBatchDetailsID: b.orderBatchDetailsID ?? 0,
              applicableFor: b.applicableFor ?? '',
              status: b.status ?? '',
              createdBy: b.createdBy ?? '',
              createdDate: b.createdDate || new Date().toISOString(),
              voucherNo: b.voucherNo ?? '',
              voucherTypeId: b.voucherTypeId ?? 0,
              tenantId: '0'
            });
          }
        }
      }
    }

    // Deleted items — matches Blazor listDelete
    const listDelete = this.deletedDetailIds.map(id => ({ purchaseDetailsId: id }));

    return {
      purchaseMasterId: this.purchaseMasterId,
      voucherNo: this.voucherNo,
      voucherTypeId: this.voucherTypeId,
      serialNo: this.serialNo,
      status: this.paymentStatus === 'Approved' ? 'Approved' : 'Unpaid',
      paymentStatus: this.paymentStatus,
      tenantId: '0',
      ledgerId: this.ledgerId,
      date: this.voucherDate,
      dueDate: this.dueDate,
      warehouseId: this.warehouseId,
      vendorInvoiceNo: this.vendorInvoiceNo || '',
      vendorInvoiceDate: this.voucherDate,
      reference: this.reference || '',
      narration: this.narration || '',
      salePersonId: this.salePersonId,
      disPer: this.disPer,
      totalAmount: this.totalAmount,
      netAmounts: this.netAmounts,
      totalTax: this.totalTax,
      totalTdsAmount: this.totalTdsAmount,
      grandTotal: this.grandTotal,
      roundOff: this.roundOff,
      previousDue: this.grandTotal,
      balanceDue: this.grandTotal,
      financialYearId: this.financialYearId,
      companyRCurrencyId: this.companyRCurrencyId,
      currencyExchangeRate: this.currencyExchangeRate,
      currencySymbol: this.currencySymbol || '',
      currencyId: this.currencyId,
      companyCurrencyId: this.companyCurrencyId,
      enableTester: this.showTesterQtyColumn,
      enableFOC: this.showFOCQtyColumn,
      enableDimension: this.enableDimension,
      dimensionCategoryNameId: this.dimensionCategoryNameId,
      isMultiAddress: this.isMultiAddress,
      shipAddressName: this.shipAddressName || '',
      billAddressName: this.billAddressName || '',
      tdsLedgerId: warehouse?.tdsLedgerId ?? 0,
      purchaseOrderMasterId: this.purchaseOrderMasterId,
      asnMasterId: this.asnMasterId,
      grnMasterId: this.grnMasterId,
      fromTaxArea: '',
      fromTaxRegNo: '',
      toTaxArea: '',
      toTaxRegNo: '',
      returnStatus: '',
      listOrder,
      listBatch,
      listDelete,
      listPaymentMaster: [],
      listDetails: [],
      listDimensions: this.sanitizeDimensions(this.listDimensions),
      listAttributeDetails: this.listAllAttributeMaster
    };
  }

  /** Strip nested objects from dimension data to prevent server-side TenantId validation errors */
  private sanitizeDimensions(dims: DimensionRowView[]): any[] {
    return (dims ?? []).map(row => ({
      rowNo: 0,
      dimensionId: row.dimensionId,
      dimensionDetails: (row.dimensionDetails ?? []).map(d => ({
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

  // ════════════════════════════════════════════════════════
  // Save Actions — matches Blazor Save() and Approved()
  // ════════════════════════════════════════════════════════

  /** Save as draft — matches Blazor Save() → _purchase.Update(master) */
  saveDraft(): void {
    if (!this.permissions.require('Purchase Invoice', 'edit')) return;
    if (!this.validate()) return;
    if (this.purchaseOrderMasterId > 0) {
      this.validateQtyLimitsThenSave('draft');
    } else {
      this.executeSaveDraft();
    }
  }

  /** Save and approve — matches Blazor Approved() → _purchase.UpdatePurchaseInvoice(master) */
  saveAndApprove(): void {
    if (!this.permissions.require('Purchase Invoice', 'edit')) return;
    if (!this.validate()) return;
    if (this.purchaseOrderMasterId > 0) {
      this.validateQtyLimitsThenSave('approve');
    } else {
      this.executeSaveAndApprove();
    }
  }

  /**
   * Validate product quantities against PO/ASN/GRN limits before saving.
   * Matches Blazor ValidateProductQuantitiesWithDetails() called in Save()/Approved().
   */
  private validateQtyLimitsThenSave(mode: 'draft' | 'approve'): void {
    const validItems = this.lineItems.filter(i => i.productId > 0);
    const payload = {
      purchaseOrderMasterId: this.purchaseOrderMasterId,
      warehouseId: this.warehouseId,
      excludeMasterId: this.purchaseMasterId,
      grnApplied: this.grnMasterId > 0,
      asnApplied: this.asnMasterId > 0,
      products: validItems.map(item => {
        const prod = this.products.find(p => p.productId === item.productId);
        return {
          productName: item.productName,
          type: prod?.type ?? '',
          nonInventory: prod?.nonInventory ?? false,
          purchaseOrderDetailsId: item.purchaseOrderDetailsId ?? 0,
          qty: item.qty,
          testerQty: item.testerQty,
          focQty: item.focQty,
          alreadyQtyGRN: (item as any).alreadyQtyGRN ?? 0,
          alreadyFocQtyGRN: (item as any).alreadyFocQtyGRN ?? 0,
          alreadyTesterQtyGRN: (item as any).alreadyTesterQtyGRN ?? 0,
          alreadyQtyASN: (item as any).alreadyQtyASN ?? 0,
          alreadyFocQtyASN: (item as any).alreadyFocQtyASN ?? 0,
          alreadyTesterQtyASN: (item as any).alreadyTesterQtyASN ?? 0
        };
      })
    };

    if (mode === 'draft') this.isSavingDraft = true;
    else this.isSavingApprove = true;

    this.purchaseService.validateQty(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          if (res.data.isValid) {
            if (mode === 'draft') this.executeSaveDraft();
            else this.executeSaveAndApprove();
          } else {
            if (mode === 'draft') this.isSavingDraft = false;
            else this.isSavingApprove = false;
            const invalids: any[] = res.data.invalidProducts ?? [];
            const details = invalids.map((v: any) =>
              `${v.productName}: Qty = ${v.qty}/${v.orderedQty} (Limit from ${v.qtyLimitSource}), ` +
              `FOC = ${v.focQty}/${v.orderedFocQty}, Tester = ${v.testerQty}/${v.orderedTesterQty}`
            ).join('\n');
            this.notify.error('Quantities exceed order limits:\n' + details);
          }
        } else {
          // Validation endpoint failed — proceed anyway (non-blocking)
          if (mode === 'draft') this.executeSaveDraft();
          else this.executeSaveAndApprove();
        }
      },
      error: () => {
        // On error, proceed without blocking — matches Blazor where validation is best-effort
        if (mode === 'draft') this.executeSaveDraft();
        else this.executeSaveAndApprove();
      }
    });
  }

  private executeSaveDraft(): void {
    this.isSavingDraft = true;
    const payload = this.buildPayload();

    this.purchaseService.updateDraft(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSavingDraft = false;
        if (res.success) {
          if (this.listAllAttributeMaster.length > 0) {
            this.saveAttributeDetails(
              this.purchaseMasterId,
              res.data?.voucherNo ?? this.voucherNo,
              res.data?.voucherTypeId ?? 0
            );
          }
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/invoice/view', this.invoiceId]);
        } else {
          this.notify.error(res.message || 'Transaction failed');
        }
      },
      error: () => {
        this.isSavingDraft = false;
        this.notify.error('Transaction failed');
      }
    });
  }

  private executeSaveAndApprove(): void {
    this.isSavingApprove = true;
    const payload = this.buildPayload();

    this.purchaseService.updateApprove(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSavingApprove = false;
        if (res.success) {
          if (this.listAllAttributeMaster.length > 0) {
            this.saveAttributeDetails(
              this.purchaseMasterId,
              res.data?.voucherNo ?? this.voucherNo,
              res.data?.voucherTypeId ?? 0
            );
          }
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/invoice/view', this.invoiceId]);
        } else {
          this.notify.error(res.message || 'Transaction failed');
        }
      },
      error: () => {
        this.isSavingApprove = false;
        this.notify.error('Transaction failed');
      }
    });
  }

  /** Save attribute details after invoice save — matches Blazor SaveAttributeData() */
  private saveAttributeDetails(masterId: number, voucherNo: string, voucherTypeId: number): void {
    for (const attr of this.listAllAttributeMaster) {
      if (attr.attributeType === 'Date' && attr.defaultDateValue) {
        attr.defaultValue = attr.defaultDateValue;
      }
    }
    this.purchaseService.saveAttributeDetails({
      orderMasterId: masterId,
      voucherNo: voucherNo,
      voucherTypeId: voucherTypeId,
      type: 'Purchase Invoice',
      warehouseId: this.warehouseId,
      listAttributeDetails: this.listAllAttributeMaster
    }).pipe(takeUntil(this.destroy$)).subscribe();
  }

  cancel(): void {
    this.router.navigate(['/app/purchase/invoice/view', this.invoiceId]);
  }

  goToList(): void {
    this.router.navigate(['/app/purchase/invoice']);
  }

  // ════════════════════════════════════════════════════════
  // Dimension — uses shared DimensionSelectorComponent
  // ════════════════════════════════════════════════════════

  private loadDimensionCategories(): void {
    // Categories and rows are handled by the shared DimensionSelectorComponent.
    // It auto-loads categories if dimensionCategoryList is empty,
    // loads rows when dimensionCategoryNameId changes,
    // and restores saved dimension via orderMasterId + applicableFor.
    this.cdr.detectChanges();
  }

  onDimensionCategoryChange(): void {
    this.listDimensions = [];
    this.cdr.detectChanges();
  }

  /** Called by shared DimensionSelectorComponent when user selects a dimension */
  onDimensionChanged(dimensions: DimensionRowView[]): void {
    this.listDimensions = dimensions;
  }

  /** Called by shared DimensionSelectorComponent when categories are loaded */
  onDimensionCategoriesLoaded(categories: DimensionCategoryLookup[]): void {
    this.dimensionList = categories;
  }

  // ════════════════════════════════════════════════════════
  // Header/Footer Attributes — matches Blazor LoadAttributeDataOnEdit
  // ════════════════════════════════════════════════════════

  get headerAttributes(): AttributeMasterDetail[] {
    return (this.listAllAttributeMaster ?? [])
      .filter(a => a.printArea === 'Header')
      .sort((a, b) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0));
  }

  get footerAttributes(): AttributeMasterDetail[] {
    return (this.listAllAttributeMaster ?? [])
      .filter(a => a.printArea === 'Footer')
      .sort((a, b) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0));
  }

  private loadAttributeDataOnEdit(): void {
    if (this.warehouseId <= 0 || this.purchaseMasterId <= 0) return;
    this.purchaseService.getAttributeMappingsForEdit(
      this.warehouseId, this.purchaseMasterId, 'Purchase Invoice'
    ).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success) {
          this.listAllAttributeMaster = this.normalizeAttributeDates(res.data ?? []);
          this.cdr.detectChanges();
        }
      },
      error: () => {
        this.listAllAttributeMaster = [];
      }
    });
  }

  /** Normalize date attribute values to yyyy-MM-dd for HTML date input binding.
   *  Matches Blazor DefaultDateValue computed property behavior.
   *  Uses local date components (not toISOString) to avoid timezone shift. */
  private normalizeAttributeDates(attrs: AttributeMasterDetail[]): AttributeMasterDetail[] {
    for (const attr of attrs) {
      if (attr.attributeType === 'Date') {
        attr.defaultDateValue = this.toDateInputValue(attr.defaultDateValue, attr.defaultValue);
        // Keep defaultValue in sync for save / mandatory check
        attr.defaultValue = attr.defaultDateValue;
      }
    }
    return attrs;
  }

  /** Convert any date-like value to yyyy-MM-dd or '' */
  private toDateInputValue(...sources: (string | null | undefined)[]): string {
    for (const raw of sources) {
      if (!raw) continue;
      if (raw.startsWith('0001-01-01') || raw.startsWith('1970-01-01T00:00:00.000Z') || raw === '0001-01-01') continue;
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
      const d = new Date(raw);
      if (!isNaN(d.getTime()) && d.getFullYear() > 1) {
        const yyyy = d.getFullYear();
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const dd = String(d.getDate()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd}`;
      }
    }
    return '';
  }

  /** Validates mandatory attributes — matches Blazor CheckIsMandatoryAttribute */
  private checkIsMandatoryAttribute(): boolean {
    for (const attr of this.listAllAttributeMaster) {
      if (attr.isMandatory && !attr.defaultValue) {
        this.notify.error(`Mandatory Attribute Value For: ${attr.attributeName}`);
        return false;
      }
    }
    return true;
  }

  // ════════════════════════════════════════════════════════
  // Currency — matches Blazor CurrencySelectorComponent
  // ════════════════════════════════════════════════════════

  onCurrencyChange(): void {
    const selectedCurrency = this.currencies.find(c => c.currencyId === this.currencyId);
    if (selectedCurrency) {
      this.currencySymbol = selectedCurrency.currencySymbol;
      this.currencyExchangeRate = selectedCurrency.exchangeRate || 1;
    } else {
      this.currencySymbol = this.company?.currencySymbol ?? '';
      this.currencyExchangeRate = 1;
    }
    this.updateProductRateAfterCurrencyChanged();
  }

  /** Update product rates after currency change — matches Blazor UpdateProductRateAfterCurrencyChanged */
  updateProductRateAfterCurrencyChanged(): void {
    if (this.currencyId !== this.companyCurrencyId) {
      for (const item of this.lineItems) {
        item.purchaseRateOriginal = item.purchaseRateOriginal || item.purchaseRate;
        item.purchaseRate = item.purchaseRateOriginal * (1 / this.currencyExchangeRate);
      }
    } else {
      for (const item of this.lineItems) {
        item.purchaseRateOriginal = item.purchaseRateOriginal || item.purchaseRate;
        item.purchaseRate = item.purchaseRateOriginal;
      }
    }
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  trackByItemId(index: number, item: PurchaseLineItem): number {
    return item.id;
  }
}
