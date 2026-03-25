import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { ReleaseAssembledItemService } from '../../services/release-assembled-item.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface ReleaseRow {
  assembledItemMasterId: number;
  date: string;
  assembledNo: string;
  invoiceNo: string;
  bomNo: string;
  productName: string;
  warehouseName: string;
  assembledQty: number;
  status: string;
  isSelected: boolean;
}

@Component({
  selector: 'app-release-assembled-item-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './release-assembled-item-list.component.html',
  styleUrls: ['./release-assembled-item-list.component.scss']
})
export class ReleaseAssembledItemListComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private gridApi!: GridApi;

  rowData: ReleaseRow[] = [];
  isLoading = true;

  // Filters
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterAssembledNo = '';
  filterBomNo = '';
  filterWarehouseId = 0;
  filterProductId = 0;
  filterStatus = '';
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // Lookups
  warehouses: any[] = [];
  warehouseOptions: any[] = [];
  products: any[] = [];
  productOptions: any[] = [];
  statusOptions = [
    { value: '', label: 'All' },
    { value: 'open', label: 'Open' },
    { value: 'closed', label: 'Closed' }
  ];

  // Close Selected
  selectAll = false;
  showCloseConfirm = false;
  isClosingSelected = false;

  // Delete
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // Action dropdown
  openDropdownId: number | null = null;
  dropdownPosition = { top: 0, left: 0 };

  columnDefs: ColDef[] = [
    {
      headerName: '', field: 'isSelected', filter: false, sortable: false, width: 50,
      floatingFilter: false,
      cellRenderer: (params: any) => {
        const row = params.data as ReleaseRow;
        if (!row) return '';
        const disabled = row.status?.toLowerCase() === 'closed' ? 'disabled' : '';
        const checked = row.isSelected ? 'checked' : '';
        return `<input type="checkbox" ${checked} ${disabled} class="row-select-checkbox" />`;
      },
      onCellClicked: (params: any) => {
        const row = params.data as ReleaseRow;
        if (!row || row.status?.toLowerCase() === 'closed') return;
        row.isSelected = !row.isSelected;
        params.api.refreshCells({ rowNodes: [params.node], columns: ['isSelected'], force: true });
        this.updateSelectAllState();
      }
    },
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1', filter: false,
      sortable: false, width: 70, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Date', field: 'date', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'Assembled No', field: 'assembledNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewItem(params.data.assembledItemMasterId)
    },
    {
      headerName: 'Invoice No', field: 'invoiceNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Bom No', field: 'bomNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Assembled Item', field: 'productName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 200, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Quantity', field: 'assembledQty', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 110, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => (p.value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter',
      sortable: true, width: 110, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const val = params.value ?? '';
        const lower = val.toLowerCase();
        const cls = lower === 'closed' ? 'status-closed' : 'status-open';
        return `<span class="${cls}">${val}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'assembledItemMasterId', filter: false, sortable: false,
      width: 80, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const status = (params.data?.status ?? '').toLowerCase();
        if (status === 'closed') return '';
        return `<div class="action-btns">
          <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
        </div>`;
      },
      onCellClicked: (params: any) => {
        const status = (params.data?.status ?? '').toLowerCase();
        if (status === 'closed') return;
        this.toggleDropdown(params.data.assembledItemMasterId, params.event);
      }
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-box-seam"></i></div><p>No assembled items found</p></div>'
  };

  constructor(
    private releaseService: ReleaseAssembledItemService,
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
    this.releaseService.getListLookups().pipe(takeUntil(this.destroy$)).subscribe({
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
        this.searchItems();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchItems();
      }
    });
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    this.filterToDate = this.toISODate(now);
    this.filterFromDate = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterAssembledNo = '';
    this.filterBomNo = '';
    this.filterProductId = 0;
    this.filterStatus = '';
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchItems();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.filterWarehouseId = this.defaultWarehouseId;
    this.searchItems();
  }

  private searchItems(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterAssembledNo) params.assembledNo = this.filterAssembledNo.trim();
    if (this.filterBomNo) params.bomNo = this.filterBomNo.trim();
    if (this.filterWarehouseId > 0) params.warehouseId = this.filterWarehouseId;
    if (this.filterProductId > 0) params.productId = this.filterProductId;
    if (this.filterStatus) params.status = this.filterStatus;

    this.releaseService.search(params).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.rowData = (res?.data ?? []).map((r: any) => ({ ...r, isSelected: false }));
        this.selectAll = false;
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
  viewItem(id: number): void {
    this.router.navigate(['/app/assembled-item/view', id]);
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

  getRowById(id: number): ReleaseRow | undefined {
    return this.rowData.find(r => r.assembledItemMasterId === id);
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
    this.releaseService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isDeleting = false;
        if (res?.success) {
          this.notify.success('Deleted successfully.');
          this.closeDeleteConfirm();
          this.searchItems();
        } else {
          this.notify.error(res?.message ?? 'Cannot be deleted. Already in use.');
        }
      },
      error: () => {
        this.isDeleting = false;
        this.notify.error('Failed to delete Assembled Item.');
      }
    });
  }

  // Export
  exportExcel(): void {
    this.gridApi?.exportDataAsCsv({ fileName: 'AssembledItemList.csv' });
  }

  // Close Selected
  onSelectAllChanged(): void {
    this.selectAll = !this.selectAll;
    for (const row of this.rowData) {
      if (row.status?.toLowerCase() !== 'closed') {
        row.isSelected = this.selectAll;
      }
    }
    this.gridApi?.refreshCells({ columns: ['isSelected'], force: true });
  }

  private updateSelectAllState(): void {
    const openRows = this.rowData.filter(r => r.status?.toLowerCase() !== 'closed');
    this.selectAll = openRows.length > 0 && openRows.every(r => r.isSelected);
  }

  confirmCloseSelected(): void {
    const selected = this.rowData.filter(r => r.isSelected && r.status?.toLowerCase() === 'open');
    if (selected.length === 0) {
      this.notify.error('None Selected');
      return;
    }
    this.showCloseConfirm = true;
  }

  cancelCloseSelected(): void {
    this.showCloseConfirm = false;
  }

  closeSelectedConfirmed(): void {
    const selected = this.rowData.filter(r => r.isSelected && r.status?.toLowerCase() === 'open');
    if (selected.length === 0) {
      this.notify.error('None Selected');
      this.showCloseConfirm = false;
      return;
    }
    this.isClosingSelected = true;
    this.showCloseConfirm = false;
    this.closeItemsSequentially(selected, 0);
  }

  private closeItemsSequentially(items: ReleaseRow[], index: number): void {
    if (index >= items.length) {
      this.isClosingSelected = false;
      this.selectAll = false;
      this.notify.success('All selected items closed successfully.');
      this.searchItems();
      return;
    }
    const item = items[index];
    this.releaseService.complete(item.assembledItemMasterId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.closeItemsSequentially(items, index + 1);
          } else {
            this.isClosingSelected = false;
            this.notify.error(res?.message || `Error in AssembledNo: ${item.assembledNo}`);
            this.searchItems();
          }
        },
        error: () => {
          this.isClosingSelected = false;
          this.notify.error(`Error closing AssembledNo: ${item.assembledNo}`);
          this.searchItems();
        }
      });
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
