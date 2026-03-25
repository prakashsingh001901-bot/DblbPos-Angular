import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import * as XLSX from 'xlsx';

// ── Lucide inline SVG icons — DOM-based for bulletproof ag-grid rendering ──
function svgIcon(d: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
}
const ICO = {
  layers:     svgIcon('<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.84Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>'),
  scanLine:   svgIcon('<path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 12h10"/>'),
  plusCircle:  svgIcon('<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/><path d="M12 8v8"/>'),
  warehouse:  svgIcon('<path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/><path d="M6 18h12"/><path d="M6 14h12"/><rect width="12" height="12" x="6" y="10"/>'),
  fileText:   svgIcon('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>'),
  pencil:     svgIcon('<path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/>'),
  trash2:     svgIcon('<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>')
};

// ── Interfaces ──

interface ProductRow {
  productId: number;
  productName: string;
  productCode: string;
  skuNo: string;
  qty: number;
  unitName: string;
  groupName: string;
  brandName: string;
  purchaseRate: number;
  salesRate: number;
  mrp: number;
  image: string;
  autoAssembly: boolean;
  nonInventory: boolean;
  isActive: boolean;
  isAddOn: boolean;
  isPackage: boolean;
  isVariant: boolean;
  takeCustomerInfo: boolean;
  isPriceInclusiveTax: boolean;
  isMembershipDiscount: boolean;
  financialPostingGroupName: string;
}

interface BarcodeRow {
  entryNo: number;
  barcodeNo: string;
  skuNo: string;
  productId: number;
  description: string;
  lotNo: string;
  serialNo: string;
  expiryDate: string;
  purchaseOrderNo: string;
  vendorNo: string;
  quantity: number;
  unitPrice: number;
  purchasePrice: number;
  mrp: number;
  gateEntryNo: string;
  purchaseType: number;
  consignmentInvPostingGroup: string;
  variantCode: string;
  unitOfMeasureCode: string;
  discount: number;
  avgCost: number;
  purchaseQuantity: number;
  commissionAmount: number;
  commissionPer: number;
  defaultBarcode: boolean;
  mfgDate: string;
  warehouseName: string;
  totalQuantity: number;
}

interface VariantRow {
  productName: string;
  type: string;
  option: string;
  relatedProduct: string;
  description: string;
  qty: number;
  specialPrice: number;
  foc: boolean;
}

interface ContractRow {
  contractId: number;
  sourceType: string;
  sourceName: string;
  productName: string;
  warehouseName: string;
  minQty: number;
  price: number;
  discountPercent: number;
  focQty: number;
  testerQty: number;
  effectiveDateFrom: string;
  isActive: boolean;
  applicableFor: string;
  remarks: string;
}

// ── Component ──

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './product-list.component.html',
  styleUrls: ['./product-list.component.scss']
})
export class ProductListComponent implements OnInit, OnDestroy {
  rowData: ProductRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Barcode List Modal ──
  showBarcodeListModal = false;
  barcodeListData: BarcodeRow[] = [];
  barcodeListTitle = 'Barcode List';

  // ── Add Barcode Modal ──
  showAddBarcodeModal = false;
  isSavingBarcode = false;
  newBarcode: Partial<BarcodeRow> = {};
  isDefaultBarcodeDisabled = true;

  // ── Barcode Detail Modal ──
  showBarcodeDetailModal = false;
  selectedBarcode: BarcodeRow | null = null;
  isBarcodeEditing = false;

  // ── Barcodes By Warehouse Modal ──
  showBarcodeByWarehouseModal = false;
  barcodeByWarehouseData: BarcodeRow[] = [];

  // ── Variant List Modal ──
  showVariantListModal = false;
  variantListData: VariantRow[] = [];
  variantListTitle = 'Variant Details List';

  // ── Contracts List Modal ──
  showContractsModal = false;
  contractsData: ContractRow[] = [];
  contractsTitle = 'Contracts';

  // ── Delete Confirm ──
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // ── Barcode Delete Confirm ──
  showBarcodeDeleteConfirm = false;
  deleteBarcodeEntryNo = 0;
  deleteBarcodeProductId = 0;
  isDeletingBarcode = false;

  // ── Column Defs ──

