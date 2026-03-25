import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { BinToBinService } from '../../services/bin-to-bin.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface BinToBinRow {
  binToBinId: number;
  voucherNo: string;
  date: string;
  warehouseName: string;
  fromBin: string;
  toBin: string;
  narration: string;
}

@Component({
  selector: 'app-bin-to-bin-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './bin-to-bin-list.component.html',
  styleUrls: ['./bin-to-bin-list.component.scss']
})
export class BinToBinListComponent implements OnInit, OnDestroy {
  rowData: BinToBinRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Filters ──
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterVoucherNo = '';
  filterWarehouseId = 0;
  filterFromBinId = 0;
  filterToBinId = 0;
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // ── Lookups ──
  warehouseOptions: { value: number; label: string }[] = [];
  binOptions: { value: number; label: string }[] = [];

  // ── Action dropdown ──
  openDropdownId: number | null = null;
  dropdownPosition = { top: 0, left: 0 };

  // ── Delete confirm ──
  showDeleteConfirm = false;
  pendingDeleteId = 0;
  isDeleting = false;

  // ── Grid config ──
  columnDefs: ColDef[] = [];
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-box-seam"></i></div><p>No bin-to-bin transfers found</p></div>'
  };

  constructor(
    private svc: BinToBinService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private notify: NotificationService,
    private gridHelper: GridResponsiveService,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.buildColumns();
    this.svc.getListLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: res => {
        if (res?.success) {
          const d = res.data;
          this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
          this.filterDateRange = d.filterDateRange ?? 7;
          this.isAdmin = d.isAdmin ?? false;
          this.warehouseOptions = (d.warehouses || []).map((w: any) => ({ value: w.warehouseId, label: w.name }));
          this.binOptions = (d.bins || []).map((b: any) => ({ value: b.binId, label: b.code }));

          this.filterWarehouseId = this.defaultWarehouseId;
          this.initDateRange();
          this.loadData();
        }
      },
      error: () => { this.isLoading = false; }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initDateRange(): void {
    const today = new Date();
    const from = new Date(today);
    from.setDate(from.getDate() - this.filterDateRange);
    this.filterToDate = this.toDateStr(today);
    this.filterFromDate = this.toDateStr(from);
  }

  private toDateStr(d: Date): string {
    return d.toISOString().substring(0, 10);
  }

  loadData(): void {
    this.isLoading = true;
    const params: any = {
      fromDate: this.filterFromDate,
      toDate: this.filterToDate,
      voucherNo: this.filterVoucherNo || '',
      warehouseId: this.filterWarehouseId || 0,
      fromBinId: this.filterFromBinId || 0,
      toBinId: this.filterToBinId || 0
    };
    this.svc.search(params).pipe(takeUntil(this.destroy$)).subscribe({
      next: res => {
        this.rowData = res?.success ? (res.data || []) : [];
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.rowData = []; this.isLoading = false; }
    });
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridHelper.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
  }

  private fmtDate(value: string): string {
    if (!value) return '';
    const d = new Date(value);
    return d.toLocaleDateString('en-CA');
  }

  buildColumns(): void {
    this.columnDefs = [
      {
        headerName: 'S.No',
        valueGetter: 'node.rowIndex + 1',
        filter: false,
        sortable: false,
        width: 70,
        cellRendererParams: { priority: 3 }
      },
      {
        headerName: 'Voucher No',
        field: 'voucherNo',
        filter: 'agTextColumnFilter',
        sortable: true,
        flex: 1,
        minWidth: 150,
        cellRendererParams: { priority: 1 },
        cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
        onCellClicked: (params: any) => this.viewTransfer(params.data.binToBinId)
      },
      {
        headerName: 'Date',
        field: 'date',
        filter: 'agDateColumnFilter',
        sortable: true,
        flex: 1,
        minWidth: 120,
        cellRendererParams: { priority: 1 },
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
        headerName: 'Warehouse',
        field: 'warehouseName',
        filter: 'agTextColumnFilter',
        sortable: true,
        flex: 1,
        minWidth: 150,
        cellRendererParams: { priority: 2 }
      },
      {
        headerName: 'From Bin',
        field: 'fromBin',
        filter: 'agTextColumnFilter',
        sortable: true,
        flex: 1,
        minWidth: 140,
        cellRendererParams: { priority: 2 }
      },
      {
        headerName: 'To Bin',
        field: 'toBin',
        filter: 'agTextColumnFilter',
        sortable: true,
        flex: 1,
        minWidth: 140,
        cellRendererParams: { priority: 2 }
      },
      {
        headerName: 'Action',
        field: 'binToBinId',
        filter: false,
        sortable: false,
        width: 80,
        pinned: 'right',
        cellRendererParams: { priority: 1 },
        cellRenderer: () => `<div class="action-btns">
          <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
        </div>`,
        onCellClicked: (params: any) => {
          this.toggleDropdown(params.data.binToBinId, params.event);
        }
      }
    ];
  }

  private toggleDropdown(id: number, event: any): void {
    if (!id) return;
    const rect = (event?.target as HTMLElement)?.closest('.btn-icon')?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom;
      this.dropdownPosition = {
        top: spaceBelow < 200 ? rect.top - 100 : rect.bottom + 4,
        left: rect.left - 140
      };
    }
    this.openDropdownId = this.openDropdownId === id ? null : id;
    this.cdr.detectChanges();
  }

  getRowById(id: number): BinToBinRow | undefined {
    return this.rowData.find(r => r.binToBinId === id);
  }

  // ── Actions ──
  viewTransfer(id: number): void {
    this.router.navigate(['/app/bintobin/view', id]);
  }

  confirmDelete(id: number): void {
    this.openDropdownId = null;
    this.pendingDeleteId = id;
    this.showDeleteConfirm = true;
  }

  closeDeleteConfirm(): void {
    this.showDeleteConfirm = false;
    this.pendingDeleteId = 0;
  }

  deleteConfirmed(): void {
    if (!this.pendingDeleteId) return;
    this.isDeleting = true;
    this.svc.delete(this.pendingDeleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: res => {
        this.isDeleting = false;
        this.closeDeleteConfirm();
        if (res?.success) {
          this.notify.success('Deleted successfully');
          this.loadData();
        } else {
          this.notify.error(res?.message || 'Failed to delete');
        }
      },
      error: () => {
        this.isDeleting = false;
        this.notify.error('An error occurred');
      }
    });
  }

  // ── Filters ──
  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onWarehouseFilterChange(): void {
    if (this.filterWarehouseId > 0) {
      this.svc.getBinsByWarehouse(this.filterWarehouseId).pipe(takeUntil(this.destroy$)).subscribe({
        next: res => {
          this.binOptions = res?.success ? (res.data || []).map((b: any) => ({ value: b.binId, label: b.code })) : [];
          this.filterFromBinId = 0;
          this.filterToBinId = 0;
        }
      });
    } else {
      this.binOptions = [];
      this.filterFromBinId = 0;
      this.filterToBinId = 0;
    }
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.loadData();
  }

  onReset(): void {
    this.filterWarehouseId = this.defaultWarehouseId;
    this.filterFromBinId = 0;
    this.filterToBinId = 0;
    this.filterVoucherNo = '';
    this.initDateRange();
    this.onWarehouseFilterChange();
    this.loadData();
  }

  exportExcel(): void {
    this.gridApi?.exportDataAsCsv({ fileName: 'BinToBin_List.csv' });
  }
}
