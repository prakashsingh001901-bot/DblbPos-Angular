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
  BatchLookup, CompanyInfo, GeneralSettingInfo, InvoiceSettingInfo,
  SupplierAddress, OrderBatchDetail, TdsMasterLookup, CurrencyLookup,
  ProductBarcodeInfo, PurchaseAsnLookup, PostedGrnLookup,
  DimensionCategoryLookup, AttributeMasterDetail, DimensionRowView,
  emptyLineItem, calculateRowAmounts, calculatePurchaseTotals,
  calculateAdvanceTaxSummary, AdvanceTaxLedger
} from '@core/models/purchase.models';

/**
 * Purchase Invoice Add — matches Blazor PurchaseInvoiceAdd.razor
 *
 * Sections: Header fields, Line Items table, Notes + Totals, Batch Details modal
 *
 * Business Logic ported from Blazor:
 * - Supplier selection → loads addresses, updates TDS, due date
 * - Warehouse selection → loads warehouse-specific products, toggles tester/FOC columns
 * - Product selection → auto-fills rate, unit, tax from product master
 * - Duplicate product check
 * - Row-level calculation: Qty × Rate → Gross → Discount → Net → Tax → Amount
 * - Flat discount across all rows
 * - TDS calculation when supplier is TDS liable
 * - Batch tracking per line item
 * - Warehouse config validation (accounts, ledgers)
 * - Draft save vs Approve (generates voucher no)
 */
