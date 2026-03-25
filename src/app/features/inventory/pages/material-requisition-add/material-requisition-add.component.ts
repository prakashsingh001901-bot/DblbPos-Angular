import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MaterialRequisitionService } from '../../services/material-requisition.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';

interface LineItem {
  id: number;
  materialIssueDetailsId: number;
  productId: number;
  productName: string;
  batchId: number;
  barcode: string;
  issueBinId: number; // from bin (line-level)
  binId: number;      // to bin (line-level)
  totalQty: number;
  qty: number;
  unitId: number;
  unitName: string;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalPlaces: number;
}

@Component({
  selector: 'app-material-requisition-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './material-requisition-add.component.html',
  styleUrls: ['./material-requisition-add.component.scss']
})
export class MaterialRequisitionAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;

  // ── Master ──
  master: any = {
    materialIssueMasterId: 0,
    voucherNo: 'Draft',
    serialNo: '0',
    voucherTypeId: 0,
    financialYearId: 0,
    warehouseId: 0,
    warehouseMethod: '',
    fromBinId: 0,
    toBinId: 0,
    fromBin: '',
    toBin: '',
    date: new Date().toISOString().substring(0, 10),
    remarks: '',
    status: '',
    sourceType: '',
    sourceId: 0
  };

  // ── Lookups ──
  warehouses: any[] = [];
  allProducts: any[] = [];
  fromBins: any[] = [];
  toBins: any[] = [];
  allUnits: any[] = [];
  defaultWarehouseId = 0;

  // SelectOption arrays for searchable-selects
  warehouseOptions: SelectOption[] = [];
  fromBinOptions: SelectOption[] = [];
  toBinOptions: SelectOption[] = [];

  // ── Line items ──
  lineItems: LineItem[] = [];
  nextId = 1;

  // Per-line maps
  barcodeOptionsMap: Map<number, SelectOption[]> = new Map();
  barcodeRawMap: Map<number, any[]> = new Map();
  unitOptionsMap: Map<number, SelectOption[]> = new Map();
  unitMappingsMap: Map<number, any[]> = new Map();
  fromBinLineOptions: Map<number, SelectOption[]> = new Map();
  toBinLineOptions: Map<number, SelectOption[]> = new Map();

  // Product dropdown
  productOptions: SelectOption[] = [];
  productColumns: ColumnDef[] = [
    { field: 'label', header: 'Name' },
    { field: 'code', header: 'SKU' }
  ];

  canAdd = false;
  isEdit = false;
  editId = 0;
  lastStatus = '';
  createdFromMaterialIssueMasterId = 0;

  // Source pre-population (from Release/Plan assembled item view)
  sourceType = '';
  sourceId = 0;

  trackByLineId(index: number, item: LineItem): number {
    return item.id;
  }

  constructor(
    private materialRequisitionService: MaterialRequisitionService,
    private notification: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canAdd = this.permission.canAdd('Material Issue');
    const idParam = this.route.snapshot.paramMap.get('id');
    if (idParam) {
      this.editId = parseInt(idParam, 10);
      if (this.editId > 0) this.isEdit = true;
    }

    // Read source query params (e.g. ?sourceType=AssembledItem&sourceId=437)
    const qp = this.route.snapshot.queryParams;
    this.sourceType = qp['sourceType'] || '';
    this.sourceId = parseInt(qp['sourceId'], 10) || 0;

    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Load form lookups ──
  private loadFormLookups(): void {
    this.materialRequisitionService.getFormLookups(this.master.date)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const d = res.data;
            this.defaultWarehouseId = d.defaultWarehouseId || 0;
            this.master.voucherTypeId = d.voucherTypeId;
            this.master.financialYearId = d.financialYearId;
            this.warehouses = d.warehouses || [];
            this.allUnits = d.units || [];
            this.warehouseOptions = this.warehouses.map((w: any) => ({
              value: w.warehouseId,
              label: w.name
            }));

            if (this.isEdit) {
              this.loadEditData(this.editId);
            } else if (this.sourceType && this.sourceId > 0) {
              // Source pre-population: set default warehouse first, then override with source data
              this.master.warehouseId = this.defaultWarehouseId;
              this.setWarehouseMethod();
              this.loadSourceData();
            } else {
              this.master.warehouseId = this.defaultWarehouseId;
              this.setWarehouseMethod();
              this.onWarehouseChanged();
              this.isLoadingPage = false;
              this.cdr.detectChanges();
            }
          } else {
            this.isLoadingPage = false;
            this.cdr.detectChanges();
          }
        },
        error: () => {
          this.notification.error('Failed to load form data.');
          this.isLoadingPage = false;
        }
      });
  }

  // ── Source pre-population (matches Blazor GetMaterialRequisitionForSource) ──
  private loadSourceData(): void {
    this.materialRequisitionService.getSourceData(this.sourceType, this.sourceId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const src = res.data;

            // Set warehouse from source
            this.master.warehouseId = src.warehouseId;
            this.master.warehouseMethod = src.warehouseMethod || '';
            this.master.sourceType = this.sourceType;
            this.master.sourceId = this.sourceId;

            // Set bins
            this.fromBins = (src.fromBins || []).map((b: any) => ({ ...b }));
            this.toBins = (src.toBins || []).map((b: any) => ({ ...b }));
            this.fromBinOptions = this.fromBins.map((b: any) => ({ value: b.binId, label: b.code }));
            this.toBinOptions = this.toBins.map((b: any) => ({ value: b.binId, label: b.code }));

            // Set default from/to bins from first transfer item
            this.master.fromBinId = src.defaultFromBinId || 0;
            this.master.fromBin = src.defaultFromBin || '';
            this.master.toBinId = src.defaultToBinId || 0;
            this.master.toBin = src.defaultToBin || '';

            // Load products for this warehouse
            this.materialRequisitionService.getProductsByWarehouse(src.warehouseId)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (pRes) => {
                  if (pRes?.success && pRes.data) {
                    this.allProducts = pRes.data;
                    this.productOptions = this.allProducts.map((p: any) => ({
                      value: p.productId,
                      label: p.productName,
                      code: p.skuNo || p.productCode
                    }));
                  }
                  // Populate transfer items
                  this.populateSourceItems(src.transferItems || []);
                  this.isLoadingPage = false;
                  this.cdr.detectChanges();
                },
                error: () => {
                  this.populateSourceItems(src.transferItems || []);
                  this.isLoadingPage = false;
                  this.cdr.detectChanges();
                }
              });
          } else {
            this.notification.error(res?.message || 'Failed to load source data.');
            // Fall back to default add mode
            this.master.warehouseId = this.defaultWarehouseId;
            this.setWarehouseMethod();
            this.onWarehouseChanged();
            this.isLoadingPage = false;
            this.cdr.detectChanges();
          }
        },
        error: () => {
          this.notification.error('Failed to load source data.');
          this.master.warehouseId = this.defaultWarehouseId;
          this.setWarehouseMethod();
          this.onWarehouseChanged();
          this.isLoadingPage = false;
          this.cdr.detectChanges();
        }
      });
  }

  private populateSourceItems(items: any[]): void {
    this.lineItems = [];
    this.nextId = 1;

    for (const t of items) {
      const item: LineItem = {
        id: this.nextId++,
        materialIssueDetailsId: 0,
        productId: t.productId,
        productName: t.productName || '',
        batchId: t.batchId || 0,
        barcode: t.barcode || '',
        issueBinId: t.issueBinId || this.master.fromBinId || 0,
        binId: t.binId || this.master.toBinId || 0,
        totalQty: t.totalQty || 0,
        qty: t.qty || 0,
        unitId: t.unitId || 0,
        unitName: t.unitName || '',
        baseUnitId: t.baseUnitId || 0,
        unitConversion: 1,
        noOfDecimalPlaces: t.noOfDecimalplaces || 0
      };
      this.lineItems.push(item);
      // Load barcode options and unit mappings for each pre-populated item
      this.loadEditItemData(item);
    }

    if (this.lineItems.length === 0) {
      this.addItem();
    }
  }

  private setWarehouseMethod(): void {
    const wh = this.warehouses.find(w => w.warehouseId === this.master.warehouseId);
    this.master.warehouseMethod = wh?.warehouseMethod || '';
  }

  // ── Warehouse change → load bins + products ──
  onWarehouseChanged(): void {
    this.master.fromBinId = 0;
    this.master.toBinId = 0;
    this.master.fromBin = '';
    this.master.toBin = '';
    this.fromBins = [];
    this.toBins = [];
    this.fromBinOptions = [];
    this.toBinOptions = [];
    this.lineItems = [];
    this.nextId = 1;
    this.productOptions = [];
    this.allProducts = [];

    this.setWarehouseMethod();
    if (!this.master.warehouseMethod || this.master.warehouseMethod === 'Basic') {
      this.notification.error("Warehouse Method cannot be 'Basic' or empty.");
      return;
    }

    if (this.master.warehouseId > 0) {
      this.loadBins(this.master.warehouseId);
      this.loadProducts(this.master.warehouseId);
    }
  }

  private loadBins(warehouseId: number): void {
    this.materialRequisitionService.getBinsByWarehouse(warehouseId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            this.fromBins = (res.data.fromBins || []).map((b: any) => ({ ...b }));
            this.toBins = (res.data.toBins || []).map((b: any) => ({ ...b }));
            this.fromBinOptions = this.fromBins.map((b: any) => ({ value: b.binId, label: b.code }));
            this.toBinOptions = this.toBins.map((b: any) => ({ value: b.binId, label: b.code }));
          }
          this.cdr.detectChanges();
        }
      });
  }

  private loadProducts(warehouseId: number): void {
    this.materialRequisitionService.getProductsByWarehouse(warehouseId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            this.allProducts = res.data;
            this.productOptions = this.allProducts.map((p: any) => ({
              value: p.productId,
              label: p.productName,
              code: p.skuNo || p.productCode
            }));
          }
          if (this.lineItems.length === 0) this.addItem();
          this.cdr.detectChanges();
        }
      });
  }

  // ── Header From Bin change ──
  onHeaderFromBinChange(): void {
    const bin = this.fromBins.find(b => b.binId === this.master.fromBinId);
    this.master.fromBin = bin?.code || '';
    for (const item of this.lineItems) {
      item.issueBinId = this.master.fromBinId;
      this.onFromBinChanged(item);
    }
  }

  // ── Header To Bin change ──
  onHeaderToBinChange(): void {
    const bin = this.toBins.find(b => b.binId === this.master.toBinId);
    this.master.toBin = bin?.code || '';
    for (const item of this.lineItems) {
      item.binId = this.master.toBinId;
      this.onToBinChanged(item);
    }
  }

  // ── Line-level From Bin change → reload barcodes ──
  onFromBinChanged(item: LineItem): void {
    if (item.productId > 0 && item.issueBinId > 0) {
      this.materialRequisitionService.getProductsByBin(item.issueBinId, this.master.warehouseId, item.productId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            if (res?.success && res.data) {
              const products: any[] = res.data;
              const match = products.filter((p: any) => p.productId === item.productId);
              const barcodes = match.map((m: any) => ({
                barcodeNo: m.barcode,
                qty: m.qty,
                batchId: m.batchId
              }));
              this.barcodeRawMap.set(item.id, barcodes);
              this.barcodeOptionsMap.set(item.id, barcodes.map((b: any) => ({
                value: b.batchId,
                label: b.barcodeNo
              })));
              // Auto-select if single barcode
              if (barcodes.length === 1 && !this.isDuplicate(item, barcodes[0].batchId)) {
                item.batchId = barcodes[0].batchId;
                item.barcode = barcodes[0].barcodeNo;
                this.onBatchChanged(item);
                this.loadUnitMappings(item);
              }
            }
            this.cdr.detectChanges();
          }
        });
    } else {
      this.barcodeRawMap.set(item.id, []);
      this.barcodeOptionsMap.set(item.id, []);
    }
    this.validateZoneMapping(item);
  }

  // ── Line-level To Bin change ──
  onToBinChanged(item: LineItem): void {
    this.validateZoneMapping(item);
  }

  private validateZoneMapping(item: LineItem): void {
    if (item.issueBinId > 0 && item.binId > 0) {
      this.materialRequisitionService.checkZoneMapping(item.issueBinId, item.binId, this.master.warehouseId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            if (res?.success && res.data && !res.data.isMapped) {
              this.notification.error(res.data.message || 'Zone mapping validation failed.');
            }
          }
        });
    }
  }

  // ── Product change ──
  onProductChange(item: LineItem, productId: number): void {
    item.productId = productId;
    const prod = this.allProducts.find(p => p.productId === productId);
    item.productName = prod?.productName || '';
    item.unitId = prod?.unitId || 0;
    item.unitName = prod?.unitName || '';
    item.baseUnitId = prod?.baseUnitId || 0;
    item.noOfDecimalPlaces = prod?.noOfDecimalplaces || 0;
    item.unitConversion = 1;
    item.batchId = 0;
    item.barcode = '';
    item.totalQty = 0;
    item.qty = 0;

    if (item.issueBinId > 0) {
      this.onFromBinChanged(item);
    }
    this.loadUnitMappings(item);
  }

  private loadUnitMappings(item: LineItem): void {
    if (item.productId <= 0) return;
    this.materialRequisitionService.getProductUnits(item.productId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const mappings = res.data.mappings || [];
            this.unitMappingsMap.set(item.id, mappings);
            const unitOpts: SelectOption[] = mappings.map((m: any) => {
              const uName = res.data.units?.find((u: any) => u.unitId === m.unitId)?.unitName || `Unit ${m.unitId}`;
              return { value: m.unitId, label: uName };
            });
            // Add base unit if not in mappings
            if (item.baseUnitId > 0 && !unitOpts.find(u => u.value === item.baseUnitId)) {
              const baseName = res.data.units?.find((u: any) => u.unitId === item.baseUnitId)?.unitName || 'Base';
              unitOpts.unshift({ value: item.baseUnitId, label: baseName });
            }
            this.unitOptionsMap.set(item.id, unitOpts);
          }
          this.cdr.detectChanges();
        }
      });
  }

  // ── Barcode (batch) change ──
  onBatchChange(item: LineItem, batchId: number): void {
    item.batchId = batchId;
    this.onBatchChanged(item);
  }

  private onBatchChanged(item: LineItem): void {
    if (this.isDuplicate(item, item.batchId)) {
      item.batchId = 0;
      item.barcode = '';
      item.totalQty = 0;
      item.qty = 0;
      this.notification.error('This product with same barcode is already added.');
      return;
    }
    const barcodes = this.barcodeRawMap.get(item.id) || [];
    const batch = barcodes.find((b: any) => b.batchId === item.batchId);
    if (batch) {
      item.barcode = batch.barcodeNo;
      item.totalQty = this.roundQty((batch.qty || 0) * item.unitConversion, item.noOfDecimalPlaces);
    } else {
      item.barcode = '';
      item.totalQty = 0;
    }
  }

  private isDuplicate(item: LineItem, batchId: number): boolean {
    if (batchId <= 0) return false;
    return this.lineItems.some(x =>
      x.id !== item.id &&
      x.productId === item.productId &&
      x.batchId === batchId &&
      x.issueBinId === item.issueBinId &&
      x.binId === item.binId &&
      x.issueBinId > 0 &&
      x.binId > 0
    );
  }

  // ── Unit change ──
  onUnitChange(item: LineItem, unitId: number): void {
    item.unitId = unitId;
    const mappings = this.unitMappingsMap.get(item.id) || [];
    const mapping = mappings.find((m: any) => m.unitId === unitId);
    if (mapping) {
      item.unitConversion = mapping.conversion || 1;
    } else if (unitId === item.baseUnitId) {
      item.unitConversion = 1;
    }
    this.onBatchChanged(item);
  }

  // ── Line actions ──
  addItem(): void {
    if (this.lineItems.some(x => x.productId <= 0)) {
      this.notification.error('Product not selected in some rows. Cannot add new row.');
      return;
    }
    const item: LineItem = {
      id: this.nextId++,
      materialIssueDetailsId: 0,
      productId: 0,
      productName: '',
      batchId: 0,
      barcode: '',
      issueBinId: this.master.fromBinId || 0,
      binId: this.master.toBinId || 0,
      totalQty: 0,
      qty: 0,
      unitId: 0,
      unitName: '',
      baseUnitId: 0,
      unitConversion: 1,
      noOfDecimalPlaces: 0
    };
    this.lineItems.push(item);
  }

  removeItem(id: number): void {
    this.lineItems = this.lineItems.filter(x => x.id !== id);
  }

  // ── Edit mode data loading ──
  private loadEditData(id: number): void {
    this.materialRequisitionService.getById(id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const masterData = res.data.master;
            const details: any[] = res.data.details || [];

            if (masterData.status?.toUpperCase() === 'DRAFT') {
              // Edit existing draft — keep masterId
              this.master.materialIssueMasterId = masterData.materialIssueMasterId;
              this.master.voucherNo = masterData.voucherNo || 'Draft';
              this.master.serialNo = masterData.serialNo || '0';
              this.master.voucherTypeId = masterData.voucherTypeId || this.master.voucherTypeId;
              this.master.financialYearId = masterData.financialYearId || this.master.financialYearId;
              this.master.warehouseId = masterData.warehouseId;
              this.master.fromBinId = masterData.fromBinId || 0;
              this.master.toBinId = masterData.toBinId || 0;
              this.master.fromBin = masterData.fromBin || '';
              this.master.toBin = masterData.toBin || '';
              this.master.date = masterData.date ? new Date(masterData.date).toISOString().substring(0, 10) : this.master.date;
              this.master.remarks = masterData.remarks || '';
              this.master.status = masterData.status;
              this.lastStatus = 'Draft';
              this.createdFromMaterialIssueMasterId = masterData.createdFromMaterialIssueMasterId || 0;
            } else {
              // Create new from existing (non-draft)
              this.master.materialIssueMasterId = 0;
              this.master.warehouseId = masterData.warehouseId;
              this.master.fromBinId = masterData.fromBinId || 0;
              this.master.toBinId = masterData.toBinId || 0;
              this.master.fromBin = masterData.fromBin || '';
              this.master.toBin = masterData.toBin || '';
              this.master.date = masterData.date ? new Date(masterData.date).toISOString().substring(0, 10) : this.master.date;
              this.master.remarks = masterData.remarks || '';
              this.createdFromMaterialIssueMasterId = masterData.materialIssueMasterId;
              // Generate new voucher number for the new record
              this.materialRequisitionService.getVoucherNumber(this.master.date)
                .pipe(takeUntil(this.destroy$))
                .subscribe({
                  next: (vRes) => {
                    if (vRes?.success && vRes.data) {
                      this.master.voucherNo = vRes.data.voucherNo;
                      this.master.serialNo = vRes.data.serialNo;
                      this.master.voucherTypeId = vRes.data.voucherTypeId;
                    }
                    this.cdr.detectChanges();
                  }
                });
            }

            this.setWarehouseMethod();
            this.loadEditBinsAndProducts(masterData.warehouseId, details);
          } else {
            this.notification.error(res?.message || 'Material requisition not found.');
            this.isLoadingPage = false;
            this.router.navigate(['/app/MaterialRequisition']);
          }
        },
        error: () => {
          this.notification.error('Failed to load material requisition data.');
          this.isLoadingPage = false;
        }
      });
  }

  private loadEditBinsAndProducts(warehouseId: number, details: any[]): void {
    forkJoin({
      bins: this.materialRequisitionService.getBinsByWarehouse(warehouseId),
      products: this.materialRequisitionService.getProductsByWarehouse(warehouseId)
    }).pipe(takeUntil(this.destroy$))
    .subscribe({
      next: (res) => {
        if (res.bins?.success && res.bins.data) {
          this.fromBins = (res.bins.data.fromBins || []).map((b: any) => ({ ...b }));
          this.toBins = (res.bins.data.toBins || []).map((b: any) => ({ ...b }));
          this.fromBinOptions = this.fromBins.map((b: any) => ({ value: b.binId, label: b.code }));
          this.toBinOptions = this.toBins.map((b: any) => ({ value: b.binId, label: b.code }));
        }
        if (res.products?.success && res.products.data) {
          this.allProducts = res.products.data;
          this.productOptions = this.allProducts.map((p: any) => ({
            value: p.productId,
            label: p.productName,
            code: p.skuNo || p.productCode
          }));
        }
        this.populateLineItems(details);
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      }
    });
  }

  private populateLineItems(details: any[]): void {
    this.lineItems = [];
    this.nextId = 1;

    for (const d of details) {
      const item: LineItem = {
        id: this.nextId++,
        materialIssueDetailsId: this.lastStatus === 'Draft' ? (d.materialIssueDetailsId || 0) : 0,
        productId: d.productId,
        productName: d.productName || '',
        batchId: d.batchId || 0,
        barcode: d.barcode || '',
        issueBinId: d.issueBinId || this.master.fromBinId || 0,
        binId: d.binId || this.master.toBinId || 0,
        totalQty: d.totalQty || 0,
        qty: d.requestedQuantity || 0,
        unitId: d.unitId || 0,
        unitName: d.unitName || '',
        baseUnitId: d.baseUnitId || 0,
        unitConversion: d.unitConversion || 1,
        noOfDecimalPlaces: d.noOfDecimalplaces || 0
      };
      this.lineItems.push(item);
      this.loadEditItemData(item);
    }

    if (this.lineItems.length === 0) {
      this.addItem();
    }
  }

  private loadEditItemData(item: LineItem): void {
    if (item.productId > 0 && item.issueBinId > 0) {
      this.materialRequisitionService.getProductsByBin(item.issueBinId, this.master.warehouseId, item.productId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            if (res?.success && res.data) {
              const products: any[] = res.data;
              const match = products.filter((p: any) => p.productId === item.productId);
              const barcodes = match.map((m: any) => ({
                barcodeNo: m.barcode,
                qty: m.qty,
                batchId: m.batchId
              }));
              this.barcodeRawMap.set(item.id, barcodes);
              this.barcodeOptionsMap.set(item.id, barcodes.map((b: any) => ({
                value: b.batchId,
                label: b.barcodeNo
              })));
              const batch = barcodes.find((b: any) => b.batchId === item.batchId);
              if (batch) {
                item.totalQty = this.roundQty((batch.qty || 0) * item.unitConversion, item.noOfDecimalPlaces);
              }
            }
            this.cdr.detectChanges();
          }
        });
    }
    this.loadUnitMappings(item);
  }

  // ── Date change ──
  onDateChange(): void {
    if (this.master.date) {
      this.materialRequisitionService.getVoucherNumber(this.master.date)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            if (res?.success && res.data) {
              // Don't override Draft voucher number in add mode
              this.master.voucherTypeId = res.data.voucherTypeId;
            }
          }
        });
    }
  }

  // ── Save ──
  save(status: 'Draft' | 'Open'): void {
    if (!this.canAdd) {
      this.notification.error("You don't have permission to add.");
      return;
    }
    if (!this.validate(status)) return;

    this.isProcessing = true;

    if (status === 'Draft') {
      this.saveDraft();
    } else {
      this.saveOpen();
    }
  }

  private saveDraft(): void {
    const model = this.buildModel('Draft', this.lineItems.filter(x => x.qty > 0));
    model.voucherNo = 'Draft';
    model.serialNo = '0';

    this.materialRequisitionService.save(model)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isProcessing = false;
          if (res?.success) {
            this.notification.success('Saved as draft successfully.');
            this.router.navigate(['/app/MaterialRequisition/view', res.data]);
          } else {
            this.notification.error(res?.message || 'Failed to save draft.');
          }
        },
        error: () => {
          this.isProcessing = false;
          this.notification.error('An error occurred while saving.');
        }
      });
  }

  private saveOpen(): void {
    const filteredItems = this.lineItems.filter(x => x.qty > 0);
    if (filteredItems.length === 0) {
      this.notification.error('Input valid quantity in at least one row.');
      this.isProcessing = false;
      return;
    }

    // Group by (issueBinId, binId) — each group becomes separate master record
    const groups = new Map<string, LineItem[]>();
    for (const item of filteredItems) {
      const key = `${item.issueBinId}-${item.binId}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    }

    this.saveGroupsSequentially(Array.from(groups.entries()), 0);
  }

  private saveGroupsSequentially(groups: [string, LineItem[]][], index: number): void {
    if (index >= groups.length) {
      if (this.lastStatus === 'Draft' && this.editId > 0) {
        // Delete old draft after creating new Open records
        this.materialRequisitionService.delete(this.editId)
          .pipe(takeUntil(this.destroy$))
          .subscribe({
            next: () => {
              this.isProcessing = false;
              this.notification.success('All records saved successfully.');
              this.router.navigate(['/app/MaterialRequisition']);
            },
            error: () => {
              this.isProcessing = false;
              this.notification.success('All records saved successfully.');
              this.router.navigate(['/app/MaterialRequisition']);
            }
          });
      } else {
        this.isProcessing = false;
        this.notification.success('All records saved successfully.');
        this.router.navigate(['/app/MaterialRequisition']);
      }
      return;
    }

    const [key, items] = groups[index];
    const [issueBinIdStr, binIdStr] = key.split('-');
    const issueBinId = parseInt(issueBinIdStr);
    const binId = parseInt(binIdStr);

    // Get voucher number for this group
    this.materialRequisitionService.getVoucherNumber(this.master.date)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const model = this.buildModel('Open', items);
            model.materialIssueMasterId = 0;
            model.voucherNo = res.data.voucherNo;
            model.serialNo = res.data.serialNo;
            model.voucherTypeId = res.data.voucherTypeId;
            model.fromBinId = issueBinId;
            model.toBinId = binId;
            model.fromBin = this.fromBins.find(b => b.binId === issueBinId)?.code || '';
            model.toBin = this.toBins.find(b => b.binId === binId)?.code || '';

            this.materialRequisitionService.save(model)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (saveRes) => {
                  if (saveRes?.success) {
                    this.saveGroupsSequentially(groups, index + 1);
                  } else {
                    this.isProcessing = false;
                    this.notification.error(saveRes?.message || 'An error occurred while saving group.');
                  }
                },
                error: () => {
                  this.isProcessing = false;
                  this.notification.error('An error occurred while saving group.');
                }
              });
          } else {
            this.isProcessing = false;
            this.notification.error('Failed to generate voucher number.');
          }
        },
        error: () => {
          this.isProcessing = false;
          this.notification.error('Failed to generate voucher number.');
        }
      });
  }

  private buildModel(status: string, items: LineItem[]): any {
    return {
      materialIssueMasterId: this.master.materialIssueMasterId,
      voucherNo: this.master.voucherNo,
      serialNo: this.master.serialNo,
      voucherTypeId: this.master.voucherTypeId,
      financialYearId: this.master.financialYearId,
      warehouseId: this.master.warehouseId,
      warehouseMethod: this.master.warehouseMethod,
      fromBinId: this.master.fromBinId,
      toBinId: this.master.toBinId,
      fromBin: this.master.fromBin,
      toBin: this.master.toBin,
      date: this.master.date,
      remarks: this.master.remarks || '',
      status,
      sourceType: this.master.sourceType || '',
      sourceId: this.master.sourceId || 0,
      createdFromMaterialIssueMasterId: this.createdFromMaterialIssueMasterId,
      materialIssueDetailsList: items.map(item => ({
        materialIssueDetailsId: item.materialIssueDetailsId,
        warehouseId: this.master.warehouseId,
        productId: item.productId,
        barcode: item.barcode,
        batchId: item.batchId,
        unitId: item.unitId,
        requestedQuantity: item.qty,
        issuedQuantity: 0,
        binId: item.binId,
        issueBinId: item.issueBinId,
        baseUnitId: item.baseUnitId,
        unitConversion: item.unitConversion,
        noOfDecimalPlaces: item.noOfDecimalPlaces
      }))
    };
  }

  private validate(status: string): boolean {
    if (this.master.warehouseId <= 0) {
      this.notification.error('Select a warehouse.');
      return false;
    }
    if (!this.master.warehouseMethod || this.master.warehouseMethod === 'Basic') {
      this.notification.error("Warehouse Method cannot be 'Basic' or empty.");
      return false;
    }
    if (this.master.fromBinId <= 0) {
      this.notification.error('Select From Bin.');
      return false;
    }
    if (this.master.toBinId <= 0) {
      this.notification.error('Select To Bin.');
      return false;
    }
    if (this.master.fromBinId === this.master.toBinId) {
      this.notification.error('From Bin cannot be same as To Bin.');
      return false;
    }
    if (this.lineItems.length === 0) {
      this.notification.error('Add at least one product.');
      return false;
    }
    const filteredItems = this.lineItems.filter(x => x.qty > 0);
    if (filteredItems.length === 0) {
      this.notification.error('Input valid quantity in at least one row.');
      return false;
    }
    for (const item of filteredItems) {
      if (item.productId <= 0) {
        this.notification.error(`Select valid product at Sr No. ${item.id}`);
        return false;
      }
      if (!item.barcode || item.batchId <= 0) {
        this.notification.error(`Select barcode at Sr No. ${item.id}`);
        return false;
      }
      if (item.issueBinId <= 0) {
        this.notification.error(`Select From Bin at Sr No. ${item.id}`);
        return false;
      }
      if (item.binId <= 0) {
        this.notification.error(`Select To Bin at Sr No. ${item.id}`);
        return false;
      }
      if (item.unitId <= 0) {
        this.notification.error(`Select unit at Sr No. ${item.id}`);
        return false;
      }
    }
    return true;
  }

  private roundQty(val: number, decimals: number): number {
    if (!decimals || decimals <= 0) return Math.round(val);
    const factor = Math.pow(10, decimals);
    return Math.round(val * factor) / factor;
  }

  // ── Template helpers ──
  getBarcodeOptions(id: number): SelectOption[] {
    return this.barcodeOptionsMap.get(id) || [];
  }

  getUnitOptions(id: number): SelectOption[] {
    return this.unitOptionsMap.get(id) || [];
  }

  getFromBinLineOptions(id: number): SelectOption[] {
    return this.fromBinLineOptions.get(id) || this.fromBinOptions;
  }

  getToBinLineOptions(id: number): SelectOption[] {
    return this.toBinLineOptions.get(id) || this.toBinOptions;
  }
}
