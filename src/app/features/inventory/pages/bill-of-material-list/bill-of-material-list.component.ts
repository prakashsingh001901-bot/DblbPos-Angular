import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { BillOfMaterialService } from '../../services/bill-of-material.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface BomRow {
  bomMasterId: number;
  bomNo: string;
  warehouseName: string;
  addedDate: string;
  modifyDate: string;
  productName: string;
  grandTotal: number;
  binCode: string;
  isActive: boolean;
}

@Component({
  selector: 'app-bill-of-material-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './bill-of-material-list.component.html',
  styleUrls: ['./bill-of-material-list.component.scss']
})
export class BillOfMaterialListComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private gridApi!: GridApi;

  rowData: BomRow[] = [];
  isLoading = true;

  // Filters
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterBomNo = '';
  filterWarehouseId = 0;
  filterProductId = 0;
  filterActive = '';
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // Lookups
  warehouses: any[] = [];
  warehouseOptions: any[] = [];
  products: any[] = [];
  productOptions: any[] = [];
  activeOptions = [
    { value: '', label: 'All' },
    { value: 'Yes', label: 'Yes' },
    { value: 'No', label: 'No' }
  ];

  // Delete
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // Copy
  showCopyConfirm = false;
  copyId = 0;

  // Action dropdown
  openDropdownId: number | null = null;
  dropdownPosition = { top: 0, left: 0 };

  columnDefs: ColDef[] = [
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1', filter: false,
      sortable: false, width: 70, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Bom No', field: 'bomNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.editBom(params.data.bomMasterId)
    },
    {
      headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Added Date', field: 'addedDate', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 130, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'Assembled Item', field: 'productName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 180, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Item Cost', field: 'grandTotal', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => (p.value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })
    },
    {
      headerName: 'Bin Code', field: 'binCode', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Active', field: 'isActive', filter: 'agTextColumnFilter',
      sortable: true, width: 100, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => p.value ? 'Yes' : 'No',
      cellRenderer: (params: any) => {
        const val = params.value ? 'Yes' : 'No';
        const cls = params.value ? 'status-active' : 'status-inactive';
        return `<span class="${cls}">${val}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'bomMasterId', filter: false, sortable: false,
      width: 80, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
      </div>`,
      onCellClicked: (params: any) => this.toggleDropdown(params.data.bomMasterId, params.event)
    }
  ];

  defaultColDef: ColDef = {
    resizable: true,
    floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy',
    animateRows: true,
    pagination: true,
    paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-box-seam"></i></div><p>No bill of materials found</p></div>'
  };

  constructor(
    private bomService: BillOfMaterialService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
  }

  private loadLookups(): void {
    this.bomService.getListLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.filterDateRange = d.filterDateRange ?? 7;
        this.isAdmin = d.isAdmin ?? false;
        this.warehouses = d.warehouses ?? [];
        this.warehouseOptions = this.warehouses.map((w: any) => ({ value: w.warehouseId, label: w.name }));
        this.products = d.products ?? [];
        this.productOptions = this.products.map((p: any) => ({ value: p.productId, label: p.productName }));
        this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
        if (this.defaultWarehouseId > 0) {
          this.filterWarehouseId = this.defaultWarehouseId;
        }
        this.resetFilterDefaults();
        this.searchBom();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchBom();
      }
    });
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    this.filterToDate = this.toISODate(now);
    this.filterFromDate = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterBomNo = '';
    this.filterProductId = 0;
    this.filterActive = '';
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchBom();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.filterWarehouseId = this.defaultWarehouseId;
    this.searchBom();
  }

  private searchBom(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterBomNo) params.bomNo = this.filterBomNo.trim();
    if (this.filterWarehouseId > 0) params.warehouseId = this.filterWarehouseId;
    if (this.filterProductId > 0) params.productId = this.filterProductId;
    if (this.filterActive) params.active = this.filterActive;

    this.bomService.search(params).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.rowData = res?.data ?? [];
        this.isLoading = false;
        this.cdr.detectChanges();
        if (!this.rowData.length) this.gridApi?.showNoRowsOverlay();
      },
      error: () => {
        this.rowData = [];
        this.isLoading = false;
        this.cdr.detectChanges();
        this.gridApi?.showNoRowsOverlay();
      }
    });
  }

  // Actions
  editBom(id: number): void {
    this.router.navigate(['/app/bill-material/edit', id]);
  }

  toggleDropdown(id: number, event: MouseEvent): void {
    if (this.openDropdownId === id) { this.openDropdownId = null; return; }
    const btn = (event.target as HTMLElement).closest('.btn-icon') as HTMLElement;
    if (btn) {
      const rect = btn.getBoundingClientRect();
      this.dropdownPosition = { top: rect.bottom + 4, left: rect.left - 80 };
    }
    this.openDropdownId = id;
    this.cdr.detectChanges();
  }

  getRowById(id: number): BomRow | undefined {
    return this.rowData.find(r => r.bomMasterId === id);
  }

  // Delete
  confirmDelete(id: number): void {
    this.deleteId = id;
    this.showDeleteConfirm = true;
    this.openDropdownId = null;
  }

  closeDeleteConfirm(): void {
    this.showDeleteConfirm = false;
    this.deleteId = 0;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.bomService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isDeleting = false;
        if (res?.success) {
          this.notify.success('Bill Of Material deleted successfully.');
          this.closeDeleteConfirm();
          this.searchBom();
        } else {
          this.notify.error(res?.message ?? 'Cannot be deleted. Already in use.');
        }
      },
      error: () => {
        this.isDeleting = false;
        this.notify.error('Failed to delete Bill Of Material.');
      }
    });
  }

  // Copy
  showCopyDialog(id: number): void {
    this.copyId = id;
    this.showCopyConfirm = true;
    this.openDropdownId = null;
  }

  closeCopyConfirm(): void {
    this.showCopyConfirm = false;
    this.copyId = 0;
  }

  confirmCopy(): void {
    if (this.copyId > 0) {
      this.showCopyConfirm = false;
      this.router.navigate(['/app/bill-material/add'], { queryParams: { copyFrom: this.copyId } });
    }
  }

  // Export
  exportExcel(): void {
    this.gridApi?.exportDataAsCsv({ fileName: 'BillOfMaterialList.csv' });
  }

  // Helpers
  private fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private toISODate(d: Date): string {
    return d.toISOString().slice(0, 10);
  }
}
