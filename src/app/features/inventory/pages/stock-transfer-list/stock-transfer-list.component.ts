import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { StockTransferService } from '../../services/stock-transfer.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface StockTransferRow {
  stockTransferMasterId: number;
  stockTransferNo: string;
  date: string;
  warehouseFrom: string;
  warehouseTo: string;
  total: number;
  status: string;
  narration: string;
}

@Component({
  selector: 'app-stock-transfer-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './stock-transfer-list.component.html',
  styleUrls: ['./stock-transfer-list.component.scss']
})
export class StockTransferListComponent implements OnInit, OnDestroy {
  rowData: StockTransferRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Filters ──
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterStockTransferNo = '';
  filterWarehouseIdFrom = 0;
  filterWarehouseIdTo = 0;
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // ── Lookups ──
  warehouses: any[] = [];
  warehouseOptions: any[] = [];

  // ── Delete ──
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // ── Action dropdown ──
  openDropdownId: number | null = null;
  dropdownPosition = { top: 0, left: 0 };

  // ── Grid columns ──
  columnDefs: ColDef[] = [
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1', filter: false,
      sortable: false, width: 70, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Date', field: 'date', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 1 },
      valueFormatter: (p: any) => this.fmtDate(p.value),
      filterParams: {
        comparator: (filterDate: Date, cellValue: string) => {
          if (!cellValue) return -1;
          const cell = new Date(cellValue);
          const filter = new Date(filterDate.getFullYear(), filterDate.getMonth(), filterDate.getDate());
          return cell.getTime() - filter.getTime();
        }
      }
    },
    {
      headerName: 'Transfer No', field: 'stockTransferNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewTransfer(params.data.stockTransferMasterId)
    },
    {
      headerName: 'From Warehouse', field: 'warehouseFrom', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'To Warehouse', field: 'warehouseTo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Total', field: 'total', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => (p.value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter',
      sortable: true, width: 120, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const val = params.value ?? '';
        const cls = val === 'Completed' ? 'status-completed' : 'status-draft';
        return `<span class="${cls}">${val}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'stockTransferMasterId', filter: false, sortable: false,
      width: 80, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        this.toggleDropdown(params.data.stockTransferMasterId, params.event);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-box-seam"></i></div><p>No stock transfers found</p></div>'
  };

  constructor(
    private stockTransferService: StockTransferService,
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
    this.stockTransferService.getListLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.filterDateRange = d.filterDateRange ?? 7;
        this.isAdmin = d.isAdmin ?? false;
        this.warehouses = d.warehouses ?? [];
        this.warehouseOptions = this.warehouses.map((w: any) => ({ value: w.warehouseId, label: w.name }));
        this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
        if (this.defaultWarehouseId > 0) {
          this.filterWarehouseIdFrom = this.defaultWarehouseId;
        }
        this.resetFilterDefaults();
        this.searchTransfers();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchTransfers();
      }
    });
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    this.filterToDate = this.toISODate(now);
    this.filterFromDate = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterStockTransferNo = '';
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchTransfers();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.filterWarehouseIdFrom = this.defaultWarehouseId;
    this.filterWarehouseIdTo = 0;
    this.searchTransfers();
  }

  private searchTransfers(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterStockTransferNo) params.stockTransferNo = this.filterStockTransferNo.trim();
    if (this.filterWarehouseIdFrom > 0) params.warehouseIdFrom = this.filterWarehouseIdFrom;
    if (this.filterWarehouseIdTo > 0) params.warehouseIdTo = this.filterWarehouseIdTo;

    this.stockTransferService.search(params).pipe(takeUntil(this.destroy$)).subscribe({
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

  viewTransfer(id: number): void {
    this.router.navigate(['/app/stock-transfer/view', id]);
  }

  editTransfer(id: number): void {
    this.router.navigate(['/app/stock-transfer/edit', id]);
  }

  toggleDropdown(id: number, event?: Event): void {
    event?.stopPropagation();
    if (this.openDropdownId === id) {
      this.openDropdownId = null;
      this.cdr.detectChanges();
      return;
    }
    if (event) {
      const me = event as MouseEvent;
      const menuHeight = 250;
      const menuWidth = 220;
      let top = me.clientY;
      let left = me.clientX - menuWidth;
      if (top + menuHeight > window.innerHeight) top = window.innerHeight - menuHeight - 8;
      if (left < 8) left = 8;
      this.dropdownPosition = { top, left };
    }
    this.openDropdownId = id;
    this.cdr.detectChanges();
  }

  getRowById(id: number): StockTransferRow | undefined {
    return this.rowData.find(r => r.stockTransferMasterId === id);
  }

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
    this.stockTransferService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isDeleting = false;
        if (res?.success) {
          this.notify.success('Stock Transfer deleted successfully.');
          this.closeDeleteConfirm();
          this.searchTransfers();
        } else {
          this.notify.error(res?.message ?? 'Delete failed.');
        }
      },
      error: () => {
        this.isDeleting = false;
        this.notify.error('Failed to delete stock transfer.');
      }
    });
  }

  exportExcel(): void {
    this.gridApi?.exportDataAsCsv({ fileName: 'StockTransfers.csv' });
  }

  private fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private toISODate(d: Date): string {
    return d.toISOString().slice(0, 10);
  }
}
