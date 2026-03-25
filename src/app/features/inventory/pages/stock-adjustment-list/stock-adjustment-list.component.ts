import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { StockAdjustmentService } from '../../services/stock-adjustment.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface StockAdjustmentRow {
  stockAdjustmentId: number;
  voucherNo: string;
  date: string;
  warehouseName: string;
  total: number;
  narration: string;
}

/**
 * Stock Adjustment List — matches Blazor StockAdjustmentList.razor
 * Filters: FromDate, ToDate, VoucherNo, WarehouseId
 * Grid: S.No, Date, Warehouse, Voucher No, Total, Action
 */
@Component({
  selector: 'app-stock-adjustment-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './stock-adjustment-list.component.html',
  styleUrls: ['./stock-adjustment-list.component.scss']
})
export class StockAdjustmentListComponent implements OnInit, OnDestroy {
  // ── Data ──
  rowData: StockAdjustmentRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Filters ──
  showFilters = true;
  filterFromDate = '';
  filterToDate = '';
  filterVoucherNo = '';
  filterWarehouseId = 0;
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
      headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Voucher No', field: 'voucherNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewAdjustment(params.data.stockAdjustmentId)
    },
    {
      headerName: 'Total', field: 'total', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => (p.value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })
    },
    {
      headerName: 'Action', field: 'stockAdjustmentId', filter: false, sortable: false,
      width: 80, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        this.toggleDropdown(params.data.stockAdjustmentId, params.event);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-box-seam"></i></div><p>No stock adjustments found</p></div>'
  };

  constructor(
    private stockAdjustmentService: StockAdjustmentService,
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

  // ── Lookup loading ──
  private loadLookups(): void {
    this.stockAdjustmentService.getListLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.filterDateRange = d.filterDateRange ?? 7;
        this.isAdmin = d.isAdmin ?? false;
        this.warehouses = d.warehouses ?? [];
        this.warehouseOptions = this.warehouses.map((w: any) => ({ value: w.warehouseId, label: w.name }));
        this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
        if (this.defaultWarehouseId > 0) {
          this.filterWarehouseId = this.defaultWarehouseId;
        }
        this.resetFilterDefaults();
        this.searchAdjustments();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchAdjustments();
      }
    });
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    this.filterToDate = this.toISODate(now);
    this.filterFromDate = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterVoucherNo = '';
  }

  // ── Search / Filters ──
  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchAdjustments();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.filterWarehouseId = this.defaultWarehouseId;
    this.searchAdjustments();
  }

  private searchAdjustments(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterVoucherNo) params.voucherNo = this.filterVoucherNo.trim();
    if (this.filterWarehouseId > 0) params.warehouseId = this.filterWarehouseId;

    this.stockAdjustmentService.search(params).pipe(takeUntil(this.destroy$)).subscribe({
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

  // ── Actions ──
  viewAdjustment(id: number): void {
    this.router.navigate(['/app/stock-adjustment/view', id]);
  }

  editAdjustment(id: number): void {
    this.router.navigate(['/app/stock-adjustment/edit', id]);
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

  getRowById(id: number): StockAdjustmentRow | undefined {
    return this.rowData.find(r => r.stockAdjustmentId === id);
  }

  // ── Delete ──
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
    this.stockAdjustmentService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isDeleting = false;
        if (res?.success) {
          this.notify.success('Stock Adjustment deleted successfully.');
          this.closeDeleteConfirm();
          this.searchAdjustments();
        } else {
          this.notify.error(res?.message ?? 'Delete failed.');
        }
      },
      error: () => {
        this.isDeleting = false;
        this.notify.error('Failed to delete stock adjustment.');
      }
    });
  }

  // ── Export ──
  exportExcel(): void {
    this.gridApi?.exportDataAsCsv({ fileName: 'StockAdjustments.csv' });
  }

  // ── Helpers ──
  private fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private toISODate(d: Date): string {
    return d.toISOString().slice(0, 10);
  }
}
