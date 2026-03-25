import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridOptions, GridApi, GridReadyEvent } from 'ag-grid-community';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';
import * as XLSX from 'xlsx';

/* ── Interfaces ── */
interface ProductView {
  productId: string;
  productName: string;
}

interface WarehouseView {
  warehouseId: number;
  name: string;
}

interface BinOption {
  binId: number;
  code: string;
}

interface MappingRow {
  id: number;
  productId: string;
  productName: string;
  warehouseId: number;
  warehouseName: string;
  defaultPurchaseBinId: number;
  defaultPurchaseBinCode: string;
  defaultSalesBinId: number;
  defaultSalesBinCode: string;
  enable: boolean;
  priority: number;
  posEnable: boolean;
  replenishmentType: string;
  transferSourceWarehouseId: number | null;
  reorderPoint: number;
  minimumStock: number;
  maximumStock: number;
  supplierMOQ: number;
  orderMultiple: number;
  productionMOQ: number;
  productionMultiple: number;
  enableSaleForecast: boolean;
  enableProductionForecast: boolean;
  enablePurchaseForecast: boolean;
  preparationInDays: number;
  enableAutoMRS: boolean;
  listBins?: BinOption[];
}

const TEMPLATE_COLUMNS = [
  'ProductId', 'WarehouseId', 'DefaultPurchaseBinId', 'DefaultSalesBinId',
  'Enable', 'Priority', 'PosEnable', 'ReplenishmentType', 'TransferSourceWarehouseId',
  'ReorderPoint', 'MinimumStock', 'MaximumStock', 'SupplierMOQ', 'OrderMultiple',
  'ProductionMOQ', 'ProductionMultiple', 'EnableSaleForecast', 'EnableProductionForecast',
  'EnablePurchaseForecast', 'PreparationInDays', 'EnableAutoMRS'
];

const REPLENISHMENT_TYPES = ['Purchase', 'Transfer', 'Product'];

@Component({
  selector: 'app-product-warehouse-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './product-warehouse-mapping.component.html',
  styleUrls: ['./product-warehouse-mapping.component.scss']
})
export class ProductWarehouseMappingComponent implements OnInit, OnDestroy {
  /* ── State ── */
  products: ProductView[] = [];
  productOptions: SelectOption[] = [];
  selectedProductId = '';
  allocatedWarehouses: MappingRow[] = [];
  warehouseList: WarehouseView[] = [];
  warehouseOptions: SelectOption[] = [];

  /* Modal state */
  showModal = false;
  validMappings: MappingRow[] = [];
  isProcessing = false;
  progressPercent = 0;
  messageToDisplay = 'No mappings found.';
  enableAll = false;

  /* Upload */
  isUploading = false;
  uploadProgressPercent = 0;
  uploadLabel = 'Uploading...';

  /* Grid */
  gridApi!: GridApi;
  columnDefs: ColDef[] = [];
  defaultColDef: ColDef = {
    resizable: true,
    sortable: true,
    filter: true,
    minWidth: 80,
    flex: 0
  };
  gridOptions: GridOptions = {
    pagination: true,
    paginationPageSize: 25,
    paginationPageSizeSelector: [25, 50, 100],
    domLayout: 'normal',
    rowHeight: 38,
    headerHeight: 36,
    suppressCellFocus: true,
    animateRows: true
  };