  columnDefs: ColDef[] = [
    {
      headerName: 'ID', field: 'productId', filter: 'agNumberColumnFilter',
      sortable: true, width: 75,
      cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Product Name', field: 'productName', filter: 'agTextColumnFilter',
      sortable: true, flex: 3, minWidth: 220,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => { this.router.navigateByUrl(`/app/product/edit/${p.data.productId}`); },
      cellRendererParams: { priority: 1 }
    },
    { headerName: 'SKU No', field: 'skuNo', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 3 } },
    { headerName: 'Qty', field: 'qty', filter: 'agNumberColumnFilter', sortable: true, width: 200, cellRendererParams: { priority: 2 } },
    { headerName: 'Unit', field: 'unitName', filter: 'agTextColumnFilter', sortable: true, width: 90, cellRendererParams: { priority: 3 } },
    { headerName: 'Category', field: 'groupName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130, cellRendererParams: { priority: 2 } },
    { headerName: 'Brand', field: 'brandName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 3 } },
    { headerName: 'Purchase Rate', field: 'purchaseRate', filter: 'agNumberColumnFilter', sortable: true, width: 120, cellRendererParams: { priority: 4 } },
    { headerName: 'Sales Rate', field: 'salesRate', filter: 'agNumberColumnFilter', sortable: true, width: 110, cellRendererParams: { priority: 2 } },
    { headerName: 'Fin. Posting Group', field: 'financialPostingGroupName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 110, cellRendererParams: { priority: 5 } },
    {
      headerName: 'Auto Assembly', field: 'autoAssembly', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => p.value ? '<span class="badge-yes">Yes</span>' : '<span class="badge-no">No</span>',
      cellRendererParams: { priority: 5 }
    },
    {
      headerName: 'Non Inventory', field: 'nonInventory', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => p.value ? '<span class="badge-yes">Yes</span>' : '<span class="badge-no">No</span>',
      cellRendererParams: { priority: 5 }
    },
    {
      headerName: 'Actions', field: 'productId', filter: false, sortable: false, width: 600, pinned: 'right',
      cellRenderer: () => {
        const el = document.createElement('div');
        el.className = 'action-btns product-actions';
        el.innerHTML =
          `<button class="act-btn act-info" data-action="variants" title="Variants">${ICO.layers}</button>` +
          `<button class="act-btn act-info" data-action="barcodes" title="Barcodes">${ICO.scanLine}</button>` +
          `<button class="act-btn act-secondary" data-action="add-barcode" title="Add Barcode">${ICO.plusCircle}</button>` +
          `<button class="act-btn act-secondary" data-action="barcodes-wh" title="Warehouse Barcodes">${ICO.warehouse}</button>` +
          `<button class="act-btn act-contract" data-action="contracts" title="Contracts">${ICO.fileText}</button>` +
          `<span class="act-sep"></span>` +
          `<button class="act-btn act-edit" data-action="edit" title="Edit">${ICO.pencil}</button>` +
          `<button class="act-btn act-delete" data-action="delete" title="Delete">${ICO.trash2}</button>`;
        return el;
      },
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'variants') this.showVariants(params.data);
        if (action === 'barcodes') this.showBarcodes(params.data);
        if (action === 'add-barcode') this.openAddBarcode(params.data);
        if (action === 'barcodes-wh') this.showBarcodesByWarehouse(params.data);
        if (action === 'contracts') this.showContracts(params.data);
        if (action === 'edit') {
          if (this.permissions.require('Product', 'edit'))
            this.router.navigateByUrl(`/app/product/edit/${params.data.productId}`);
        }
        if (action === 'delete') {
          if (this.permissions.require('Product', 'delete'))
            this.confirmDelete(params.data.productId);
        }
      },
      cellRendererParams: { priority: 1 }
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-box-seam"></i></div><p>No products found</p></div>'
  };

  // ── Sub-grid options ──
  barcodeColumnDefs: ColDef[] = [
    {
      headerName: 'Barcode No', field: 'barcodeNo', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 150,
      cellRenderer: (p: any) => `<a class="cell-link" style="font-weight:600;color:${p.data?.defaultBarcode ? '#c71585' : '#fd7e14'}">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openBarcodeDetail(p.data)
    },
    { headerName: 'Quantity', field: 'quantity', sortable: true, width: 100, valueFormatter: (p: any) => (p.value ?? 0).toString() },
    { headerName: 'Expiry Date', field: 'expiryDate', sortable: true, width: 140, valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString() : '' },
    {
      headerName: 'Default', field: 'defaultBarcode', sortable: true, width: 90,
      cellRenderer: (p: any) => p.value ? '<i class="bi bi-check-circle-fill text-success"></i>' : '<i class="bi bi-x-circle text-muted"></i>'
    },
    {
      headerName: 'Action', field: 'entryNo', filter: false, sortable: false, width: 100,
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openBarcodeDetail(params.data);
        if (action === 'delete') this.confirmDeleteBarcode(params.data);
      }
    }
  ];

  barcodeGridOptions: GridOptions = { theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 10, domLayout: 'autoHeight', suppressCellFocus: true };

  barcodeWhColumnDefs: ColDef[] = [
    {
      headerName: 'Barcode No', field: 'barcodeNo', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 150,
      cellRenderer: (p: any) => `<span style="font-weight:600;color:${p.data?.defaultBarcode ? '#c71585' : '#fd7e14'}">${p.value ?? ''}</span>`
    },
    { headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'Quantity', field: 'totalQuantity', sortable: true, width: 100 },
    { headerName: 'Expiry Date', field: 'expiryDate', sortable: true, width: 140, valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString() : '' },
    {
      headerName: 'Default', field: 'defaultBarcode', sortable: true, width: 90,
      cellRenderer: (p: any) => p.value ? '<i class="bi bi-check-circle-fill text-success"></i>' : '<i class="bi bi-x-circle text-muted"></i>'
    }
  ];

  variantColumnDefs: ColDef[] = [
    { headerName: 'Product', field: 'productName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Type', field: 'type', sortable: true, width: 120 },
    { headerName: 'Option', field: 'option', sortable: true, width: 130 },
    { headerName: 'Related Product', field: 'relatedProduct', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Description', field: 'description', sortable: true, flex: 2, minWidth: 200 },
    { headerName: 'Qty', field: 'qty', sortable: true, width: 80 },
    { headerName: 'Special Price', field: 'specialPrice', sortable: true, width: 110, valueFormatter: (p: any) => (p.value ?? 0).toFixed(2) },
    { headerName: 'FOC', field: 'foc', sortable: true, width: 70, cellRenderer: (p: any) => p.value ? '<i class="bi bi-check-circle-fill text-success"></i>' : '<i class="bi bi-x-circle text-muted"></i>' }
  ];

  variantGridOptions: GridOptions = { theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 10, domLayout: 'autoHeight', suppressCellFocus: true };

  contractColumnDefs: ColDef[] = [
    { headerName: 'Source Type', field: 'sourceType', filter: 'agTextColumnFilter', sortable: true, width: 120 },
    { headerName: 'Source Name', field: 'sourceName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 150 },
    { headerName: 'Product', field: 'productName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 150 },
    { headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter', sortable: true, width: 130 },
    { headerName: 'Min Qty', field: 'minQty', sortable: true, width: 90, valueFormatter: (p: any) => (p.value ?? 0).toString() },
    { headerName: 'Price', field: 'price', sortable: true, width: 100, valueFormatter: (p: any) => (p.value ?? 0).toFixed(2) },
    { headerName: 'Disc %', field: 'discountPercent', sortable: true, width: 90, valueFormatter: (p: any) => (p.value ?? 0).toFixed(2) },
    { headerName: 'FOC Qty', field: 'focQty', sortable: true, width: 90 },
    { headerName: 'Tester Qty', field: 'testerQty', sortable: true, width: 100 },
    { headerName: 'Effective Date', field: 'effectiveDateFrom', sortable: true, width: 130, valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString() : '' },
    { headerName: 'Applicable For', field: 'applicableFor', sortable: true, width: 120 },
    {
      headerName: 'Active', field: 'isActive', sortable: true, width: 80,
      cellRenderer: (p: any) => p.value ? '<i class="bi bi-check-circle-fill text-success"></i>' : '<i class="bi bi-x-circle text-muted"></i>'
    }
  ];

  contractGridOptions: GridOptions = { theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 10, domLayout: 'autoHeight', suppressCellFocus: true };

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private router: Router,
    private gridResponsive: GridResponsiveService,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
    this.loadData();
  }

  // ═══════════════════════════════════════
  //  DATA LOADING
  // ═══════════════════════════════════════

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    // Single API call — server computes qty aggregation (replaces two sequential calls + O(n²) client join)
    this.api.get<any>('/Product/list-with-qty').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = (res as any)?.data ?? res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) this.gridApi?.showNoRowsOverlay(); else this.gridApi?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  // ═══════════════════════════════════════
  //  EXCEL EXPORT
  // ═══════════════════════════════════════

  exportExcel(): void {
    const data = this.rowData.map(p => ({
      'ProductId': p.productId, 'ProductName': p.productName, 'Unit': p.unitName, 'Category': p.groupName,
      'Brand': p.brandName, 'Purchase Rate': p.purchaseRate, 'Sales Rate': p.salesRate, 'Sku No': p.skuNo,
      'IsAddOn': p.isAddOn ? 'Yes' : 'No', 'IsPackage': p.isPackage ? 'Yes' : 'No', 'IsVariant': p.isVariant ? 'Yes' : 'No',
      'TakeCustomerInfo': p.takeCustomerInfo ? 'Yes' : 'No', 'IsPriceInclusiveTax': p.isPriceInclusiveTax ? 'Yes' : 'No',
      'IsMembershipDiscount': p.isMembershipDiscount ? 'Yes' : 'No', 'FinancialPostingGroup': p.financialPostingGroupName ?? ''
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Product');
    XLSX.writeFile(wb, 'ProductList.xlsx');
  }

  // ═══════════════════════════════════════
  //  DELETE PRODUCT
  // ═══════════════════════════════════════

  confirmDelete(id: number): void { this.deleteId = id; this.showDeleteConfirm = true; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/Product/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false; this.showDeleteConfirm = false;
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  // ═══════════════════════════════════════
  //  BARCODE LIST MODAL
  // ═══════════════════════════════════════

  showBarcodes(product: ProductRow): void {
    this.barcodeListTitle = `Barcode List — ${product.productName}`;
    this.api.get<BarcodeRow[]>(`/Product/${product.productId}/barcodes`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.barcodeListData = res.data ?? []; this.showBarcodeListModal = true; this.cdr.detectChanges(); }
    });
  }

  closeBarcodeListModal(): void { this.showBarcodeListModal = false; this.barcodeListData = []; }

  // ═══════════════════════════════════════
  //  ADD BARCODE MODAL
  // ═══════════════════════════════════════

  openAddBarcode(product: ProductRow): void {
    this.api.get<BarcodeRow[]>(`/Product/${product.productId}/barcodes`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const hasExisting = (res.data ?? []).length > 0;
        this.newBarcode = {
          barcodeNo: this.generateBarcodeNumber(), skuNo: product.skuNo, productId: product.productId,
          description: product.productName, mrp: product.mrp, unitPrice: product.salesRate,
          purchasePrice: product.purchaseRate, quantity: 0, purchaseQuantity: 0,
          defaultBarcode: !hasExisting, lotNo: '', serialNo: '', gateEntryNo: '', vendorNo: '',
          purchaseOrderNo: '', variantCode: '', consignmentInvPostingGroup: '',
          discount: 0, avgCost: 0, commissionAmount: 0, commissionPer: 0, purchaseType: 0
        };
        this.isDefaultBarcodeDisabled = !hasExisting;
        this.showAddBarcodeModal = true;
        this.cdr.detectChanges();
      }
    });
  }

  closeAddBarcodeModal(): void { this.showAddBarcodeModal = false; this.newBarcode = {}; }

  saveNewBarcode(): void {
    if (!this.newBarcode.barcodeNo?.trim()) { this.notify.warning('BarcodeNo cannot be blank'); return; }
    if (!this.newBarcode.skuNo?.trim()) { this.notify.warning('SkuNo cannot be blank'); return; }
    this.isSavingBarcode = true;
    this.api.post<any>('/Product/barcodes', this.newBarcode).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSavingBarcode = false;
        if (res.success) { this.notify.success('Barcode saved successfully'); this.closeAddBarcodeModal(); this.loadData(); }
        else { this.notify.error(res.message ?? 'Failed to save barcode'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isSavingBarcode = false; this.cdr.detectChanges(); }
    });
  }

  // ═══════════════════════════════════════
  //  BARCODE DETAIL MODAL
  // ═══════════════════════════════════════

  openBarcodeDetail(barcode: BarcodeRow): void {
    this.selectedBarcode = { ...barcode };
    this.isBarcodeEditing = false;
    this.showBarcodeDetailModal = true;
  }

  enableBarcodeEdit(): void {
    if (!this.selectedBarcode) return;
    const count = this.barcodeListData.filter(b => b.productId === this.selectedBarcode!.productId).length;
    if (count === 1) { this.selectedBarcode.defaultBarcode = true; this.isDefaultBarcodeDisabled = true; }
    else { this.isDefaultBarcodeDisabled = false; }
    this.isBarcodeEditing = true;
  }

  saveBarcodeEdit(): void {
    if (!this.selectedBarcode) return;
    this.isSavingBarcode = true;
    this.api.put<any>('/Product/barcodes', this.selectedBarcode).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSavingBarcode = false;
        if (res.success) {
          this.notify.success('Barcode updated');
          this.isBarcodeEditing = false;
          if (this.selectedBarcode) {
            this.api.get<BarcodeRow[]>(`/Product/${this.selectedBarcode.productId}/barcodes`).pipe(takeUntil(this.destroy$)).subscribe({
              next: (r) => { this.barcodeListData = r.data ?? []; this.cdr.detectChanges(); }
            });
          }
        } else { this.notify.error(res.message ?? 'Update failed'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isSavingBarcode = false; this.cdr.detectChanges(); }
    });
  }

  closeBarcodeDetailModal(): void { this.showBarcodeDetailModal = false; this.selectedBarcode = null; this.isBarcodeEditing = false; }

  // ═══════════════════════════════════════
  //  DELETE BARCODE
  // ═══════════════════════════════════════

  confirmDeleteBarcode(barcode: BarcodeRow): void {
    this.deleteBarcodeEntryNo = barcode.entryNo;
    this.deleteBarcodeProductId = barcode.productId;
    this.showBarcodeDeleteConfirm = true;
  }

  deleteBarcodeConfirmed(): void {
    this.isDeletingBarcode = true;
    this.api.delete<any>(`/Product/barcodes/${this.deleteBarcodeEntryNo}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeletingBarcode = false; this.showBarcodeDeleteConfirm = false;
        if (res.success) { this.notify.success('Barcode deleted'); this.barcodeListData = this.barcodeListData.filter(b => b.entryNo !== this.deleteBarcodeEntryNo); this.loadData(); }
        else { this.notify.error(res.message ?? 'Failed to delete'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeletingBarcode = false; this.showBarcodeDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  closeBarcodeDeleteConfirm(): void { this.showBarcodeDeleteConfirm = false; }

  // ═══════════════════════════════════════
  //  BARCODES BY WAREHOUSE
  // ═══════════════════════════════════════

  showBarcodesByWarehouse(product: ProductRow): void {
    this.api.get<BarcodeRow[]>(`/Product/${product.productId}/barcodes-by-warehouse`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.barcodeByWarehouseData = res.data ?? []; this.showBarcodeByWarehouseModal = true; this.cdr.detectChanges(); }
    });
  }

  closeBarcodeByWarehouseModal(): void { this.showBarcodeByWarehouseModal = false; this.barcodeByWarehouseData = []; }

  // ═══════════════════════════════════════
  //  VARIANT LIST MODAL
  // ═══════════════════════════════════════

  showVariants(product: ProductRow): void {
    this.variantListTitle = `Variant Details — ${product.productName}`;
    this.api.get<VariantRow[]>(`/Product/${product.productId}/variants`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.variantListData = res.data ?? []; this.showVariantListModal = true; this.cdr.detectChanges(); }
    });
  }

  closeVariantListModal(): void { this.showVariantListModal = false; this.variantListData = []; }

  // ═══════════════════════════════════════
  //  CONTRACTS LIST MODAL
  // ═══════════════════════════════════════

  showAllContracts(): void {
    this.contractsTitle = 'Contracts — All Products';
    this.api.get<ContractRow[]>('/Product/contracts?productId=0').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.contractsData = res.data ?? []; this.showContractsModal = true; this.cdr.detectChanges(); }
    });
  }

  showContracts(product: ProductRow): void {
    this.contractsTitle = `Contracts — ${product.productName}`;
    this.api.get<ContractRow[]>(`/Product/contracts?productId=${product.productId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.contractsData = res.data ?? []; this.showContractsModal = true; this.cdr.detectChanges(); }
    });
  }

  closeContractsModal(): void { this.showContractsModal = false; this.contractsData = []; }

  // ═══════════════════════════════════════
  //  UTILITIES
  // ═══════════════════════════════════════

  private generateBarcodeNumber(): string {
    const ts = Date.now().toString().slice(-10);
    const rnd = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    return ts + rnd;
  }
}