@Component({
  selector: 'app-purchase-invoice-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, BatchDetailsModalComponent, DimensionSelectorComponent, AttributeAccordionComponent],
  templateUrl: './purchase-invoice-add.component.html',
  styleUrls: ['./purchase-invoice-add.component.scss']
})
export class PurchaseInvoiceAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isSavingDraft = false;
  isSavingApprove = false;

  // ── Route param: "add" or purchase-order ID for conversion ──
  routeId = 'add';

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
  invoiceSetting: InvoiceSettingInfo | null = null;

  // ── Advance Tax — matches Blazor isAdvanceTax + CalculateAdvanceTax ──
  isAdvanceTax = false;
  showAdvanceTaxDetails = false;
  advanceTaxLedgersSummed: AdvanceTaxLedger[] = [];

  // ── Master (header) ──
  voucherNo = 'DRAFT';
  ledgerId = 0;
  warehouseId = 0;
  voucherDate: string = new Date().toISOString().split('T')[0];
  dueDate: string = new Date().toISOString().split('T')[0];
  vendorInvoiceNo = '';
  reference = '';
  salePersonId = 0;
  narration = '';
  disPer = 0;
  currencyExchangeRate = 1;
  currencySymbol = '';
  currencyId = 0;
  companyCurrencyId = 0;

  // ── ASN / GRN — matches Blazor listPurchaseASN / listPostedGRN ──
  asnMasterId = 0;
  grnMasterId = 0;
  asnApplied = false;
  grnApplied = false;
  purchaseOrderMasterId = 0;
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

  // ── Feature toggles (from warehouse config) ──
  showTesterQtyColumn = false;
  showFOCQtyColumn = false;

  // ── Approval workflow — matches Blazor approvalWorkFlow / disabledByapprovalWorkFlow ──
  approvalWorkFlow = false;
  disabledByApprovalWorkFlow = false;

  // ── Grid column definitions — matches Blazor RadzenDropDownDataGrid Columns ──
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
    this.routeId = this.route.snapshot.paramMap.get('id') ?? 'add';
    const numericId = parseInt(this.routeId, 10);
    if (!isNaN(numericId) && numericId > 0) {
      this.convertFromPurchaseOrder(numericId);
    } else {
      this.loadFormData();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ════════════════════════════════════════════════════════
  // Data Loading
  // ════════════════════════════════════════════════════════

  /**
   * Convert from Purchase Order — matches Blazor ConvertFromPurchaseOrder().
   * Loads PO master + adjusted line items + lookups in a single API call.
   */
  private convertFromPurchaseOrder(orderId: number): void {
    this.isLoading = true;
    this.purchaseService.getConvertFromOrder(orderId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const d = res.data;
          const order = d.order;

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

          // Master fields from PO — matches Blazor ConvertFromPurchaseOrder lines 5274-5305
          this.purchaseOrderMasterId = order.purchaseOrderId;
          this.ledgerId = order.ledgerId;
          this.warehouseId = order.warehouseId;
          this.narration = order.narration ?? '';
          this.reference = order.reference ?? '';
          this.showTesterQtyColumn = order.enableTester ?? false;
          this.showFOCQtyColumn = order.enableFOC ?? false;
          this.isMultiAddress = order.isMultiAddress ?? false;
          this.shipAddressName = order.shipAddressName ?? '';
          this.billAddressName = order.billAddressName ?? '';
          this.enableDimension = order.enableDimension ?? false;
          this.dimensionCategoryNameId = order.dimensionCategoryNameId ?? 0;

          // Currency from PO — matches Blazor SetCurrencyWhenConvert
          this.currencyId = order.currencyId ?? this.company?.currencyId ?? 0;
          this.currencySymbol = order.currencySymbol ?? this.company?.currencySymbol ?? '';
          this.currencyExchangeRate = order.currencyExchangeRate ?? 1;
          this.companyCurrencyId = order.companyCurrencyId ?? this.company?.currencyId ?? 0;
          this.showCurrencyAccordion = (this.currencies?.length ?? 0) > 0;

          // Dates — matches Blazor lines 5287-5289
          this.voucherNo = 'DRAFT';
          this.voucherDate = new Date().toISOString().split('T')[0];
          this.dueDate = d.dueDate ?? new Date().toISOString().split('T')[0];

          // Warehouse config
          this.isAdvanceTax = d.isAdvanceTax ?? false;
          this.approvalWorkFlow = d.approvalWorkflow ?? false;
          this.disabledByApprovalWorkFlow = d.disabledByApprovalWorkflow ?? false;
          this.salePersonId = d.defaultSalePersonId ?? 0;

          // TDS from supplier — matches Blazor CalculateTotal TDS logic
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

          // Map adjusted product list — matches Blazor ConvertFromPurchaseOrder + AdjustProductQuantitiesAgainstAlreadySaved
          this.lineItems = (d.productList ?? []).map((det: any) => ({
            id: det.id,
            productId: det.productId,
            productName: det.productName ?? '',
            qty: det.qty ?? 0,
            testerQty: det.testerQty ?? 0,
            focQty: det.focQty ?? 0,
            unitId: det.unitId ?? 0,
            unitName: det.unitName ?? '',
            purchaseRate: det.purchaseRate ?? 0,
            purchaseRateOriginal: det.purchaseRateOriginal ?? det.purchaseRate ?? 0,
            discount: det.discount ?? 0,
            discountAmount: det.discountAmount ?? 0,
            grossAmount: det.grossAmount ?? 0,
            netAmount: det.netAmount ?? 0,
            amount: det.amount ?? 0,
            taxId: det.taxId ?? 0,
            taxRate: det.taxRate ?? 0,
            taxAmount: det.taxAmount ?? 0,
            batchId: det.batchId ?? 0,
            baseUnitId: det.baseUnitId ?? 0,
            unitConversion: det.unitConversion ?? 1,
            noOfDecimalplaces: det.noOfDecimalplaces ?? (this.company?.noofDecimal ?? 2),
            taxCalculateMasterHeaderId: det.taxCalculateMasterHeaderId ?? 0,
            purchaseOrderDetailsId: det.purchaseOrderDetailsId ?? 0,
            flatDiscount: 0,
            tdsPercent: 0,
            tdsCessPercent: 0,
            tdsSurchargePercent: 0,
            tdsAmount: 0,
            tdsCessAmount: 0,
            tdsSurchargeAmount: 0,
            advancePaymentRatio: 1,
            purchaseAccountLedgerId: 0
          } as PurchaseLineItem));
          this.nextItemId = this.lineItems.length > 0
            ? Math.max(...this.lineItems.map(i => i.id)) + 1 : 1;

          // Populate batch details from barcodes — matches Blazor PopulateBatchDetailsInitially
          const barcodesByProduct = d.barcodesByProduct ?? {};
          for (const item of this.lineItems) {
            const barcodes = barcodesByProduct[item.productId] ?? [];
            if (barcodes.length > 0) {
              const details = barcodes.map((barcode: any, idx: number) => ({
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
              this.productBatchDetails.set(item.id, details);
            }
          }

          // Load multi-address if applicable
          if (this.isMultiAddress && this.ledgerId > 0) {
            this.loadSupplierAddresses(supplier!);
          }

          // Load ASN/GRN — matches Blazor GetGrnAndASN
          this.loadGrnAndAsn();

          // Load dimensions
          this.loadDimensions();

          // Load attributes — matches Blazor LoadAttributeDataOnEdit
          this.loadAttributeDataForConvert();

          // Calculate totals
          this.recalculateAll();
          this.checkAndApplyAdvanceTax();
        } else {
          this.notify.error(res.message || 'Failed to load order data');
          this.router.navigate(['/app/purchase/invoice']);
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.notify.error('Failed to load order data');
        this.router.navigate(['/app/purchase/invoice']);
      }
    });
  }

  /**
   * Load attribute data when converting from PO.
   * Uses orderMasterId with 'Purchase Order' type to load PO's saved attribute values.
   * Matches Blazor LoadAttributeDataOnEdit() which uses master.PurchaseOrderMasterId.
   */
  private loadAttributeDataForConvert(): void {
    if (this.warehouseId <= 0) return;
    this.purchaseService.getAttributeMappingsForEdit(
      this.warehouseId, this.purchaseOrderMasterId, 'Purchase Order'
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

  private loadFormData(): void {
    this.isLoading = true;
    this.purchaseService.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const d = res.data;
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
          this.invoiceSetting = d.invoiceSetting;
          this.currencySymbol = this.company?.currencySymbol ?? '';
          this.companyCurrencyId = this.company?.currencyId ?? 0;
          this.currencyId = this.company?.currencyId ?? 0;

          // Set defaults
          this.warehouseId = this.company?.warehouseId ?? 0;
          this.applyWarehouseDefaults();
          this.showCurrencyAccordion = (this.currencies?.length ?? 0) > 0;
          this.loadAttributeData();
          this.loadDimensions();
          this.addLineItem();
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to load form data');
        this.isLoading = false;
      }
    });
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

    // TDS — matches Blazor CalculateTotal() TDS lookup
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

    // Due date from credit days — matches Blazor UpdateDueDateByLedger
    if (supplier.creditDays > 0) {
      const due = new Date(this.voucherDate);
      due.setDate(due.getDate() + supplier.creditDays);
      this.dueDate = due.toISOString().split('T')[0];
    }

    // Multi-address
    this.isMultiAddress = supplier.isMultiAddress ?? false;
    this.loadSupplierAddresses(supplier);

    // Reload ASN/GRN — matches Blazor GetGrnAndASN on supplier change
    this.loadGrnAndAsn();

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

    // Clear line items on warehouse change — matches Blazor HandleWarehouseSelectionChange
    this.lineItems = [];
    this.productBatchDetails.clear();
    this.advanceTaxLedgersSummed = [];
    this.showAdvanceTaxDetails = false;
    this.addLineItem();

    // Load warehouse-specific products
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

    // Reload supplier addresses based on new warehouse
    if (this.ledgerId > 0) {
      const supplier = this.suppliers.find(s => s.ledgerId === this.ledgerId);
      if (supplier) this.loadSupplierAddresses(supplier);
    }

    // Reload attribute data — matches Blazor LoadAttributeData on warehouse change
    this.loadAttributeData();
    // Reload dimensions — matches Blazor LoadDimensions
    this.loadDimensions();
    // Reload ASN/GRN — matches Blazor GetGrnAndASN
    this.loadGrnAndAsn();

    this.recalculateAll();
  }

  private applyWarehouseDefaults(): void {
    const warehouse = this.warehouses.find(w => w.warehouseId === this.warehouseId);
    if (warehouse) {
      this.showTesterQtyColumn = warehouse.enableTesterQty ?? false;
      this.showFOCQtyColumn = warehouse.enableFOCQty ?? false;
      this.salePersonId = warehouse.defaultPurchasePersonId ?? 0;
      this.isAdvanceTax = warehouse.isAdvanceTax ?? false;
      // Dimension — matches Blazor LoadDimensions: warehouse.EnablePurchaseDimension + PurchaseDimensionCategoryNameId
      this.enableDimension = warehouse.enablePurchaseDimension ?? false;
      this.dimensionCategoryNameId = warehouse.purchaseDimensionCategoryNameId ?? 0;
      this.approvalWorkFlow = (warehouse as any).approvalWorkflow ?? false;
      this.disabledByApprovalWorkFlow = this.approvalWorkFlow;
    }
  }

  // ════════════════════════════════════════════════════════
  // Line Items — matches Blazor product management
  // ════════════════════════════════════════════════════════

  addLineItem(): void {
    this.lineItems.push(emptyLineItem(this.nextItemId++));
  }

  onProductChange(item: PurchaseLineItem): void {
    // Duplicate check — matches Blazor AddUpdateProduct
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
      item.taxRate = tax?.rate ?? 0;

      this.calculateItemAmounts(item);
      this.setProductUnitConversion(item);
      this.recalculateAll();
      this.checkAndApplyAdvanceTax();
    } else {
      // Product cleared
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
    // When advance tax is enabled, individual tax rate is overridden — matches Blazor UpdateTaxRate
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

  /** Voucher date change — matches Blazor TaxAreaForDateChange / OnChangeInvoiceDate */
  onVoucherDateChange(): void {
    // Update due date from supplier credit days
    const supplier = this.suppliers.find(s => s.ledgerId === this.ledgerId);
    if (supplier && supplier.creditDays > 0) {
      const due = new Date(this.voucherDate);
      due.setDate(due.getDate() + supplier.creditDays);
      this.dueDate = due.toISOString().split('T')[0];
    }

    // Refresh invoice setting for the new date
    this.purchaseService.getInvoiceSetting(this.voucherDate).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          this.invoiceSetting = {
            voucherTypeId: res.data.voucherTypeId,
            prefix: res.data.prefix,
            suffix: res.data.suffix
          };
        }
      }
    });

    this.checkAndApplyAdvanceTax();
  }

  onQtyChange(item: PurchaseLineItem): void {
    this.notify.warning('Batch Details will be reset');
    this.calculateItemAmounts(item);
    // Reset batch details on qty change — matches Blazor EditItem → DeleteBatchDetails + EditBatchDetails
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
    // Reset batch details on discount change — matches Blazor EditItem
    this.deleteBatchDetails(item);
    this.initBatchDetailsForItem(item);
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  deleteLineItem(id: number): void {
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
  // Calculations — matches Blazor CalculateRowAmounts + CalculateTotal + CalculatePurchase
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

    // Advance tax summary — recalculated from already-populated taxCalculateMasterHeaderDetails
    if (this.isAdvanceTax) {
      this.advanceTaxLedgersSummed = calculateAdvanceTaxSummary(this.lineItems, []);
    } else {
      this.advanceTaxLedgersSummed = [];
    }
  }

  toggleAdvanceTaxDetails(): void {
    this.showAdvanceTaxDetails = !this.showAdvanceTaxDetails;
  }

  /**
   * Calls the server-side advance tax calculation endpoint — matches Blazor CheckAdvanceTax + CalculateAdvanceTax.
   * Populates taxCalculateMasterHeaderDetails on each line item and recalculates totals.
   */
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

  /** Delete batch details for a product row — matches Blazor DeleteBatchDetails */
  private deleteBatchDetails(item: PurchaseLineItem): void {
    this.productBatchDetails.delete(item.id);
  }

  /**
   * Matches Blazor SetProductUnitConversion:
   * 1. Sets UnitConversion = 1 (default)
   * 2. Sets BaseUnitId from the product lookup (selectedProduct.UnitId)
   * 3. Sets NoOfDecimalplaces from the selected unit
   * 4. Fetches PUOM mapping via API to get the correct Conversion
   * 5. Resets batch details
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
        this.purchaseService.getUnitConversionByProduct(selectedProduct.productId)
          .pipe(takeUntil(this.destroy$))
          .subscribe({
            next: (res: any) => {
              if (res.success && res.data) {
                const mapping = (res.data as any[]).find(
                  m => m.baseUnitId === selectedProduct.unitId && m.unitId === item.unitId
                );
                if (mapping && mapping.conversion > 0) {
                  item.unitConversion = mapping.conversion;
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

  // ════════════════════════════════════════════════════════
  // Batch Details — matches Blazor EditBatchDetails / SaveBatchDetails
  // ════════════════════════════════════════════════════════

  /**
   * Open batch modal — matches Blazor EditBatchDetails(td) with showModal=true.
   * Fetches barcodes from API per-product (lazy, like Blazor), then shows modal.
   */
  openBatchModal(item: PurchaseLineItem): void {
    this.batchModalRowId = item.id;
    this.batchModalProductName = item.productName;
    this.batchModalQty = item.qty;
    this.batchModalTesterQty = item.testerQty;
    this.batchModalFocQty = item.focQty;

    // If batch details already exist in cache, show modal directly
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

    // Not cached — fetch from API then show modal
    this.fetchAndCacheBatchDetails(item, true);
  }

  /**
   * Fetch product barcodes from API per-product and cache as batch details.
   * Matches Blazor EditBatchDetails lines 3047-3131 which calls
   * _product.GetAllProductBarcodesByWarehouse(master, productView, null, selectedBinId)
   * lazily per-product, NOT preloaded for all products.
   */
  private fetchAndCacheBatchDetails(item: PurchaseLineItem, showModal: boolean): void {
    if (item.productId <= 0 || this.warehouseId <= 0) {
      if (showModal) this.notify.error('Batch Details not found.');
      return;
    }

    // Already cached — skip API call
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

  /**
   * Build OrderBatchDetail[] from API barcode response.
   * Matches Blazor EditBatchDetails lines 3058-3104:
   * - Each barcode becomes a row
   * - Only the DefaultBarcode row gets the full qty/focQty/testerQty
   * - Others get 0
   */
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

  /**
   * Initialize batch details silently (no modal) — matches Blazor EditBatchDetails(td, false).
   * Called from EditItem (qty/discount change) and onProductChange after DeleteBatchDetails.
   */
  private initBatchDetailsForItem(item: PurchaseLineItem): void {
    if (item.productId <= 0) return;
    this.fetchAndCacheBatchDetails(item, false);
  }

  saveBatchDetails(): void {
    // Validate batch qty totals — matches Blazor SaveBatchDetails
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

  /**
   * Close batch modal without saving — matches Blazor BatchDetailsClose.
   * Blazor removes batch details and re-initializes them on Cancel.
   */
  closeBatchModal(): void {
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
    if (this.ledgerId === 0) {
      this.notify.error('Choose Supplier');
      return false;
    }
    if (this.warehouseId === 0) {
      this.notify.error('Choose Warehouse');
      return false;
    }
    if (this.salePersonId === 0) {
      this.notify.error('Choose PurchasePerson');
      return false;
    }

    // Dimension validation — matches Blazor lines 1868-1875
    if (this.enableDimension && this.dimensionCategoryNameId <= 0) {
      this.notify.error('Choose Dimension');
      return false;
    }
    if (this.enableDimension && (!this.listDimensions || this.listDimensions.length === 0)) {
      this.notify.error('Select Dimension Id from Dimension Tab');
      return false;
    }

    // Warehouse account validations — matches Blazor warehouse checks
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

      // Multi-address validation
      if (this.isMultiAddress && warehouse.enablePurchaseBillShipAddress) {
        if (!this.billAddressName) { this.notify.error('Select Bill Address'); return false; }
        if (!this.shipAddressName) { this.notify.error('Select Ship Address'); return false; }
      }

      // Warehouse method validation
      if (warehouse.warehouseMethod && warehouse.warehouseMethod !== 'Basic') {
        for (const item of validItems) {
          if (item.purchaseOrderDetailsId === 0) {
            const prod = this.products.find(p => p.productId === item.productId);
            if (prod && prod.type !== 'Service' && !prod.nonInventory) {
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

    // Batch validation — matches Blazor batch qty/foc/tester validation
    for (const item of validItems) {
      if (!this.productBatchDetails.has(item.id)) {
        this.notify.error(`Choose Batch For Product: ${item.productName}`);
        return false;
      }
      const batches = this.productBatchDetails.get(item.id)!;
      const sumQty = batches.reduce((s, b) => s + (b.quantity || 0), 0);
      const sumFoc = batches.reduce((s, b) => s + (b.focQty || 0), 0);
      const sumTester = batches.reduce((s, b) => s + (b.testerQty || 0), 0);
      if (item.qty !== sumQty) {
        this.notify.error(`Total Batch Qty in not correct for Product: ${item.productName}`);
        return false;
      }
      if (item.testerQty !== sumTester) {
        this.notify.error(`Total Batch Tester Qty in not correct for Product: ${item.productName}`);
        return false;
      }
      if (item.focQty !== sumFoc) {
        this.notify.error(`Total Batch Foc Qty in not correct for Product: ${item.productName}`);
        return false;
      }
    }

    return true;
  }

  // ════════════════════════════════════════════════════════
  // Build payload — matches Blazor master + listOrder + listBatch assembly
  // ════════════════════════════════════════════════════════

  private buildPayload(): any {
    const validItems = this.lineItems.filter(i => i.productId > 0);
    const warehouse = this.warehouses.find(w => w.warehouseId === this.warehouseId);

    const listOrder = validItems.map(item => ({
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
      // Always null — controller recalculates advance tax server-side (matches Blazor Save line 2126)
      taxCalculateMasterHeaderDetails: null,
      // Required by EF entity — populated by service layer, but must pass model validation
      tenantId: '0',
      migrationDetailsIds: ''
    }));

    // Collect batch details — matches Blazor Save() lines 2222-2306
    const listBatch: any[] = [];
    for (const item of validItems) {
      const batches = this.productBatchDetails.get(item.id) ?? [];
      for (const b of batches) {
        // Add batch if it has any quantity (qty, foc, or tester) — matches Blazor logic
        if (b.quantity > 0 || b.focQty > 0 || b.testerQty > 0) {
          // Avoid duplicates — matches Blazor: !master.listBatch.Any(b => b.BatchRowId == ... && b.RowId == ...)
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
              // Required by EF entity — populated by service layer
              tenantId: '0',
              applicableFor: '',
              status: '',
              createdBy: '',
              createdDate: new Date().toISOString(),
              voucherNo: ''
            });
          }
        }
      }
    }

    return {
      // Required [Required] fields — set by controller but must pass validation
      voucherNo: 'DRAFT',
      serialNo: '0',
      status: 'Unpaid',
      paymentStatus: 'Draft',
      userId: '',
      tenantId: '0',
      // Header fields — matches Blazor master.* fields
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
      financialYearId: this.company?.financialYearId ?? 0,
      companyRCurrencyId: this.company?.rCurrencyId ?? 0,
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
      asnMasterId: this.asnMasterId,
      grnMasterId: this.grnMasterId,
      purchaseOrderMasterId: this.purchaseOrderMasterId,
      addedDate: new Date().toISOString(),
      taxRate: 0,
      payAmount: 0,
      // String fields that must not be null (non-nullable in C# model)
      fromTaxArea: '',
      fromTaxRegNo: '',
      toTaxArea: '',
      toTaxRegNo: '',
      returnStatus: '',
      // Child collections
      listOrder,
      listBatch,
      listPaymentMaster: [],
      listDelete: [],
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

  saveDraft(): void {
    if (!this.permissions.require('Purchase Invoice', 'add')) return;
    if (!this.validate()) return;
    if (this.purchaseOrderMasterId > 0) {
      this.validateQtyLimitsThenSave('draft');
    } else {
      this.executeSaveDraft();
    }
  }

  saveAndApprove(): void {
    if (!this.permissions.require('Purchase Invoice', 'add')) return;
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
      excludeMasterId: 0,
      grnApplied: this.grnApplied,
      asnApplied: this.asnApplied,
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
          if (mode === 'draft') this.executeSaveDraft();
          else this.executeSaveAndApprove();
        }
      },
      error: () => {
        if (mode === 'draft') this.executeSaveDraft();
        else this.executeSaveAndApprove();
      }
    });
  }

  private executeSaveDraft(): void {
    this.isSavingDraft = true;
    const payload = this.buildPayload();

    this.purchaseService.saveDraft(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSavingDraft = false;
        if (res.success) {
          const masterId = res.data?.purchaseMasterId;
          if (masterId && this.listAllAttributeMaster.length > 0) {
            this.saveAttributeDetails(
              masterId,
              res.data?.voucherNo ?? this.voucherNo,
              res.data?.voucherTypeId ?? 0
            );
          }
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/invoice']);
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

    this.purchaseService.saveAndApprove(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSavingApprove = false;
        if (res.success) {
          const masterId = res.data?.purchaseMasterId;
          if (masterId && this.listAllAttributeMaster.length > 0) {
            this.saveAttributeDetails(
              masterId,
              res.data?.voucherNo ?? this.voucherNo,
              res.data?.voucherTypeId ?? 0
            );
          }
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/invoice']);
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
    this.router.navigate(['/app/purchase/invoice']);
  }

  // ════════════════════════════════════════════════════════
  // More Actions — matches Blazor Import Excel / Download Template / Get Favorite Contracts
  // ════════════════════════════════════════════════════════

  /** Import Excel — matches Blazor OpenModal → ImportExcelFile */
  onImportExcel(): void {
    this.notify.info('Import Excel — feature will be available soon');
  }

  /** Download Template — matches Blazor GenerateExcel() */
  onDownloadTemplate(): void {
    this.notify.info('Download Template — feature will be available soon');
  }

  /** Get Favorite Contracts — matches Blazor GetFavouriteContractsDataForProduct() */
  onGetFavoriteContracts(): void {
    this.notify.info('Get Favorite Contracts — feature will be available soon');
  }

  // ── Helpers ──
  trackByItemId(index: number, item: PurchaseLineItem): number {
    return item.id;
  }

  // ════════════════════════════════════════════════════════
  // ASN / GRN — matches Blazor GetGrnAndASN + HandleAsnSelectionChange + HandleGrnSelectionChange
  // ════════════════════════════════════════════════════════

  private loadGrnAndAsn(): void {
    if (this.warehouseId <= 0 || this.ledgerId <= 0) {
      this.listPurchaseASN = [];
      this.listPostedGRN = [];
      return;
    }

    this.purchaseService.getAsnList(this.warehouseId, this.ledgerId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res.success) {
            this.listPurchaseASN = res.data ?? [];
            this.cdr.detectChanges();
          }
        }
      });

    this.purchaseService.getPostedGrnList(this.warehouseId, this.ledgerId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res.success) {
            this.listPostedGRN = res.data ?? [];
            this.cdr.detectChanges();
          }
        }
      });
  }

  onAsnChange(): void {
    if (this.asnMasterId > 0) {
      this.asnApplied = true;
      this.grnMasterId = 0;
    } else {
      this.asnApplied = false;
    }
  }

  onGrnChange(): void {
    if (this.grnMasterId > 0) {
      this.grnApplied = true;
      this.asnMasterId = 0;
    } else {
      this.grnApplied = false;
    }
  }

  // ════════════════════════════════════════════════════════
  // Dimension — uses shared DimensionSelectorComponent
  // ════════════════════════════════════════════════════════

  private loadDimensions(): void {
    if (!this.enableDimension) {
      this.dimensionList = [];
      this.listDimensions = [];
      return;
    }
    // Dimension rows and modal are handled by DimensionSelectorComponent.
    // Categories are loaded by the child if dimensionCategoryList is empty.
    // Force change detection so the child picks up the new dimensionCategoryNameId.
    this.cdr.detectChanges();
  }

  onDimensionCategoryChange(): void {
    this.listDimensions = [];
    // The shared DimensionSelectorComponent reacts to dimensionCategoryNameId via ngOnChanges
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
  // Header/Footer Attributes — matches Blazor LoadAttributeData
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

  private loadAttributeData(): void {
    this.listAllAttributeMaster = [];
    if (this.warehouseId <= 0) return;
    this.purchaseService.getAttributeMappingsForEdit(
      this.warehouseId, 0, 'Purchase Invoice'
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
      // Skip DateTime.MinValue patterns
      if (raw.startsWith('0001-01-01') || raw.startsWith('1970-01-01T00:00:00.000Z') || raw === '0001-01-01') continue;
      // Already in yyyy-MM-dd format
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
      // Parse and extract LOCAL date parts to avoid UTC timezone shift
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
}
