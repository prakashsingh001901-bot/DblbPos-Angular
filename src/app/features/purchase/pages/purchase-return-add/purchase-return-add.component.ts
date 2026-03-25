import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { AdvanceTaxService } from '@core/services/advance-tax.service';
import { PermissionService } from '@core/services/permission.service';
import { PurchaseReturnService } from '../../services/purchase-return.service';
import { SearchableSelectComponent, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import { BatchDetailsModalComponent } from '@shared/components/batch-details-modal/batch-details-modal.component';
import { DimensionSelectorComponent } from '@shared/components/dimension-selector/dimension-selector.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';
import {
  PurchaseLineItem, SupplierLookup, TaxLookup,
  WarehouseLookup, UnitLookup, ProductLookup, SalePurchPerson,
  BatchLookup, CompanyInfo, GeneralSettingInfo, InvoiceSettingInfo,
  SupplierAddress, OrderBatchDetail, TdsMasterLookup, CurrencyLookup,
  ProductBarcodeInfo, DimensionCategoryLookup, AttributeMasterDetail, DimensionRowView,
  emptyLineItem, calculateRowAmounts, calculatePurchaseTotals,
  calculateAdvanceTaxSummary, AdvanceTaxLedger
} from '@core/models/purchase.models';

/**
 * Purchase Return Add — matches Blazor PurchaseReturnAdd.razor
 *
 * Dual-mode: "add" fresh vs numeric convert-from-invoice (PurchaseMasterId)
 * Convert mode: disableEdit=true — supplier, warehouse, product, tax ALL disabled
 * NO ASN/GRN/DueDate/SupplierInvoiceNo/Reference fields
 * Only Approved button (Draft commented out in Blazor)
 */
@Component({
  selector: 'app-purchase-return-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, BatchDetailsModalComponent, DimensionSelectorComponent, AttributeAccordionComponent],
  templateUrl: './purchase-return-add.component.html',
  styleUrls: ['./purchase-return-add.component.scss']
})
export class PurchaseReturnAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isSavingApprove = false;
  isSavingDraft = false;

  routeId = 'add';

  // Lookups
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

  // Advance Tax
  isAdvanceTax = false;
  showAdvanceTaxDetails = false;
  advanceTaxLedgersSummed: AdvanceTaxLedger[] = [];

  // Master (header)
  voucherNo = 'DRAFT';
  ledgerId = 0;
  warehouseId = 0;
  voucherDate: string = new Date().toISOString().split('T')[0];
  salePersonId = 0;
  narration = '';
  disPer = 0;
  currencyExchangeRate = 1;
  currencySymbol = '';
  currencyId = 0;
  companyCurrencyId = 0;

  // Convert mode — links back to the invoice
  purchaseMasterId = 0;
  disableEdit = false;

  // Dimension
  enableDimension = false;
  dimensionCategoryNameId = 0;
  dimensionList: DimensionCategoryLookup[] = [];
  listDimensions: DimensionRowView[] = [];

  // Header/Footer Attributes
  listAllAttributeMaster: AttributeMasterDetail[] = [];

  // Currency Info accordion
  showCurrencyAccordion = false;

  // Computed totals
  totalAmount = 0;
  netAmounts = 0;
  totalTax = 0;
  totalTdsAmount = 0;
  grandTotal = 0;
  roundOff = 0;

  get advanceTaxRoundOff(): number {
    if (!this.isAdvanceTax || this.advanceTaxLedgersSummed.length === 0) return 0;
    const summedTax = this.advanceTaxLedgersSummed.reduce((s, a) => s + (a.taxAmount || 0), 0);
    return Math.round((this.totalTax - summedTax) * 100) / 100;
  }
  get advanceTaxTotal(): number {
    return this.advanceTaxLedgersSummed.reduce((s, a) => s + (a.taxAmount || 0), 0);
  }

  // Line items
  lineItems: PurchaseLineItem[] = [];
  private nextItemId = 1;

  // Feature toggles
  showTesterQtyColumn = false;
  showFOCQtyColumn = false;

  // Grid column definitions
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

  // Batch details modal
  showBatchModal = false;
  batchDetails: OrderBatchDetail[] = [];
  batchModalProductName = '';
  batchModalQty = 0;
  batchModalTesterQty = 0;
  batchModalFocQty = 0;
  private batchModalRowId = 0;
  productBatchDetails: Map<number, OrderBatchDetail[]> = new Map();

  // Supplier TDS
  supplierTdsLiable = false;
  tdsPercent = 0;
  tdsCessPercent = 0;
  tdsSurchargePercent = 0;

  // Multi-address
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
    private returnService: PurchaseReturnService,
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
      this.convertFromInvoice(numericId);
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

  private convertFromInvoice(invoiceId: number): void {
    this.isLoading = true;
    this.returnService.getConvertFromInvoice(invoiceId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const d = res.data;
          const invoice = d.invoice;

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

          // Master fields from invoice
          this.purchaseMasterId = invoice.purchaseMasterId;
          this.ledgerId = invoice.ledgerId;
          this.warehouseId = invoice.warehouseId;
          this.narration = invoice.narration ?? '';
          this.showTesterQtyColumn = invoice.enableTester ?? false;
          this.showFOCQtyColumn = invoice.enableFOC ?? false;
          this.isMultiAddress = invoice.isMultiAddress ?? false;
          this.shipAddressName = invoice.shipAddressName ?? '';
          this.billAddressName = invoice.billAddressName ?? '';
          this.enableDimension = invoice.enableDimension ?? false;
          this.dimensionCategoryNameId = invoice.dimensionCategoryNameId ?? 0;
          this.salePersonId = invoice.salePersonId ?? 0;

          // Currency from invoice
          this.currencyId = invoice.currencyId ?? this.company?.currencyId ?? 0;
          this.currencySymbol = invoice.currencySymbol ?? this.company?.currencySymbol ?? '';
          this.currencyExchangeRate = invoice.currencyExchangeRate ?? 1;
          this.companyCurrencyId = invoice.companyCurrencyId ?? this.company?.currencyId ?? 0;
          this.showCurrencyAccordion = (this.currencies?.length ?? 0) > 0;

          // Dates — Blazor: Date=DateTime.Now, VoucherNo="DRAFT"
          this.voucherDate = new Date().toISOString().split('T')[0];
          this.voucherNo = 'DRAFT';

          // Warehouse config
          this.isAdvanceTax = d.isAdvanceTax ?? false;

          // Convert mode — disable editing
          this.disableEdit = true;

          // TDS from supplier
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

          // Map adjusted product list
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
            netAmountForTds: det.netAmountForTds ?? 0,
            amount: det.amount ?? 0,
            totalAmount: det.totalAmount ?? 0,
            taxId: det.taxId ?? 0,
            taxRate: det.taxRate ?? 0,
            taxAmount: det.taxAmount ?? 0,
            batchId: det.batchId ?? 0,
            batchNo: det.batchNo ?? '',
            baseUnitId: det.baseUnitId ?? 0,
            unitConversion: det.unitConversion ?? 1,
            noOfDecimalplaces: det.noOfDecimalplaces ?? (this.company?.noofDecimal ?? 2),
            taxCalculateMasterHeaderId: det.taxCalculateMasterHeaderId ?? 0,
            taxCalculateMasterHeaderDetails: det.taxCalculateMasterHeaderDetails ?? null,
            purchaseOrderDetailsId: 0,
            purchaseDetailsId: det.purchaseDetailsId ?? 0,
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

          // Populate batch details from barcodes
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

          // Load dimensions
          this.loadDimensions();

          // Load attributes from invoice
          this.loadAttributeDataForConvert();

          // Calculate totals
          this.recalculateAll();
          this.checkAndApplyAdvanceTax();
        } else {
          this.notify.error(res.message || 'Failed to load invoice data');
          this.router.navigate(['/app/purchase/return']);
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.notify.error('Failed to load invoice data');
        this.router.navigate(['/app/purchase/return']);
      }
    });
  }

  private loadAttributeDataForConvert(): void {
    if (this.warehouseId <= 0) return;
    this.returnService.getAttributeMappingsForEdit(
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

  private loadFormData(): void {
    this.isLoading = true;
    this.returnService.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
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

          // Blazor: VoucherNo="DRAFT", Date=DateTime.Now, LedgerId=0, TaxId=0
          this.voucherNo = 'DRAFT';
          this.ledgerId = 0;
          this.narration = '';

          // Blazor: DefaultWarehouse from UserWarehouseMapping, fallback company.WarehouseId
          const defaultWh = d.defaultWarehouseId ?? 0;
          this.warehouseId = defaultWh > 0 ? defaultWh : (this.company?.warehouseId ?? 0);
          this.applyWarehouseDefaults();
          this.showCurrencyAccordion = (this.currencies?.length ?? 0) > 0;
          this.loadAttributeData();
          this.loadDimensions();
          this.addLineItem();
          this.recalculateAll();
          this.checkAndApplyAdvanceTax();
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
  // Supplier Selection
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

    this.isMultiAddress = supplier.isMultiAddress ?? false;
    this.loadSupplierAddresses(supplier);

    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  private loadSupplierAddresses(supplier: SupplierLookup): void {
    const warehouse = this.warehouses.find(w => w.warehouseId === this.warehouseId);
    if (supplier.isMultiAddress && warehouse?.enableSalesBillShipAddress) {
      this.returnService.getSupplierAddresses(supplier.ledgerId).pipe(takeUntil(this.destroy$)).subscribe({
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
  // Warehouse Selection
  // ════════════════════════════════════════════════════════

  onWarehouseChange(): void {
    this.notify.warning('Barcode Details will be Reset');
    this.applyWarehouseDefaults();

    this.lineItems = [];
    this.productBatchDetails.clear();
    this.advanceTaxLedgersSummed = [];
    this.showAdvanceTaxDetails = false;
    this.addLineItem();

    if (this.warehouseId > 0) {
      this.returnService.getProductsByWarehouse(this.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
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

    this.loadAttributeData();
    this.loadDimensions();
    this.recalculateAll();
  }

  private applyWarehouseDefaults(): void {
    const warehouse = this.warehouses.find(w => w.warehouseId === this.warehouseId);
    if (warehouse) {
      this.showTesterQtyColumn = warehouse.enableTesterQty ?? false;
      this.showFOCQtyColumn = warehouse.enableFOCQty ?? false;
      // Blazor does NOT set SalePersonId from warehouse — it's separate
      this.isAdvanceTax = warehouse.isAdvanceTax ?? false;
      this.enableDimension = warehouse.enablePurchaseDimension ?? false;
      this.dimensionCategoryNameId = warehouse.purchaseDimensionCategoryNameId ?? 0;
    }
  }

  // ════════════════════════════════════════════════════════
  // Line Items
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
      item.taxRate = tax?.rate ?? 0;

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
    // Blazor editUnit→SetProductUnitConversion: fetch conversion + reset batch
    this.calculateItemAmounts(item);
    this.setProductUnitConversion(item);
    this.recalculateAll();
  }

  onQtyChange(item: PurchaseLineItem): void {
    // Blazor EditItem: silent batch reset, no warning
    this.calculateItemAmounts(item);
    this.deleteBatchDetails(item);
    this.initBatchDetailsForItem(item);
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  onRateChange(item: PurchaseLineItem): void {
    // Blazor EditPurchaseRate: recalculate only, NO batch reset
    this.calculateItemAmounts(item);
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
    // Blazor EditItem: silent batch reset, no warning
    this.calculateItemAmounts(item);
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
  // Calculations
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

  // Blazor TaxAreaForDateChange: recalc advance tax on date change
  onVoucherDateChange(): void {
    this.recalculateAll();
    this.checkAndApplyAdvanceTax();
  }

  // Blazor TaxAreaForMultiAddressChange: recalc advance tax on address change
  onAddressChange(): void {
    this.checkAndApplyAdvanceTax();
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
        this.returnService.getUnitConversionByProduct(selectedProduct.productId)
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
  // Batch Details
  // ════════════════════════════════════════════════════════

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

    this.returnService.getProductBarcodes(this.warehouseId, item.productId)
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
    const item = this.lineItems.find(i => i.id === this.batchModalRowId);
    if (item) {
      this.productBatchDetails.delete(item.id);
      this.initBatchDetailsForItem(item);
    }
    this.showBatchModal = false;
  }

  // ════════════════════════════════════════════════════════
  // Validation
  // ════════════════════════════════════════════════════════

  private validate(): boolean {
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
    // Blazor does NOT validate PurchasePerson as required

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

      if (this.isMultiAddress && warehouse.enableSalesBillShipAddress) {
        if (!this.billAddressName) { this.notify.error('Select Bill Address'); return false; }
        if (!this.shipAddressName) { this.notify.error('Select Ship Address'); return false; }
      }
    }

    // Batch validation
    if (this.productBatchDetails.size === 0) {
      this.notify.error('Choose Batch');
      return false;
    }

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

      // Return-specific: batch stock validation for non-Service/non-Inventory
      const prod = this.products.find(p => p.productId === item.productId);
      if (prod && prod.type !== 'Service' && !prod.nonInventory) {
        for (const b of batches) {
          if (b.quantity > 0 && b.totalQuantity < b.quantity) {
            this.notify.error(`Insufficient stock for batch ${b.batchNo} of product ${item.productName}. Available: ${b.totalQuantity}, Required: ${b.quantity}`);
            return false;
          }
        }
      }
    }

    return true;
  }

  // ════════════════════════════════════════════════════════
  // Build payload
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
      purchaseDetailsId: (item as any).purchaseDetailsId ?? 0,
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
      voucherNo: '',
      serialNo: '0',
      status: 'Approved',
      userId: '',
      tenantId: '0',
      ledgerId: this.ledgerId,
      date: this.voucherDate,
      warehouseId: this.warehouseId,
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
      purchaseMasterId: this.purchaseMasterId,
      addedDate: new Date().toISOString(),
      taxRate: 0,
      payAmount: 0,
      fromTaxArea: '',
      fromTaxRegNo: '',
      toTaxArea: '',
      toTaxRegNo: '',
      listOrder,
      listBatch,
      listDelete: [],
      listDetails: [],
      listDimensions: this.sanitizeDimensions(this.listDimensions),
      listAttributeDetails: this.listAllAttributeMaster
    };
  }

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
  // Save Actions — matches Blazor Save() (Draft) + Approved()
  // ════════════════════════════════════════════════════════

  /** Save as draft — matches Blazor Save() → VoucherNo=DRAFT, Status=Draft */
  saveDraft(): void {
    if (!this.permissions.require('Purchase Return', 'add')) return;
    if (!this.validate()) return;
    if (this.purchaseMasterId > 0) {
      this.validateQtyLimitsThenSave('draft');
    } else {
      this.executeSaveDraft();
    }
  }

  saveAndApprove(): void {
    if (!this.permissions.require('Purchase Return', 'add')) return;
    if (!this.validate()) return;
    if (this.purchaseMasterId > 0) {
      this.validateQtyLimitsThenSave('approve');
    } else {
      this.executeSaveAndApprove();
    }
  }

  private validateQtyLimitsThenSave(mode: string): void {
    const validItems = this.lineItems.filter(i => i.productId > 0);
    const payload = {
      purchaseMasterId: this.purchaseMasterId,
      warehouseId: this.warehouseId,
      excludeMasterId: 0,
      products: validItems.map(item => ({
        productName: item.productName,
        purchaseDetailsId: (item as any).purchaseDetailsId ?? 0,
        qty: item.qty,
        testerQty: item.testerQty,
        focQty: item.focQty
      }))
    };

    if (mode === 'draft') this.isSavingDraft = true;
    else this.isSavingApprove = true;

    this.returnService.validateQty(payload).pipe(takeUntil(this.destroy$)).subscribe({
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
              `${v.productName}: Qty = ${v.qty}/${v.orderedQty}, FOC = ${v.focQty ?? 0}/${v.orderedFocQty ?? 0}, Tester = ${v.testerQty ?? 0}/${v.orderedTesterQty ?? 0}`
            ).join('\n');
            this.notify.error('Quantities exceed invoice limits:\n' + details);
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

    this.returnService.saveDraft(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSavingDraft = false;
        if (res.success) {
          const masterId = res.data?.purchaseReturnMasterId;
          if (masterId && this.listAllAttributeMaster.length > 0) {
            this.saveAttributeDetails(
              masterId,
              res.data?.voucherNo ?? this.voucherNo,
              res.data?.voucherTypeId ?? 0
            );
          }
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/return']);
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

    this.returnService.saveAndApprove(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSavingApprove = false;
        if (res.success) {
          const masterId = res.data?.purchaseReturnMasterId;
          if (masterId && this.listAllAttributeMaster.length > 0) {
            this.saveAttributeDetails(
              masterId,
              res.data?.voucherNo ?? this.voucherNo,
              res.data?.voucherTypeId ?? 0
            );
          }
          this.notify.success('Saved in successfully');
          this.router.navigate(['/app/purchase/return']);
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

  private saveAttributeDetails(masterId: number, voucherNo: string, voucherTypeId: number): void {
    for (const attr of this.listAllAttributeMaster) {
      if (attr.attributeType === 'Date' && attr.defaultDateValue) {
        attr.defaultValue = attr.defaultDateValue;
      }
    }
    this.returnService.saveAttributeDetails({
      orderMasterId: masterId,
      voucherNo: voucherNo,
      voucherTypeId: voucherTypeId,
      type: 'Purchase Return',
      warehouseId: this.warehouseId,
      listAttributeDetails: this.listAllAttributeMaster
    }).pipe(takeUntil(this.destroy$)).subscribe();
  }

  cancel(): void {
    this.router.navigate(['/app/purchase/return']);
  }

  trackByItemId(index: number, item: PurchaseLineItem): number {
    return item.id;
  }

  // ════════════════════════════════════════════════════════
  // Dimension
  // ════════════════════════════════════════════════════════

  private loadDimensions(): void {
    if (!this.enableDimension) {
      this.dimensionList = [];
      this.listDimensions = [];
      return;
    }
    this.cdr.detectChanges();
  }

  onDimensionCategoryChange(): void {
    this.listDimensions = [];
    this.cdr.detectChanges();
  }

  onDimensionChanged(dimensions: DimensionRowView[]): void {
    this.listDimensions = dimensions;
  }

  onDimensionCategoriesLoaded(categories: DimensionCategoryLookup[]): void {
    this.dimensionList = categories;
  }

  // ════════════════════════════════════════════════════════
  // Header/Footer Attributes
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
    this.returnService.getAttributeMappingsForEdit(
      this.warehouseId, 0, 'Purchase Return'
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

  private normalizeAttributeDates(attrs: AttributeMasterDetail[]): AttributeMasterDetail[] {
    for (const attr of attrs) {
      if (attr.attributeType === 'Date') {
        attr.defaultDateValue = this.toDateInputValue(attr.defaultDateValue, attr.defaultValue);
        attr.defaultValue = attr.defaultDateValue;
      }
    }
    return attrs;
  }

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
  // Currency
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
