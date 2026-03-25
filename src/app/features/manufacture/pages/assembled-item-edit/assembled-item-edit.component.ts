import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ReleaseAssembledItemService } from '../../services/release-assembled-item.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';
import { roundToZero } from '@shared/utils/round-helper';

interface ReleaseLineItem {
  id: number;
  assembledItemDetailsId: number;
  bomType: string;
  bomComments: string;
  productId: number;
  productName: string;
  skuNo: string;
  unitId: number;
  unitName: string;
  qty: number;
  totalQty: number;
  purchaseRate: number;
  amount: number;
  issueBinId: number;
  binId: number;
  bomDetailsId: number;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalPlaces: number;
  isFromNewLine: boolean;
  assembledItemPlanDetailsId: number;
  copyFromAssembledItemDetailsId: number;
  availableStock: number;
  type: string;
  nonInventory: boolean;
}

interface BatchDetail {
  batchRowId: number;
  productId: number;
  productName: string;
  batchId: number;
  batchNo: string;
  expiryDate: string | null;
  totalQuantity: number;
  poQuantity: number;
  quantity: number;
  isDefault: boolean;
  rowId: number;
}

@Component({
  selector: 'app-assembled-item-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, AttributeAccordionComponent],
  templateUrl: './assembled-item-edit.component.html',
  styleUrls: ['./assembled-item-edit.component.scss']
})
export class AssembledItemEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;
  editId = 0;

  // Master
  master: any = {
    assembledItemMasterId: 0,
    warehouseId: 0,
    bomMasterId: 0,
    bomMasterBatchNo: '',
    batchId: 0,
    productId: 0,
    assembledQty: 0,
    binId: 0,
    date: '',
    remarks: '',
    totalCost: 0,
    status: 'Open',
    unitId: 0,
    assembledItemMasterPlanId: 0,
    copyFromAssembledItemMasterId: 0,
    rate: 0,
    voucherTypeId: 0,
    financialYearId: 0,
    serialNo: 0,
    assembledNo: ''
  };

  // Lookups
  warehouses: any[] = [];
  warehouseOptions: SelectOption[] = [];
  boms: any[] = [];
  bomOptions: SelectOption[] = [];
  products: any[] = [];
  productOptions: any[] = [];
  productColumns: ColumnDef[] = [
    { field: 'productName', header: 'Product Name', width: '180px' },
    { field: 'skuNo', header: 'SKU No', width: '100px' },
    { field: 'currentStock', header: 'Stock', width: '70px' }
  ];
  units: any[] = [];
  unitOptions: SelectOption[] = [];
  bins: any[] = [];
  binOptions: SelectOption[] = [];
  binColumns: ColumnDef[] = [
    { field: 'code', header: 'Code', width: '100px' },
    { field: 'binType', header: 'Type', width: '80px' }
  ];
  assemblyBins: any[] = [];
  assemblyBinOptions: SelectOption[] = [];
  barcodes: any[] = [];
  barcodeOptions: SelectOption[] = [];
  barcodeColumns: ColumnDef[] = [
    { field: 'barcodeNo', header: 'Barcode No', width: '140px' },
    { field: 'quantity', header: 'Quantity', width: '80px' },
    { field: 'defaultLabel', header: 'Default', width: '60px' }
  ];

  bomTypeOptions: SelectOption[] = [
    { value: 'Procedure', label: 'Procedure' },
    { value: 'Product', label: 'Product' },
    { value: 'Scrap', label: 'Scrap' }
  ];

  statusOptions: SelectOption[] = [
    { value: 'Open', label: 'Open' },
    { value: 'Closed', label: 'Closed' }
  ];

  isAdvancedWarehouse = false;
  noOfDecimal = 2;

  // Line items
  lineItems: ReleaseLineItem[] = [];
  private lineCounter = 0;

  // Deleted detail IDs tracking
  deletedDetailIds: number[] = [];

  // Batch details per line (key = line.id)
  productBatchDetails: { [key: number]: BatchDetail[] } = {};

  // Batch modal
  showBatchModal = false;
  currentBatchDetails: BatchDetail[] = [];
  currentBatchLineId = 0;

  // Attributes (header/footer)
  attributes: any[] = [];

  // Per-line-item attributes
  lineAttributeDetails: { [key: number]: any[] } = {};
  showAttributeModal = false;
  currentAttributeDetails: any[] = [];
  currentAttributeLineId = 0;
  currentAttributeProductName = '';

  // Barcode creation modal
  showBarcodeModal = false;
  barcodeForm: any = {};

  @HostListener('document:keydown.escape')
  onEscKey(): void {
    if (this.showAttributeModal) { this.closeAttributeModal(); return; }
    if (this.showBarcodeModal) { this.closeBarcodeModal(); return; }
    if (this.showBatchModal) this.closeBatchModal();
  }

  constructor(
    private releaseService: ReleaseAssembledItemService,
    private notify: NotificationService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.editId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (this.editId <= 0) {
      this.notify.error('Invalid Assembled Item ID.');
      this.router.navigate(['/app/assembled-item']);
      return;
    }
    this.loadEditData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Load edit data ──
  private loadEditData(): void {
    this.releaseService.getEditData(this.editId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (!res?.success || !res.data) {
          this.notify.error(res?.message ?? 'Failed to load edit data.');
          this.isLoadingPage = false;
          return;
        }

        const d = res.data;
        const m = d.master;

        this.noOfDecimal = d.noOfDecimal ?? 2;
        this.warehouses = d.warehouses ?? [];
        this.warehouseOptions = this.warehouses.map((w: any) => ({ value: w.warehouseId, label: w.name }));
        this.units = d.units ?? [];
        this.unitOptions = this.units.map((u: any) => ({ value: u.unitId, label: u.unitName }));
        this.boms = d.boms ?? [];

        // Set master fields
        this.master.assembledItemMasterId = m.assembledItemMasterId;
        this.master.assembledNo = m.assembledNo;
        this.master.warehouseId = m.warehouseId;
        this.master.bomMasterId = m.bomMasterId;
        this.master.productId = m.productId;
        this.master.assembledQty = m.assembledQty;
        this.master.binId = m.binId;
        this.master.batchId = m.batchId;
        this.master.bomMasterBatchNo = m.bomMasterBatchNo ?? '';
        this.master.unitId = m.unitId ?? 0;
        this.master.status = m.status ?? 'Open';
        this.master.remarks = m.remarks ?? '';
        this.master.totalCost = m.totalCost ?? 0;
        this.master.rate = m.rate ?? 0;
        this.master.voucherTypeId = m.voucherTypeId;
        this.master.financialYearId = m.financialYearId;
        this.master.serialNo = m.serialNo;
        this.master.assembledItemMasterPlanId = m.assembledItemMasterPlanId ?? 0;
        this.master.copyFromAssembledItemMasterId = m.copyFromAssembledItemMasterId ?? 0;

        // Format date
        if (m.date) {
          const dt = new Date(m.date);
          this.master.date = dt.toISOString().split('T')[0];
        }

        this.isAdvancedWarehouse = !!m.isAdvancedWarehouse;
        if (!this.isAdvancedWarehouse) {
          const wh = this.warehouses.find((w: any) => w.warehouseId === m.warehouseId);
          this.isAdvancedWarehouse = !!wh?.warehouseMethod && wh.warehouseMethod !== 'Basic';
        }

        this.updateBomOptions();

        // Products, bins, assemblyBins from edit data
        this.products = d.products ?? [];
        this.productOptions = this.products.map((p: any) => ({
          value: p.productId, label: p.productName, _raw: p
        }));
        this.bins = d.bins ?? [];
        this.binOptions = this.bins.map((b: any) => ({ value: b.binId, label: b.code, _raw: b }));
        this.assemblyBins = d.assemblyBins ?? [];
        this.assemblyBinOptions = this.assemblyBins.map((b: any) => ({ value: b.binId, label: b.code, _raw: b }));

        // Barcodes
        const barcodeData = d.barcodes ?? [];
        this.barcodes = barcodeData;
        this.barcodeOptions = barcodeData.map((b: any) => ({
          value: b.barcodeNo,
          label: b.barcodeNo,
          _raw: b
        }));

        // Attributes (header/footer)
        this.attributes = (d.attributes ?? []).map((a: any) => ({
          ...a,
          attributeValues: a.attributeValues ?? []
        }));

        // Line items from details
        const details = d.details ?? [];
        const lineAttrFromApi = d.lineAttributes ?? {};

        this.lineItems = details.map((det: any, idx: number) => {
          const lineId = idx + 1;
          return {
            id: lineId,
            assembledItemDetailsId: det.assembledItemDetailsId ?? 0,
            bomType: det.bomType ?? 'Product',
            bomComments: det.bomComments ?? '',
            productId: det.productId,
            productName: det.productName ?? '',
            skuNo: det.skuNo ?? '',
            unitId: det.unitId ?? 0,
            unitName: det.unitName ?? '',
            qty: det.qty ?? 0,
            totalQty: det.totalQty ?? 0,
            purchaseRate: det.purchaseRate ?? 0,
            amount: det.amount ?? 0,
            issueBinId: det.issueBinId ?? 0,
            binId: det.binId ?? 0,
            bomDetailsId: det.bomDetailsId ?? 0,
            baseUnitId: det.baseUnitId ?? 0,
            unitConversion: det.unitConversion ?? 1,
            noOfDecimalPlaces: det.noOfDecimalplaces ?? 2,
            isFromNewLine: false,
            assembledItemPlanDetailsId: det.assembledItemPlanDetailsId ?? 0,
            copyFromAssembledItemDetailsId: det.copyFromAssembledItemDetailsId ?? 0,
            availableStock: 0,
            type: det.type ?? '',
            nonInventory: det.nonInventory ?? false
          } as ReleaseLineItem;
        });
        this.lineCounter = this.lineItems.length;

        // Populate batch details from DB data
        for (const line of this.lineItems) {
          const detData = details.find((dd: any) => dd.assembledItemDetailsId === line.assembledItemDetailsId);
          if (detData?.batches && detData.batches.length > 0) {
            this.populateBatchDetailsFromDb(line, detData.batches);
          }

          // Populate line attributes from DB data
          const detailId = line.assembledItemDetailsId;
          if (lineAttrFromApi[detailId] && lineAttrFromApi[detailId].length > 0) {
            this.lineAttributeDetails[line.id] = lineAttrFromApi[detailId].map((a: any) => ({
              attributeId: a.attributeID ?? a.attributeId,
              attributeName: a.attributeName,
              attributeType: a.attributeType,
              defaultValue: a.defaultValue ?? '',
              attributeValues: [],
              productId: a.productId,
              cartId: line.id
            }));
          }

          // Set available stock via unit conversion
          if (line.productId > 0 && line.bomType !== 'Procedure') {
            this.setProductUnitConversion(line);
          }
        }

        this.calculateTotal();
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingPage = false;
        this.notify.error('Failed to load edit data.');
      }
    });
  }

  // ── Populate batch details from existing DB data ──
  private populateBatchDetailsFromDb(line: ReleaseLineItem, dbBatches: any[]): void {
    // Load available batches from API, then merge with DB data
    this.releaseService.getLineBatchDetails(line.productId, this.master.warehouseId, line.binId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const availableBatches = res?.data ?? [];
          const batchList: BatchDetail[] = availableBatches.map((b: any, idx: number) => {
            // Find matching DB batch
            const dbBatch = dbBatches.find((db: any) => db.batchId === b.batchId);
            return {
              batchRowId: idx + 1,
              productId: b.productId,
              productName: line.productName,
              batchId: b.batchId,
              batchNo: b.batchNo,
              expiryDate: b.expiryDate,
              totalQuantity: roundToZero((b.totalQuantity ?? 0) * line.unitConversion, line.noOfDecimalPlaces),
              poQuantity: line.totalQty,
              quantity: dbBatch ? dbBatch.quantity : 0,
              isDefault: b.isDefault,
              rowId: line.id
            };
          });

          // Add any DB batches not in available list
          for (const db of dbBatches) {
            if (!batchList.find(b => b.batchId === db.batchId)) {
              batchList.push({
                batchRowId: batchList.length + 1,
                productId: db.productId,
                productName: db.productName ?? line.productName,
                batchId: db.batchId,
                batchNo: db.batchNo,
                expiryDate: db.expiryDate,
                totalQuantity: 0,
                poQuantity: line.totalQty,
                quantity: db.quantity,
                isDefault: db.isDefault,
                rowId: line.id
              });
            }
          }

          this.productBatchDetails[line.id] = batchList;
          this.cdr.detectChanges();
        }
      });
  }

  // ── Warehouse change ──
  onWarehouseChange(): void {
    if (!this.master.warehouseId) {
      this.master.binId = 0;
      this.isAdvancedWarehouse = false;
      this.products = [];
      this.productOptions = [];
      this.lineItems = [];
      this.deletedDetailIds = [];
      this.master.bomMasterId = 0;
      this.master.productId = 0;
      this.barcodes = [];
      this.barcodeOptions = [];
      return;
    }
    this.applyWarehouseContext(this.master.warehouseId);
    this.isAdvancedWarehouse = false;
    this.updateBomOptions();

    // Reset lines
    this.lineItems = [];
    this.productBatchDetails = {};
    this.deletedDetailIds = [];
    this.master.bomMasterId = 0;
    this.master.productId = 0;
    this.master.bomMasterBatchNo = '';
    this.master.batchId = 0;
    this.barcodes = [];
    this.barcodeOptions = [];

    this.loadWarehouseData(this.master.warehouseId);
    this.loadAttributes();
  }

  private applyWarehouseContext(warehouseId: number): void {
    const wh = this.warehouses.find((w: any) => w.warehouseId === warehouseId);
    this.master.binId = wh?.defaultAssemblyIssueBinId ?? 0;
  }

  private updateBomOptions(): void {
    const filtered = this.master.warehouseId > 0
      ? this.boms.filter((b: any) => b.warehouseId === this.master.warehouseId)
      : this.boms;
    this.bomOptions = filtered.map((b: any) => ({ value: b.bomMasterId, label: b.bomNo }));
  }

  private loadWarehouseData(warehouseId: number, callback?: () => void): void {
    this.releaseService.getProductsByWarehouse(warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.products = res?.data ?? [];
        this.productOptions = this.products.map((p: any) => ({
          value: p.productId, label: p.productName, _raw: p
        }));
        this.cdr.detectChanges();
        if (callback) callback();
      },
      error: () => {
        this.products = [];
        this.productOptions = [];
        if (callback) callback();
      }
    });

    this.releaseService.getBinsByWarehouse(warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? {};
        this.bins = d.bins ?? [];
        this.binOptions = this.bins.map((b: any) => ({ value: b.binId, label: b.code, _raw: b }));
        this.assemblyBins = d.assemblyBins ?? [];
        this.assemblyBinOptions = this.assemblyBins.map((b: any) => ({ value: b.binId, label: b.code, _raw: b }));
        this.cdr.detectChanges();
      }
    });
  }

  // ── Barcodes for header batch ──
  private loadBarcodes(): void {
    if (!this.master.productId || !this.master.warehouseId) return;
    this.releaseService.getProductBarcodes(this.master.productId, this.master.warehouseId, this.master.binId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.barcodes = res?.data ?? [];
          this.barcodeOptions = this.barcodes.map((b: any) => ({
            value: b.barcodeNo,
            label: b.barcodeNo,
            _raw: b
          }));
          this.cdr.detectChanges();
        }
      });
  }

  onBarcodeChange(): void {
    if (!this.master.bomMasterBatchNo) {
      this.master.batchId = 0;
      return;
    }
    this.releaseService.getBatchByBarcode(this.master.bomMasterBatchNo)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.master.batchId = res.data.batchId;
          } else {
            this.notify.error('Batch not found for selected barcode.');
            this.master.batchId = 0;
          }
        }
      });
  }

  // ── Assembled Qty change ──
  onAssembledQtyChange(): void {
    for (const line of this.lineItems) {
      if (line.bomType !== 'Procedure') {
        line.totalQty = Math.round(line.qty * (this.master.assembledQty || 0) * 1e6) / 1e6;
        line.amount = Math.round(line.totalQty * line.purchaseRate * Math.pow(10, this.noOfDecimal)) / Math.pow(10, this.noOfDecimal);
        delete this.productBatchDetails[line.id];
        this.autoPopulateBatchDetails(line);
      }
    }
    this.calculateTotal();
  }

  // ── Line item management ──
  addEmptyLine(): void {
    if (!this.master.bomMasterId || this.master.bomMasterId <= 0) {
      this.lineItems = [];
      this.notify.error('Choose Assembled Item.');
      return;
    }
    this.lineCounter++;
    this.lineItems.push({
      id: this.lineCounter,
      assembledItemDetailsId: 0,
      bomType: '',
      bomComments: '',
      productId: 0,
      productName: '',
      skuNo: '',
      unitId: 0,
      unitName: '',
      qty: 0,
      totalQty: 0,
      purchaseRate: 0,
      amount: 0,
      issueBinId: 0,
      binId: 0,
      bomDetailsId: 0,
      baseUnitId: 0,
      unitConversion: 1,
      noOfDecimalPlaces: 2,
      isFromNewLine: true,
      assembledItemPlanDetailsId: 0,
      copyFromAssembledItemDetailsId: 0,
      availableStock: 0,
      type: '',
      nonInventory: false
    });
  }

  // ── Header Bin change: propagate to all lines ──
  onHeaderBinChange(): void {
    for (const line of this.lineItems) {
      if (line.productId > 0) {
        line.binId = this.master.binId;
        this.setProductUnitConversion(line);
      }
    }
  }

  // ── Create Barcode Modal ──
  createBarcode(): void {
    if (!this.master.productId || this.master.productId <= 0) {
      this.notify.error('Select a Bill of Material first to create a barcode.');
      return;
    }
    const prod = this.products.find((p: any) => p.productId === this.master.productId);
    this.barcodeForm = {
      productId: this.master.productId,
      skuNo: prod?.skuNo ?? '',
      barcodeNo: '',
      description: '',
      lotNo: '',
      serialNo: '',
      expiryDate: '',
      mfgDate: '',
      unitPrice: prod?.salesRate ?? 0,
      mrp: prod?.mrp ?? 0,
      purchasePrice: prod?.purchaseRate ?? 0,
      discount: 0,
      avgCost: 0,
      unitOfMeasureCode: '',
      gateEntryNo: '',
      purchaseOrderNo: '',
      vendorNo: '',
      commissionAmount: 0,
      commissionPer: 0,
      purchaseType: 0,
      consignmentInvPostingGroup: '',
      variantCode: '',
      defaultBarcode: false
    };
    this.releaseService.generateBarcodeNumber().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.barcodeForm.barcodeNo = res?.data?.barcodeNo ?? '';
        this.showBarcodeModal = true;
        this.cdr.detectChanges();
      },
      error: () => {
        this.showBarcodeModal = true;
        this.cdr.detectChanges();
      }
    });
  }

  saveBarcode(): void {
    if (!this.barcodeForm.barcodeNo) {
      this.notify.error('Barcode No cannot be blank.');
      return;
    }
    if (!this.barcodeForm.skuNo) {
      this.notify.error('SKU No cannot be blank.');
      return;
    }

    this.releaseService.saveBarcode(this.barcodeForm).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.notify.success('Barcode saved successfully.');
          this.showBarcodeModal = false;
          this.master.bomMasterBatchNo = this.barcodeForm.barcodeNo;
          if (res.data?.batchId) {
            this.master.batchId = res.data.batchId;
          }
          this.loadBarcodes();
        } else {
          this.notify.error(res?.message ?? 'Failed to save barcode.');
        }
      },
      error: () => this.notify.error('Failed to save barcode.')
    });
  }

  closeBarcodeModal(): void {
    this.showBarcodeModal = false;
  }

  removeLine(index: number): void {
    const line = this.lineItems[index];
    if (line) {
      // Track deleted existing detail IDs
      if (line.assembledItemDetailsId > 0) {
        this.deletedDetailIds.push(line.assembledItemDetailsId);
      }
      delete this.productBatchDetails[line.id];
      delete this.lineAttributeDetails[line.id];
    }
    this.lineItems.splice(index, 1);
    this.calculateTotal();
  }

  onBomTypeChange(line: ReleaseLineItem): void {
    if (line.bomType === 'Procedure') {
      line.productId = 0;
      line.productName = '';
      line.unitId = 0;
      line.qty = 0;
      line.totalQty = 0;
      line.purchaseRate = 0;
      line.amount = 0;
      line.issueBinId = 0;
      line.binId = 0;
    }
    this.calculateTotal();
  }

  onLineProductChange(line: ReleaseLineItem): void {
    if (!line.productId) {
      line.productName = '';
      line.unitId = 0;
      line.qty = 0;
      line.totalQty = 0;
      line.purchaseRate = 0;
      line.amount = 0;
      line.availableStock = 0;
      this.calculateTotal();
      return;
    }
    const prod = this.products.find((p: any) => p.productId === line.productId);
    if (prod) {
      line.productName = prod.productName;
      line.skuNo = prod.skuNo ?? '';
      line.qty = 1;
      line.purchaseRate = prod.purchaseRate ?? 0;
      line.unitId = prod.unitId ?? 0;
      line.unitName = prod.unitName ?? '';
      line.baseUnitId = prod.baseUnitId ?? prod.unitId ?? 0;
      line.unitConversion = 1;
      line.noOfDecimalPlaces = prod.noOfDecimalplaces ?? 2;
      line.issueBinId = this.master.binId;
      line.totalQty = Math.round(line.qty * (this.master.assembledQty || 0) * 1e6) / 1e6;
      line.amount = Math.round(line.totalQty * line.purchaseRate * Math.pow(10, this.noOfDecimal)) / Math.pow(10, this.noOfDecimal);
      line.type = prod.type ?? '';
      line.nonInventory = prod.nonInventory ?? false;
    }
    delete this.productBatchDetails[line.id];
    delete this.lineAttributeDetails[line.id];
    if (line.productId > 0) {
      this.loadProductLineAttributes(line);
      this.setProductUnitConversion(line);
    }
    this.calculateTotal();
    this.cdr.detectChanges();
  }

  onLineTotalQtyChange(line: ReleaseLineItem): void {
    line.amount = Math.round((line.totalQty ?? 0) * (line.purchaseRate ?? 0) * Math.pow(10, this.noOfDecimal)) / Math.pow(10, this.noOfDecimal);
    delete this.productBatchDetails[line.id];
    this.autoPopulateBatchDetails(line);
    this.calculateTotal();
  }

  onLineRateChange(line: ReleaseLineItem): void {
    line.amount = Math.round((line.totalQty ?? 0) * (line.purchaseRate ?? 0) * Math.pow(10, this.noOfDecimal)) / Math.pow(10, this.noOfDecimal);
    this.calculateTotal();
  }

  onLineUnitChange(line: ReleaseLineItem): void {
    const u = this.units.find((u: any) => u.unitId === line.unitId);
    line.unitName = u?.unitName ?? '';
    this.setProductUnitConversion(line);
  }

  private setProductUnitConversion(line: ReleaseLineItem): void {
    if (line.productId > 0) {
      line.unitConversion = 1;
      const selectedProduct = this.products.find((p: any) => p.productId === line.productId);
      const selectedUnit = this.units.find((u: any) => u.unitId === line.unitId);
      line.noOfDecimalPlaces = (selectedUnit?.noOfDecimalplaces > 0) ? selectedUnit.noOfDecimalplaces : this.noOfDecimal;

      if (selectedProduct) {
        line.baseUnitId = selectedProduct.unitId ?? 0;
        line.type = selectedProduct.type ?? '';
        line.nonInventory = selectedProduct.nonInventory ?? false;
        this.releaseService.getUnitConversion(selectedProduct.productId, selectedProduct.unitId, line.unitId)
          .pipe(takeUntil(this.destroy$)).subscribe({
            next: (res: any) => {
              const conversion = res?.data?.conversion;
              if (conversion && conversion > 0) {
                line.unitConversion = conversion;
              }
              this.refreshLineStock(line);
              this.cdr.detectChanges();
            }
          });
      }
    }
  }

  private refreshLineStock(line: ReleaseLineItem): void {
    if (line.productId <= 0) {
      line.availableStock = 0;
      return;
    }
    const binId = this.isAdvancedWarehouse ? (line.binId ?? 0) : 0;
    this.releaseService.getViewStock(line.productId, this.master.warehouseId, binId, this.isAdvancedWarehouse)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const qty = res?.data?.qty ?? 0;
          line.availableStock = roundToZero(qty * line.unitConversion, line.noOfDecimalPlaces);
          this.cdr.detectChanges();
        },
        error: () => {
          line.availableStock = 0;
          this.cdr.detectChanges();
        }
      });
  }

  onLineBinChange(line: ReleaseLineItem): void {
    this.refreshLineStock(line);
  }

  private calculateTotal(): void {
    this.master.totalCost = this.lineItems
      .filter(l => l.bomType !== 'Procedure')
      .reduce((sum, l) => sum + (l.amount ?? 0), 0);
    this.master.totalCost = Math.round(this.master.totalCost * Math.pow(10, this.noOfDecimal)) / Math.pow(10, this.noOfDecimal);
  }

  // ── Batch details modal ──
  openBatchModal(line: ReleaseLineItem): void {
    if (!line.productId || line.productId <= 0) {
      this.notify.error('Select a product first.');
      return;
    }
    this.currentBatchLineId = line.id;

    if (this.productBatchDetails[line.id]) {
      for (const bd of this.productBatchDetails[line.id]) {
        bd.poQuantity = line.totalQty;
        bd.totalQuantity = roundToZero(bd.totalQuantity, line.noOfDecimalPlaces);
      }
      this.currentBatchDetails = this.productBatchDetails[line.id];
      this.showBatchModal = true;
      return;
    }

    this.releaseService.getLineBatchDetails(line.productId, this.master.warehouseId, line.binId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const data = res?.data ?? [];
          const batchList: BatchDetail[] = data.map((b: any, idx: number) => ({
            batchRowId: idx + 1,
            productId: b.productId,
            productName: line.productName,
            batchId: b.batchId,
            batchNo: b.batchNo,
            expiryDate: b.expiryDate,
            totalQuantity: roundToZero((b.totalQuantity ?? 0) * line.unitConversion, line.noOfDecimalPlaces),
            poQuantity: line.totalQty,
            quantity: b.isDefault ? line.totalQty : 0,
            isDefault: b.isDefault,
            rowId: line.id
          }));

          this.productBatchDetails[line.id] = batchList;
          this.currentBatchDetails = batchList;
          this.showBatchModal = true;
          this.cdr.detectChanges();
        },
        error: () => this.notify.error('Failed to load batch details.')
      });
  }

  saveBatchDetails(): void {
    const lineId = this.currentBatchLineId;
    const line = this.lineItems.find(l => l.id === lineId);
    if (line) {
      const batchList = this.productBatchDetails[lineId] ?? [];
      const totalBatchQty = batchList.reduce((sum, b) => sum + (b.quantity ?? 0), 0);
      if (totalBatchQty !== line.totalQty) {
        this.notify.error('Total batch quantities do not match the product Qty.');
        return;
      }
    }
    this.showBatchModal = false;
  }

  closeBatchModal(): void {
    this.showBatchModal = false;
  }

  private autoPopulateBatchDetails(line: ReleaseLineItem): void {
    if (!line.productId || line.productId <= 0 || line.bomType === 'Procedure') return;
    if (this.productBatchDetails[line.id]) return;

    this.releaseService.getLineBatchDetails(line.productId, this.master.warehouseId, line.binId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const data = res?.data ?? [];
          const batchList: BatchDetail[] = data.map((b: any, idx: number) => ({
            batchRowId: idx + 1,
            productId: b.productId,
            productName: line.productName,
            batchId: b.batchId,
            batchNo: b.batchNo,
            expiryDate: b.expiryDate,
            totalQuantity: roundToZero((b.totalQuantity ?? 0) * line.unitConversion, line.noOfDecimalPlaces),
            poQuantity: line.totalQty,
            quantity: b.isDefault ? line.totalQty : 0,
            isDefault: b.isDefault,
            rowId: line.id
          }));
          this.productBatchDetails[line.id] = batchList;
          this.cdr.detectChanges();
        }
      });
  }

  // ── Attributes ──
  private loadAttributes(): void {
    if (this.master.warehouseId > 0) {
      this.releaseService.getAttributes(this.master.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.attributes = (res?.data ?? []).map((a: any) => ({
            ...a,
            attributeValues: a.attributeValues ?? []
          }));
          this.cdr.detectChanges();
        }
      });
    } else {
      this.attributes = [];
    }
  }

  // ── Per-line-item attributes ──
  private loadProductLineAttributes(line: ReleaseLineItem): void {
    if (!line.productId || line.productId <= 0) return;
    this.releaseService.getProductLineAttributes(line.productId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const data = res?.data ?? [];
        if (data.length > 0) {
          this.lineAttributeDetails[line.id] = data.map((a: any) => ({
            attributeId: a.attributeId,
            attributeName: a.attributeName,
            attributeType: a.attributeType,
            defaultValue: a.defaultValue ?? '',
            attributeValues: a.attributeValues ?? [],
            productId: line.productId,
            cartId: line.id
          }));
        }
        this.cdr.detectChanges();
      }
    });
  }

  editAttributes(line: ReleaseLineItem): void {
    if (!line.productId || line.productId <= 0) {
      this.notify.error('Select a product first.');
      return;
    }
    const attrs = this.lineAttributeDetails[line.id];
    if (!attrs || attrs.length === 0) {
      this.notify.warning('No Attributes');
      return;
    }
    this.currentAttributeLineId = line.id;
    this.currentAttributeProductName = line.productName;
    this.currentAttributeDetails = attrs;
    this.showAttributeModal = true;
  }

  saveAttributeModal(): void {
    this.showAttributeModal = false;
  }

  closeAttributeModal(): void {
    this.showAttributeModal = false;
  }

  // ── Update (Save) ──
  async save(): Promise<void> {
    if (this.isProcessing) return;

    // Mandatory attribute check
    if (!this.checkMandatoryAttributes()) return;

    // Validations
    if (!this.lineItems.length) {
      this.notify.error('Add at least 1 product.');
      return;
    }
    if (!this.master.bomMasterId) {
      this.notify.error('Choose Assembled Item.');
      return;
    }
    if (!this.master.productId) {
      this.notify.error('Invalid entry. Product not resolved from BOM.');
      return;
    }
    if (!this.master.status) {
      this.notify.error('Select Status.');
      return;
    }
    if (this.master.assembledQty <= 0) {
      this.notify.error('Assembled Qty should be greater than 0.');
      return;
    }
    if (this.master.batchId <= 0) {
      this.notify.error('Select Batch for Assembled Item.');
      return;
    }
    if (!this.master.bomMasterBatchNo) {
      this.notify.error('Select Batch for Assembled Item.');
      return;
    }

    // Batch details must exist for product lines
    const productLinesWithBatch = this.lineItems.filter(l => l.bomType !== 'Procedure' && l.bomType !== 'Scrap' && l.productId > 0);
    if (productLinesWithBatch.length > 0 && Object.keys(this.productBatchDetails).length === 0) {
      this.notify.error('Choose Batch for Product List.');
      return;
    }

    this.isProcessing = true;

    try {
      // Bin validation for advanced warehouse
      if (this.isAdvancedWarehouse && this.master.binId <= 0) {
        this.notify.error('Choose Bin.');
        this.isProcessing = false;
        return;
      }
      if (this.isAdvancedWarehouse && this.master.binId > 0) {
        const binCheck: any = await this.releaseService.checkBin(this.master.binId).toPromise();
        if (!binCheck?.data?.exists) {
          this.notify.error('Header Bin not found in Bin Master.');
          this.isProcessing = false;
          return;
        }
        if (binCheck?.data?.blocked) {
          this.notify.error('Header Bin is blocked.');
          this.isProcessing = false;
          return;
        }
      }

      // Build details and batch arrays
      const details: any[] = [];
      const batchDetails: any[] = [];

      for (const item of this.lineItems) {
        if (item.bomType !== 'Procedure' && item.productId <= 0) {
          this.notify.error('Select Product when Type is: ' + (item.bomType || 'Product'));
          this.isProcessing = false;
          return;
        }
        if (item.productId > 0 && item.productId === this.master.productId) {
          this.notify.error('Assembled Item and Line Product cannot be same.');
          this.isProcessing = false;
          return;
        }
        if (item.productId > 0 && !item.unitId) {
          this.notify.error('Select Unit for: ' + item.productName);
          this.isProcessing = false;
          return;
        }
        if (item.productId > 0 && (!item.unitConversion || item.unitConversion <= 0)) {
          this.notify.error('Valid Product UnitOfMeasure Not found for ' + item.productName);
          this.isProcessing = false;
          return;
        }

        // Advanced warehouse bin validations
        if (item.productId > 0 && this.isAdvancedWarehouse) {
          if (item.issueBinId <= 0) {
            this.notify.error('Choose From Issue Bin for Product: ' + item.productName);
            this.isProcessing = false;
            return;
          }
          if (item.binId <= 0) {
            this.notify.error('Choose Bin for Product: ' + item.productName);
            this.isProcessing = false;
            return;
          }
        }

        // Batch validation (skip for Scrap type)
        if (item.productId > 0 && item.bomType !== 'Scrap') {
          if (!this.productBatchDetails[item.id]) {
            this.notify.error('Choose Batch for Product: ' + item.productName);
            this.isProcessing = false;
            return;
          }
          const batchList = this.productBatchDetails[item.id];
          const sumQty = batchList.reduce((s, b) => s + (b.quantity ?? 0), 0);
          if (item.totalQty !== sumQty) {
            this.notify.error('Total Batch Qty is not correct for Product: ' + item.productName);
            this.isProcessing = false;
            return;
          }

          // Stock validation when Status=Closed (skip Service type and NonInventory)
          if (this.master.status === 'Closed' && item.type !== 'Service' && !item.nonInventory) {
            for (const bd of batchList) {
              if (bd.quantity > 0 && bd.quantity > bd.totalQuantity) {
                this.notify.error('Batch Qty exceeds available stock for Product: ' + item.productName + ' (Batch: ' + bd.batchNo + ')');
                this.isProcessing = false;
                return;
              }
            }
          }

          for (const bd of batchList) {
            if (bd.quantity > 0) {
              batchDetails.push({
                batchRowId: bd.batchRowId,
                productId: bd.productId,
                productName: bd.productName,
                batchId: bd.batchId,
                batchNo: bd.batchNo,
                expiryDate: bd.expiryDate,
                poQuantity: bd.poQuantity,
                quantity: bd.quantity,
                isDefault: bd.isDefault,
                rowId: bd.rowId
              });
            }
          }
        }

        details.push({
          assembledItemDetailsId: item.assembledItemDetailsId,
          productId: item.productId,
          bomDetailsId: item.bomDetailsId,
          qty: item.qty,
          totalQty: item.totalQty,
          unitId: item.unitId,
          rate: item.purchaseRate,
          amount: item.amount,
          bomType: item.bomType || 'Product',
          bomComments: item.bomComments,
          issueBinId: item.issueBinId,
          binId: item.binId,
          rowId: item.id,
          assembledItemPlanDetailsId: item.assembledItemPlanDetailsId,
          copyFromAssembledItemDetailsId: item.copyFromAssembledItemDetailsId,
          baseUnitId: item.baseUnitId,
          unitConversion: item.unitConversion,
          noOfDecimalPlaces: item.noOfDecimalPlaces
        });
      }

      const payload: any = {
        assembledItemMasterId: this.master.assembledItemMasterId,
        productId: this.master.productId,
        bomMasterId: this.master.bomMasterId,
        bomMasterBatchNo: this.master.bomMasterBatchNo,
        batchId: this.master.batchId,
        warehouseId: this.master.warehouseId,
        binId: this.master.binId,
        assembledQty: this.master.assembledQty,
        date: this.master.date,
        remarks: this.master.remarks,
        totalCost: this.master.totalCost,
        status: this.master.status,
        isAdvancedWarehouse: this.isAdvancedWarehouse,
        unitId: this.master.unitId,
        rate: this.master.rate,
        assembledItemMasterPlanId: this.master.assembledItemMasterPlanId,
        copyFromAssembledItemMasterId: this.master.copyFromAssembledItemMasterId,
        details,
        batchDetails,
        deletedDetailIds: this.deletedDetailIds,
        attributes: this.buildLineAttributePayload(),
        headerFooterAttributes: this.buildAttributePayload()
      };

      this.releaseService.update(payload).pipe(takeUntil(this.destroy$)).subscribe({
        next: (saveRes: any) => {
          this.isProcessing = false;
          if (saveRes?.success) {
            this.notify.success('Assembled Item updated successfully.');
            this.router.navigate(['/app/assembled-item']);
          } else {
            this.notify.error(saveRes?.message ?? 'Failed to update Assembled Item.');
          }
        },
        error: () => {
          this.isProcessing = false;
          this.notify.error('Failed to update Assembled Item.');
        }
      });
    } catch {
      this.isProcessing = false;
      this.notify.error('An error occurred during update.');
    }
  }

  private checkMandatoryAttributes(): boolean {
    for (const attr of this.attributes) {
      if (attr.isMandatory && !attr.defaultValue) {
        this.notify.error('Mandatory Attribute Value For: ' + attr.attributeName);
        return false;
      }
    }
    return true;
  }

  private buildLineAttributePayload(): any[] {
    const result: any[] = [];
    for (const key of Object.keys(this.lineAttributeDetails)) {
      const attrs = this.lineAttributeDetails[+key];
      if (attrs) {
        for (const a of attrs) {
          result.push({
            attributeId: a.attributeId,
            attributeName: a.attributeName,
            attributeType: a.attributeType,
            defaultValue: a.defaultValue,
            productId: a.productId,
            cartId: a.cartId
          });
        }
      }
    }
    return result;
  }

  private buildAttributePayload(): any[] {
    return this.attributes.map((a: any) => ({
      attributeId: a.attributeID ?? a.attributeId,
      attributeName: a.attributeName,
      attributeType: a.attributeType,
      defaultValue: a.defaultValue,
      isMandatory: a.isMandatory,
      isFixedValue: a.isFixedValue,
      printArea: a.printArea,
      sequenceNo: a.sequenceNo
    }));
  }
}
