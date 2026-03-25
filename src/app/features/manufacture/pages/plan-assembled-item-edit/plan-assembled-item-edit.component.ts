import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PlanAssembledItemService } from '../../services/plan-assembled-item.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';

interface PlanLineItem {
  id: number;
  assembledItemPlanDetailsId: number;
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
  copyFromAssembledItemPlanDetailsId: number;
  availableStock: number;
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
  selector: 'app-plan-assembled-item-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, AttributeAccordionComponent],
  templateUrl: './plan-assembled-item-edit.component.html',
  styleUrls: ['./plan-assembled-item-edit.component.scss']
})
export class PlanAssembledItemEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;
  notFound = false;
  planId = 0;

  // Master
  master: any = {
    assembledItemMasterPlanId: 0,
    assembledNo: '',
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
    voucherTypeId: 0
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

  isAdvancedWarehouse = false;
  noOfDecimal = 2;

  // Line items
  lineItems: PlanLineItem[] = [];
  private lineCounter = 0;

  // Deleted detail IDs for update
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

  @HostListener('document:keydown.escape')
  onEscKey(): void {
    if (this.showAttributeModal) { this.closeAttributeModal(); return; }
    if (this.showBatchModal) this.closeBatchModal();
  }

  constructor(
    private planService: PlanAssembledItemService,
    private notify: NotificationService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.planId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (!this.planId) {
      this.notFound = true;
      this.isLoadingPage = false;
      return;
    }
    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Load form lookups, then load edit data ──
  private loadFormLookups(): void {
    this.planService.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.noOfDecimal = d.noOfDecimal ?? 2;
        this.warehouses = d.warehouses ?? [];
        this.warehouseOptions = this.warehouses.map((w: any) => ({ value: w.warehouseId, label: w.name }));
        this.units = d.units ?? [];
        this.unitOptions = this.units.map((u: any) => ({ value: u.unitId, label: u.unitName }));
        this.boms = d.boms ?? [];

        this.loadEditData();
      },
      error: () => {
        this.isLoadingPage = false;
        this.notify.error('Failed to load form data.');
      }
    });
  }

  // ── Load existing plan data ──
  private loadEditData(): void {
    this.planService.getEditData(this.planId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (!res?.success) {
          this.notFound = true;
          this.isLoadingPage = false;
          if (res?.message) this.notify.error(res.message);
          return;
        }

        const data = res.data;
        const m = data.master;
        const details = data.details ?? [];
        const batchDetails = data.batchDetails ?? [];
        this.noOfDecimal = data.noOfDecimal ?? this.noOfDecimal;

        // Populate master
        this.master.assembledItemMasterPlanId = m.assembledItemMasterPlanId;
        this.master.assembledNo = m.assembledNo;
        this.master.warehouseId = m.warehouseId;
        this.master.bomMasterId = m.bomMasterId;
        this.master.bomMasterBatchNo = m.bomMasterBatchNo ?? '';
        this.master.batchId = m.batchId ?? 0;
        this.master.productId = m.productId;
        this.master.assembledQty = m.assembledQty;
        this.master.binId = m.binId;
        this.master.date = m.date ? new Date(m.date).toISOString().split('T')[0] : '';
        this.master.remarks = m.remarks ?? '';
        this.master.totalCost = m.totalCost;
        this.master.status = m.status;
        this.master.voucherTypeId = m.voucherTypeId;

        // Warehouse context
        this.applyWarehouseContext(m.warehouseId);
        if (m.isAdvancedWarehouse) {
          this.isAdvancedWarehouse = true;
        } else {
          const wh = this.warehouses.find((w: any) => w.warehouseId === m.warehouseId);
          this.isAdvancedWarehouse = !!wh?.warehouseMethod && wh.warehouseMethod !== 'Basic';
        }
        this.updateBomOptions();

        // Load warehouse-dependent data (products, bins)
        this.loadWarehouseData(m.warehouseId, () => {
          // Populate line items
          this.lineItems = details.map((d: any) => ({
            id: d.rowId,
            assembledItemPlanDetailsId: d.assembledItemPlanDetailsId ?? 0,
            bomType: d.bomType ?? 'Product',
            bomComments: d.bomComments ?? '',
            productId: d.productId,
            productName: d.productName ?? '',
            skuNo: d.skuNo ?? '',
            unitId: d.unitId ?? 0,
            unitName: d.unitName ?? '',
            qty: d.qty ?? 0,
            totalQty: d.totalQty ?? 0,
            purchaseRate: d.purchaseRate ?? 0,
            amount: d.amount ?? 0,
            issueBinId: d.issueBinId ?? 0,
            binId: d.binId ?? 0,
            bomDetailsId: d.bomDetailsId ?? 0,
            baseUnitId: d.baseUnitId ?? 0,
            unitConversion: d.unitConversion ?? 1,
            noOfDecimalPlaces: d.noOfDecimalplaces ?? 2,
            isFromNewLine: d.isFromNewLine ?? false,
            copyFromAssembledItemPlanDetailsId: d.copyFromAssembledItemPlanDetailsId ?? 0,
            availableStock: 0
          } as PlanLineItem));
          this.lineCounter = this.lineItems.length;

          // Populate batch details from existing data (if API returned any)
          this.populateBatchDetailsFromData(batchDetails);

          // Load per-line attributes and set unit conversion for each product line
          // Matches Blazor Edit: SetProductUnitConversion(productList[rowNumber], true)
          for (const line of this.lineItems) {
            if (line.productId > 0 && line.bomType !== 'Procedure') {
              this.loadProductLineAttributes(line);
              this.setProductUnitConversion(line, true);
            }
          }

          // Populate batch details for each product line — matches Blazor PopulateBatchDetailsInitially(productList)
          // Loads fresh barcodes from warehouse and auto-assigns default batch.
          // autoPopulateBatchDetails has guard: skips if productBatchDetails[line.id] already exists.
          for (const line of this.lineItems) {
            if (line.productId > 0 && line.bomType !== 'Procedure') {
              this.autoPopulateBatchDetails(line);
            }
          }

          // Load barcodes for the header product
          if (this.master.productId > 0) {
            this.loadBarcodes(false);
          }

          this.calculateTotal();
          this.loadAttributes();
          this.isLoadingPage = false;
          this.cdr.detectChanges();
        });
      },
      error: () => {
        this.isLoadingPage = false;
        this.notify.error('Failed to load plan data.');
      }
    });
  }

  // ── Populate batch details from edit-data response ──
  private populateBatchDetailsFromData(batchDetails: any[]): void {
    if (!batchDetails || batchDetails.length === 0) return;

    for (const bd of batchDetails) {
      const rowId = bd.rowId;
      if (!this.productBatchDetails[rowId]) {
        this.productBatchDetails[rowId] = [];
      }
      this.productBatchDetails[rowId].push({
        batchRowId: bd.batchRowId,
        productId: bd.productId,
        productName: bd.productName ?? '',
        batchId: bd.batchId,
        batchNo: bd.batchNo ?? '',
        expiryDate: bd.expiryDate,
        totalQuantity: bd.totalQuantity ?? 0,
        poQuantity: bd.poQuantity ?? 0,
        quantity: bd.quantity ?? 0,
        isDefault: bd.isDefault,
        rowId: bd.rowId
      });
    }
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
    this.master.binId = this.master.binId || (wh?.defaultAssemblyIssueBinId ?? 0);
  }

  private updateBomOptions(): void {
    const filtered = this.master.warehouseId > 0
      ? this.boms.filter((b: any) => b.warehouseId === this.master.warehouseId)
      : this.boms;
    this.bomOptions = filtered.map((b: any) => ({ value: b.bomMasterId, label: b.bomNo }));
  }

  private loadWarehouseData(warehouseId: number, callback?: () => void): void {
    this.planService.getProductsByWarehouse(warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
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

    this.planService.getBinsByWarehouse(warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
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
  private loadBarcodes(autoSelect: boolean = true): void {
    if (!this.master.productId || !this.master.warehouseId) return;
    this.planService.getProductBarcodes(this.master.productId, this.master.warehouseId, this.master.binId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.barcodes = res?.data ?? [];
          this.barcodeOptions = this.barcodes.map((b: any) => ({
            value: b.barcodeNo,
            label: b.barcodeNo,
            _raw: b
          }));

          if (autoSelect) {
            const def = this.barcodes.find((b: any) => b.defaultBarcode);
            if (def) {
              this.master.bomMasterBatchNo = def.barcodeNo;
              this.onBarcodeChange();
            } else if (this.barcodes.length === 1) {
              this.master.bomMasterBatchNo = this.barcodes[0].barcodeNo;
              this.onBarcodeChange();
            }
          }
          this.cdr.detectChanges();
        }
      });
  }

  onBarcodeChange(): void {
    if (!this.master.bomMasterBatchNo) {
      this.master.batchId = 0;
      return;
    }
    this.planService.getBatchByBarcode(this.master.bomMasterBatchNo)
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
      this.notify.error('Choose Plan Assembled Item.');
      return;
    }
    this.lineCounter++;
    this.lineItems.push({
      id: this.lineCounter,
      assembledItemPlanDetailsId: 0,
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
      copyFromAssembledItemPlanDetailsId: 0,
      availableStock: 0
    });
  }

  removeLine(index: number): void {
    const line = this.lineItems[index];
    if (line) {
      // Track deleted existing lines
      if (line.assembledItemPlanDetailsId > 0) {
        this.deletedDetailIds.push(line.assembledItemPlanDetailsId);
      }
      delete this.productBatchDetails[line.id];
      delete this.lineAttributeDetails[line.id];
    }
    this.lineItems.splice(index, 1);
    this.calculateTotal();
  }

  onBomTypeChange(line: PlanLineItem): void {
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

  onLineProductChange(line: PlanLineItem): void {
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
      line.availableStock = prod.currentStock ?? 0;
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

  onLineTotalQtyChange(line: PlanLineItem): void {
    line.amount = Math.round((line.totalQty ?? 0) * (line.purchaseRate ?? 0) * Math.pow(10, this.noOfDecimal)) / Math.pow(10, this.noOfDecimal);
    delete this.productBatchDetails[line.id];
    this.autoPopulateBatchDetails(line);
    this.calculateTotal();
  }

  onLineRateChange(line: PlanLineItem): void {
    line.amount = Math.round((line.totalQty ?? 0) * (line.purchaseRate ?? 0) * Math.pow(10, this.noOfDecimal)) / Math.pow(10, this.noOfDecimal);
    this.calculateTotal();
  }

  onLineUnitChange(line: PlanLineItem): void {
    const u = this.units.find((u: any) => u.unitId === line.unitId);
    line.unitName = u?.unitName ?? '';
    this.setProductUnitConversion(line);
  }

  /**
   * Set unit conversion for a line — mirrors Blazor SetProductUnitConversion(myProduct, isEdit).
   * isEdit=true on load: sets baseUnitId/unitConversion/noOfDecimalPlaces but skips batch re-population.
   * isEdit=false (default): also deletes + re-populates batch details.
   */
  private setProductUnitConversion(line: PlanLineItem, isEdit = false): void {
    if (line.productId > 0) {
      line.unitConversion = 1;
      const selectedProduct = this.products.find((p: any) => p.productId === line.productId);
      const selectedUnit = this.units.find((u: any) => u.unitId === line.unitId);
      line.noOfDecimalPlaces = (selectedUnit?.noOfDecimalplaces > 0) ? selectedUnit.noOfDecimalplaces : this.noOfDecimal;

      if (selectedProduct) {
        line.baseUnitId = selectedProduct.unitId ?? 0;
        this.planService.getUnitConversion(selectedProduct.productId, selectedProduct.unitId, line.unitId)
          .pipe(takeUntil(this.destroy$)).subscribe({
            next: (res: any) => {
              const conversion = res?.data?.conversion;
              if (conversion && conversion > 0) {
                line.unitConversion = conversion;
              }
              if (!isEdit) {
                delete this.productBatchDetails[line.id];
                this.autoPopulateBatchDetails(line);
              }
              this.cdr.detectChanges();
            }
          });
      } else {
        if (!isEdit) {
          delete this.productBatchDetails[line.id];
          this.autoPopulateBatchDetails(line);
        }
      }
    }
  }

  private calculateTotal(): void {
    this.master.totalCost = this.lineItems
      .filter(l => l.bomType !== 'Procedure')
      .reduce((sum, l) => sum + (l.amount ?? 0), 0);
    this.master.totalCost = Math.round(this.master.totalCost * Math.pow(10, this.noOfDecimal)) / Math.pow(10, this.noOfDecimal);
  }

  // ── Batch details modal ──
  openBatchModal(line: PlanLineItem): void {
    if (!line.productId || line.productId <= 0) {
      this.notify.error('Select a product first.');
      return;
    }
    this.currentBatchLineId = line.id;

    if (this.productBatchDetails[line.id]) {
      for (const bd of this.productBatchDetails[line.id]) {
        bd.poQuantity = line.totalQty;
      }
      this.currentBatchDetails = this.productBatchDetails[line.id];
      this.showBatchModal = true;
      return;
    }

    // Load from API
    this.planService.getLineBatchDetails(line.productId, this.master.warehouseId, line.binId)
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
            totalQuantity: b.totalQuantity ?? 0,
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

  /** Auto-populate batch details for a line silently (matches Blazor EditBatchDetails with showModal=false) */
  private autoPopulateBatchDetails(line: PlanLineItem): void {
    if (!line.productId || line.productId <= 0 || line.bomType === 'Procedure') return;
    if (this.productBatchDetails[line.id]) return;

    this.planService.getLineBatchDetails(line.productId, this.master.warehouseId, line.binId)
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
            totalQuantity: b.totalQuantity ?? 0,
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
      this.planService.getAttributes(this.master.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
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
  private loadProductLineAttributes(line: PlanLineItem): void {
    if (!line.productId || line.productId <= 0) return;
    this.planService.getProductLineAttributes(line.productId).pipe(takeUntil(this.destroy$)).subscribe({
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

  editAttributes(line: PlanLineItem): void {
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

  // ── Save (Update) ──
  async save(): Promise<void> {
    if (this.isProcessing) return;

    // Mandatory attribute check
    if (!this.checkMandatoryAttributes()) return;

    // Validations
    if (!this.master.bomMasterId) {
      this.notify.error('Choose Bill of Material.');
      return;
    }
    if (!this.master.productId) {
      this.notify.error('Invalid entry. Product not resolved from BOM.');
      return;
    }
    if (this.master.assembledQty <= 0) {
      this.notify.error('Assembled Qty should be greater than 0.');
      return;
    }
    if (!this.master.bomMasterBatchNo) {
      this.notify.error('Select Batch for Assembled Item.');
      return;
    }
    if (this.master.batchId <= 0) {
      this.notify.error('Select Batch for Assembled Item.');
      return;
    }

    const hasProductLines = this.lineItems.some(l => l.bomType !== 'Procedure');
    if (!hasProductLines && !this.lineItems.length) {
      this.notify.error('Add at least 1 product.');
      return;
    }

    // Batch details must exist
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
        const binCheck: any = await this.planService.checkBin(this.master.binId).toPromise();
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
          this.notify.error('Plan Assembled Item and Line Product cannot be same.');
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
          assembledItemPlanDetailsId: item.assembledItemPlanDetailsId,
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
          copyFromAssembledItemPlanDetailsId: item.copyFromAssembledItemPlanDetailsId,
          baseUnitId: item.baseUnitId,
          unitConversion: item.unitConversion,
          noOfDecimalPlaces: item.noOfDecimalPlaces
        });
      }

      const payload: any = {
        assembledItemMasterPlanId: this.master.assembledItemMasterPlanId,
        productId: this.master.productId,
        bomMasterId: this.master.bomMasterId,
        bomMasterBatchNo: this.master.bomMasterBatchNo,
        batchId: this.master.batchId,
        warehouseId: this.master.warehouseId,
        binId: this.master.binId,
        assembledQty: this.master.assembledQty,
        remarks: this.master.remarks,
        totalCost: this.master.totalCost,
        isAdvancedWarehouse: this.isAdvancedWarehouse,
        details,
        deletedDetailIds: this.deletedDetailIds,
        batchDetails,
        attributes: this.buildLineAttributePayload(),
        headerFooterAttributes: this.buildAttributePayload()
      };

      this.planService.update(payload).pipe(takeUntil(this.destroy$)).subscribe({
        next: (saveRes: any) => {
          this.isProcessing = false;
          if (saveRes?.success) {
            this.notify.success('Plan Assembled Item updated successfully.');
            this.router.navigate(['/app/plan-assembled-item']);
          } else {
            this.notify.error(saveRes?.message ?? 'Failed to update Plan Assembled Item.');
          }
        },
        error: () => {
          this.isProcessing = false;
          this.notify.error('Failed to update Plan Assembled Item.');
        }
      });
    } catch {
      this.isProcessing = false;
      this.notify.error('An error occurred during save.');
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

  // ── Header Bin change → propagate to all line items ──
  onHeaderBinChange(): void {
    for (const line of this.lineItems) {
      if (line.productId > 0) {
        line.binId = this.master.binId;
        this.setProductUnitConversion(line);
      }
    }
    this.cdr.detectChanges();
  }

  // ── Create Barcode (placeholder) ──
  createBarcode(): void {
    if (!this.master.productId || this.master.productId <= 0) {
      this.notify.error('Select Bill of Material first to resolve product.');
      return;
    }
    this.notify.info('Create Barcode feature — coming soon.');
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