  private destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadProducts();
    this.buildGridColumns();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
  }

  /* ═══ Data Loading ═══ */

  private loadProducts(): void {
    this.api.get<any>('/ProductWarehouseMapping/products').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.products = res.data ?? [];
        this.productOptions = this.products.map(p => ({ value: p.productId, label: p.productName }));
        this.cdr.detectChanges();
      }
    });
  }

  onProductSelected(): void {
    this.allocatedWarehouses = [];
    if (!this.selectedProductId) return;
    this.api.get<any>(`/ProductWarehouseMapping/by-product/${this.selectedProductId}`)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          this.allocatedWarehouses = res.data ?? [];
          this.cdr.detectChanges();
        }
      });
  }

  /* ═══ Enable / Disable ═══ */

  toggleEnable(wh: MappingRow, enable: boolean): void {
    this.api.post<any>('/ProductWarehouseMapping/enable-disable', {
      productId: this.selectedProductId,
      warehouseId: wh.warehouseId,
      enable
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) {
          wh.enable = enable;
          this.cdr.detectChanges();
        }
      }
    });
  }

  togglePosEnable(wh: MappingRow, enable: boolean): void {
    this.api.post<any>('/ProductWarehouseMapping/pos-enable-disable', {
      productId: this.selectedProductId,
      warehouseId: wh.warehouseId,
      enable
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) {
          wh.posEnable = enable;
          this.cdr.detectChanges();
        }
      }
    });
  }

  /* ═══ Download ═══ */

  downloadTemplate(): void {
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_COLUMNS]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ProductWarehouseMapping');
    XLSX.writeFile(wb, 'ProductWarehouseMapping.xlsx');
  }

  downloadAllMappings(): void {
    this.isUploading = true;
    this.uploadLabel = 'Downloading...';
    this.uploadProgressPercent = 30;
    this.cdr.detectChanges();

    this.api.get<any>('/ProductWarehouseMapping/all').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const mappings: MappingRow[] = res.data ?? [];
        const headers = [...TEMPLATE_COLUMNS, 'ProductName', 'WarehouseName'];
        const dataRows = mappings.map(m => [
          m.productId, m.warehouseId, m.defaultPurchaseBinId, m.defaultSalesBinId,
          m.enable ? 1 : 0, m.priority, m.posEnable ? 1 : 0,
          m.replenishmentType ?? '', m.transferSourceWarehouseId ?? 0,
          m.reorderPoint, m.minimumStock, m.maximumStock,
          m.supplierMOQ, m.orderMultiple, m.productionMOQ, m.productionMultiple,
          m.enableSaleForecast ? 1 : 0, m.enableProductionForecast ? 1 : 0,
          m.enablePurchaseForecast ? 1 : 0, m.preparationInDays, m.enableAutoMRS ? 1 : 0,
          m.productName ?? '', m.warehouseName ?? ''
        ]);
        const ws = XLSX.utils.aoa_to_sheet([headers, ...dataRows]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'ProductWarehouseMapping');
        XLSX.writeFile(wb, 'ProductWarehouseMapping.xlsx');
        this.isUploading = false;
        this.uploadProgressPercent = 0;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isUploading = false;
        this.uploadProgressPercent = 0;
        this.notify.error('Failed to download mappings');
        this.cdr.detectChanges();
      }
    });
  }

  /* ═══ Excel Upload ═══ */

  onExcelUpload(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];
    input.value = '';

    this.isUploading = true;
    this.uploadProgressPercent = 10;
    this.uploadLabel = 'Uploading...';
    this.cdr.detectChanges();

    const reader = new FileReader();
    reader.onload = (e: any) => {
      try {
        const data = new Uint8Array(e.target.result);
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const json: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });

        if (json.length <= 1) {
          this.notify.error('Excel file has no data rows.');
          this.resetUpload();
          return;
        }

        // Validate headers
        const headers = json[0].map((h: any) => String(h).trim());
        for (let i = 0; i < TEMPLATE_COLUMNS.length; i++) {
          if (headers[i] !== TEMPLATE_COLUMNS[i]) {
            this.notify.error(`Header '${TEMPLATE_COLUMNS[i]}' not found at position ${i + 1}.`);
            this.resetUpload();
            return;
          }
        }

        this.uploadProgressPercent = 30;
        this.uploadLabel = 'Processing data...';
        this.cdr.detectChanges();

        // Parse rows
        const parsed: MappingRow[] = [];
        const errors: string[] = [];

        for (let r = 1; r < json.length; r++) {
          const row = json[r];
          const productId = String(row[0] ?? '').trim();
          const warehouseId = Number(row[1]) || 0;
          const purchaseBinId = Number(row[2]) || 0;
          const salesBinId = Number(row[3]) || 0;
          const enableVal = String(row[4] ?? '').trim();
          const priorityVal = Number(row[5]);
          const posEnableVal = String(row[6] ?? '').trim();
          const repType = String(row[7] ?? '').trim();
          const transferSrcWh = Number(row[8]) || 0;
          const reorderPoint = Number(row[9]) || 0;
          const minimumStock = Number(row[10]) || 0;
          const maximumStock = Number(row[11]) || 0;
          const supplierMOQ = Number(row[12]) || 1;
          const orderMultiple = Number(row[13]) || 1;
          const productionMOQ = Number(row[14]) || 1;
          const productionMultiple = Number(row[15]) || 1;
          const saleForecast = String(row[16] ?? '0').trim();
          const prodForecast = String(row[17] ?? '0').trim();
          const purchForecast = String(row[18] ?? '0').trim();
          const prepDays = Number(row[19]) || 0;
          const autoMRS = String(row[20] ?? '0').trim();

          if (!productId || !warehouseId || enableVal === '') continue;

          if (enableVal !== '0' && enableVal !== '1') {
            errors.push(`Invalid Enable value '${enableVal}' at row ${r + 1}.`);
            continue;
          }
          if (posEnableVal !== '0' && posEnableVal !== '1') {
            errors.push(`Invalid PosEnable value '${posEnableVal}' at row ${r + 1}.`);
            continue;
          }
          if (autoMRS !== '0' && autoMRS !== '1') {
            errors.push(`Invalid EnableAutoMRS value '${autoMRS}' at row ${r + 1}.`);
            continue;
          }
          if (repType && !REPLENISHMENT_TYPES.includes(repType)) {
            errors.push(`Invalid ReplenishmentType '${repType}' at row ${r + 1}.`);
            continue;
          }
          if (repType === 'Transfer' && !transferSrcWh) {
            errors.push(`TransferSourceWarehouseId required for Transfer at row ${r + 1}.`);
            continue;
          }

          parsed.push({
            id: 0,
            productId,
            productName: '',
            warehouseId,
            warehouseName: '',
            defaultPurchaseBinId: purchaseBinId,
            defaultPurchaseBinCode: '',
            defaultSalesBinId: salesBinId,
            defaultSalesBinCode: '',
            enable: enableVal === '1',
            priority: isNaN(priorityVal) ? 0 : priorityVal,
            posEnable: posEnableVal === '1',
            replenishmentType: repType || 'Purchase',
            transferSourceWarehouseId: transferSrcWh || null,
            reorderPoint,
            minimumStock,
            maximumStock,
            supplierMOQ: supplierMOQ === 0 ? 1 : supplierMOQ,
            orderMultiple: orderMultiple === 0 ? 1 : orderMultiple,
            productionMOQ: productionMOQ === 0 ? 1 : productionMOQ,
            productionMultiple: productionMultiple === 0 ? 1 : productionMultiple,
            enableSaleForecast: saleForecast === '1',
            enableProductionForecast: prodForecast === '1',
            enablePurchaseForecast: purchForecast === '1',
            preparationInDays: prepDays,
            enableAutoMRS: autoMRS === '1'
          });
        }

        if (errors.length > 0) {
          this.notify.error(errors[0]);
          this.resetUpload();
          return;
        }

        // De-duplicate by ProductId+WarehouseId
        const seen = new Map<string, MappingRow>();
        for (const m of parsed) {
          const key = `${m.productId}_${m.warehouseId}`;
          if (!seen.has(key)) seen.set(key, m);
        }
        if (seen.size < parsed.length) {
          this.notify.warning('Duplicate mappings found. Only the first for each (Product, Warehouse) is kept.');
        }

        this.uploadProgressPercent = 60;
        this.cdr.detectChanges();

        // Server-side validate
        const toValidate = Array.from(seen.values());
        this.api.post<any>('/ProductWarehouseMapping/validate', toValidate)
          .pipe(takeUntil(this.destroy$)).subscribe({
            next: (res: any) => {
              if (!res.success) {
                const errs: string[] = res.errors ?? [];
                this.notify.error(errs[0] || 'Validation failed.');
                this.resetUpload();
                return;
              }
              this.validMappings = res.data ?? [];
              if (this.validMappings.length === 0) {
                this.notify.error('No valid data found for allocated warehouses.');
                this.resetUpload();
                return;
              }
              this.uploadProgressPercent = 100;
              this.uploadLabel = 'Upload complete.';
              this.cdr.detectChanges();

              // Load warehouses for modal dropdowns
              this.loadWarehousesAndOpenModal();
            },
            error: () => {
              this.notify.error('Validation request failed.');
              this.resetUpload();
            }
          });
      } catch (err: any) {
        this.notify.error('Failed to parse Excel file.');
        this.resetUpload();
      }
    };
    reader.readAsArrayBuffer(file);
  }

  private resetUpload(): void {
    this.isUploading = false;
    this.uploadProgressPercent = 0;
    this.uploadLabel = 'Uploading...';
    this.cdr.detectChanges();
  }

  /* ═══ Manual Mode ═══ */

  openManualMode(): void {
    this.isUploading = true;
    this.uploadProgressPercent = 10;
    this.uploadLabel = 'Loading mappings...';
    this.cdr.detectChanges();

    this.api.get<any>('/ProductWarehouseMapping/warehouses').pipe(takeUntil(this.destroy$)).subscribe({
      next: (whRes) => {
        this.warehouseList = whRes.data ?? [];
        this.warehouseOptions = this.warehouseList.map(w => ({ value: w.warehouseId, label: w.name }));
        this.uploadProgressPercent = 40;
        this.cdr.detectChanges();

        // Load mappings for first warehouse (or default)
        const firstWh = this.warehouseList[0]?.warehouseId ?? 0;
        if (!firstWh) {
          this.notify.error('No warehouses found.');
          this.resetUpload();
          return;
        }
        this.loadMappingsByWarehouse(firstWh);
      },
      error: () => {
        this.notify.error('Failed to load warehouses.');
        this.resetUpload();
      }
    });
  }

  private loadMappingsByWarehouse(warehouseId: number): void {
    this.messageToDisplay = 'Loading...';
    this.api.get<any>(`/ProductWarehouseMapping/by-warehouse/${warehouseId}`)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          this.validMappings = res.data ?? [];
          if (this.validMappings.length === 0) {
            this.messageToDisplay = 'No mappings found.';
          }
          this.uploadProgressPercent = 100;
          this.uploadLabel = 'Load complete.';
          this.cdr.detectChanges();
          this.showModal = true;
          setTimeout(() => { this.resetUpload(); }, 300);
        },
        error: () => {
          this.notify.error('Failed to load mappings.');
          this.resetUpload();
        }
      });
  }

  private loadWarehousesAndOpenModal(): void {
    this.api.get<any>('/ProductWarehouseMapping/warehouses').pipe(takeUntil(this.destroy$)).subscribe({
      next: (whRes) => {
        this.warehouseList = whRes.data ?? [];
        this.warehouseOptions = this.warehouseList.map(w => ({ value: w.warehouseId, label: w.name }));
        this.showModal = true;
        setTimeout(() => { this.resetUpload(); }, 300);
        this.cdr.detectChanges();
      }
    });
  }

  /* ═══ Modal Actions ═══ */

  closeModal(): void {
    this.showModal = false;
    this.validMappings = [];
    this.warehouseList = [];
    this.messageToDisplay = 'No mappings found.';
    this.cdr.detectChanges();
  }

  toggleAllEnable(val: boolean): void {
    this.enableAll = val;
    for (const m of this.validMappings) m.enable = val;
    this.cdr.detectChanges();
  }

  /* ═══ Save ═══ */

  saveAll(): void {
    if (!this.validateBeforeSave(this.validMappings)) return;
    this.processSave(this.validMappings, false);
  }

  saveSingle(mapping: MappingRow): void {
    if (!this.validateBeforeSave([mapping])) return;
    this.processSave([mapping], true);
  }

  private validateBeforeSave(mappings: MappingRow[]): boolean {
    for (const m of mappings) {
      if (m.replenishmentType === 'Transfer') {
        if (!m.transferSourceWarehouseId || m.transferSourceWarehouseId === 0) {
          this.notify.error(`Transfer Source Warehouse required for '${m.productName}'.`);
          return false;
        }
        if (!this.warehouseList.some(w => w.warehouseId === m.transferSourceWarehouseId)) {
          this.notify.error(`Transfer Source Warehouse does not exist for '${m.productName}'.`);
          return false;
        }
      }
    }
    return true;
  }

  private processSave(mappings: MappingRow[], isSingle: boolean): void {
    this.isProcessing = true;
    this.progressPercent = 0;
    this.cdr.detectChanges();

    // Process in batches of 100
    const batchSize = 100;
    const batches: MappingRow[][] = [];
    for (let i = 0; i < mappings.length; i += batchSize) {
      batches.push(mappings.slice(i, i + batchSize));
    }

    let completed = 0;
    const total = mappings.length;

    const processBatch = (idx: number) => {
      if (idx >= batches.length) {
        this.notify.success(isSingle ? 'Mapping saved.' : 'All mappings processed.');
        this.isProcessing = false;
        this.progressPercent = 0;
        if (!isSingle) this.closeModal();
        // Refresh allocated warehouses if product selected
        if (this.selectedProductId) this.onProductSelected();
        this.cdr.detectChanges();
        return;
      }

      this.api.post<any>('/ProductWarehouseMapping/save-bulk', batches[idx])
        .pipe(takeUntil(this.destroy$)).subscribe({
          next: (res) => {
            if (!res.success) {
              this.notify.error('Failed to save some mappings.');
              this.isProcessing = false;
              this.progressPercent = 0;
              this.cdr.detectChanges();
              return;
            }
            completed += batches[idx].length;
            this.progressPercent = Math.round((completed / total) * 100);
            this.cdr.detectChanges();
            processBatch(idx + 1);
          },
          error: () => {
            this.notify.error('Save request failed.');
            this.isProcessing = false;
            this.progressPercent = 0;
            this.cdr.detectChanges();
          }
        });
    };

    processBatch(0);
  }

  /* ═══ Grid Columns ═══ */

  private buildGridColumns(): void {
    this.columnDefs = [
      { headerName: 'Sr No', valueGetter: 'node.rowIndex + 1', width: 70, filter: false, sortable: false },
      { headerName: 'Product Name', field: 'productName', width: 200 },
      { headerName: 'Warehouse', field: 'warehouseName', width: 140 },
      { headerName: 'Purchase Bin', field: 'defaultPurchaseBinCode', width: 130 },
      { headerName: 'Sales Bin', field: 'defaultSalesBinCode', width: 130 },
      {
        headerName: 'Enable', field: 'enable', width: 90, filter: false,
        cellRenderer: (params: any) => `<input type="checkbox" ${params.value ? 'checked' : ''} />`,
        onCellClicked: (params: any) => { params.data.enable = !params.data.enable; params.api.refreshCells({ rowNodes: [params.node], force: true }); }
      },
      {
        headerName: 'Priority', field: 'priority', width: 100, editable: true, filter: false,
        cellEditor: 'agNumberCellEditor'
      },
      {
        headerName: 'Replenishment', field: 'replenishmentType', width: 140, editable: true, filter: false,
        cellEditor: 'agSelectCellEditor',
        cellEditorParams: { values: REPLENISHMENT_TYPES }
      },
      {
        headerName: 'Transfer Source WH', field: 'transferSourceWarehouseId', width: 200, editable: true, filter: false,
        cellEditor: 'agSelectCellEditor',
        cellEditorParams: () => ({ values: [0, ...this.warehouseList.map(w => w.warehouseId)] }),
        valueFormatter: (params: any) => {
          if (!params.value) return '';
          const wh = this.warehouseList.find(w => w.warehouseId === params.value);
          return wh ? wh.name : String(params.value);
        }
      },
      { headerName: 'Reorder Point', field: 'reorderPoint', width: 120, editable: true, filter: false },
      { headerName: 'Min Stock', field: 'minimumStock', width: 110, editable: true, filter: false },
      { headerName: 'Max Stock', field: 'maximumStock', width: 110, editable: true, filter: false },
      { headerName: 'Supplier MOQ', field: 'supplierMOQ', width: 120, editable: true, filter: false },
      { headerName: 'Order Multiple', field: 'orderMultiple', width: 120, editable: true, filter: false },
      { headerName: 'Production MOQ', field: 'productionMOQ', width: 130, editable: true, filter: false },
      { headerName: 'Production Multiple', field: 'productionMultiple', width: 150, editable: true, filter: false },
      {
        headerName: 'Sale Forecast', field: 'enableSaleForecast', width: 100, filter: false,
        cellRenderer: (params: any) => `<input type="checkbox" ${params.value ? 'checked' : ''} />`,
        onCellClicked: (params: any) => { params.data.enableSaleForecast = !params.data.enableSaleForecast; params.api.refreshCells({ rowNodes: [params.node], force: true }); }
      },
      {
        headerName: 'Prod Forecast', field: 'enableProductionForecast', width: 110, filter: false,
        cellRenderer: (params: any) => `<input type="checkbox" ${params.value ? 'checked' : ''} />`,
        onCellClicked: (params: any) => { params.data.enableProductionForecast = !params.data.enableProductionForecast; params.api.refreshCells({ rowNodes: [params.node], force: true }); }
      },
      {
        headerName: 'Purch Forecast', field: 'enablePurchaseForecast', width: 110, filter: false,
        cellRenderer: (params: any) => `<input type="checkbox" ${params.value ? 'checked' : ''} />`,
        onCellClicked: (params: any) => { params.data.enablePurchaseForecast = !params.data.enablePurchaseForecast; params.api.refreshCells({ rowNodes: [params.node], force: true }); }
      },
      { headerName: 'Prep Days', field: 'preparationInDays', width: 100, editable: true, filter: false },
      {
        headerName: 'Auto MRS', field: 'enableAutoMRS', width: 100, filter: false,
        cellRenderer: (params: any) => `<input type="checkbox" ${params.value ? 'checked' : ''} />`,
        onCellClicked: (params: any) => { params.data.enableAutoMRS = !params.data.enableAutoMRS; params.api.refreshCells({ rowNodes: [params.node], force: true }); }
      },
      {
        headerName: 'Action', width: 90, filter: false, sortable: false,
        cellRenderer: () => `<button class="btn-icon edit" title="Save"><i class="bi bi-check-lg"></i></button>`,
        onCellClicked: (params: any) => this.saveSingle(params.data)
      }
    ];
  }
}
