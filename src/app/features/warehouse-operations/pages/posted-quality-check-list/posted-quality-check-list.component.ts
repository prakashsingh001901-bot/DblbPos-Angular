import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions, CellClickedEvent } from 'ag-grid-community';
import { GateEntryService } from '../../services/gate-entry.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface PostedQcRow {
  id: number;
  qualityCheckNo: string;
  gateEntryNo: string;
  status: string;
  warehouseName: string;
  productName: string;
  addedOn: string;
  quantity: number;
  lotNo: string;
  barcode: string;
  sourceType: string;
  sourceNo: string;
  bin: string;
  addedBy: string;
  isRollback: boolean;
  rollbackRemarks: string;
}

interface LookupWarehouse { warehouseId: number; name: string; }
interface LookupProduct { productId: number; productName: string; }

@Component({
  selector: 'app-posted-quality-check-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './posted-quality-check-list.component.html',
  styleUrls: ['./posted-quality-check-list.component.scss']
})
export class PostedQualityCheckListComponent implements OnInit, OnDestroy {
  // ── Data ──
  allData: PostedQcRow[] = [];
  rowData: PostedQcRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Filters ──
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterGateEntryNo = '';
  filterWarehouseId: number | null = null;
  filterProductId: number | null = null;
  filterSourceNo = '';

  // ── Lookup data ──
  warehouses: LookupWarehouse[] = [];
  products: LookupProduct[] = [];
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // ── Grid columns ──
  columnDefs: ColDef[] = [
    {
      headerName: 'QC No', field: 'qualityCheckNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Gate Entry No', field: 'gateEntryNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 90, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        const val = (params.value ?? '').toLowerCase();
        const cls = val === 'pass' ? 'active' : val === 'fail' ? 'inactive' : '';
        return `<span class="status-badge ${cls}">${params.value ?? ''}</span>`;
      },
      cellStyle: { textAlign: 'center' }
    },
    {
      headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Product', field: 'productName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 160, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Added On', field: 'addedOn', filter: 'agDateColumnFilter',
      sortable: true, minWidth: 140, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDateTime(p.value)
    },
    {
      headerName: 'Quantity', field: 'quantity', filter: 'agNumberColumnFilter',
      sortable: true, minWidth: 100, type: 'numericColumn', cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Lot No', field: 'lotNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Barcode', field: 'barcode', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 120, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Source Type', field: 'sourceType', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 120, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Source No', field: 'sourceNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Bin', field: 'bin', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 90, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Added By', field: 'addedBy', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Reverse Entry', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 4 },
      valueGetter: (params: any) => {
        const remarks = params.data?.rollbackRemarks ?? '';
        return remarks.toLowerCase().includes('reverse') ? 'Yes' : 'No';
      },
      cellRenderer: (params: any) => {
        const val = params.value;
        const cls = val === 'Yes' ? 'active' : 'inactive';
        return `<span class="status-badge ${cls}">${val}</span>`;
      },
      cellStyle: { textAlign: 'center' }
    },
    {
      headerName: 'Rollback Remarks', field: 'rollbackRemarks', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 160, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Actions', field: 'actions', sortable: false, filter: false,
      minWidth: 120, maxWidth: 130, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const disabled = params.data?.isRollback ? 'disabled' : '';
        return `<button class="action-btn rollback-btn" ${disabled} title="Rollback"><i class="bi bi-arrow-counterclockwise"></i> Rollback</button>`;
      },
      cellStyle: { display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px' }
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No posted quality check entries found</p></div>'
  };

  constructor(
    private gateEntryService: GateEntryService,
    private notify: NotificationService,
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

  onCellClicked(event: CellClickedEvent): void {
    if (event.colDef.field === 'actions' && event.data && !event.data.isRollback) {
      this.onRollback(event.data);
    }
  }

  // ── Lookup loading ──
  private loadLookups(): void {
    this.gateEntryService.getPostedQcLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.warehouses = d.warehouses ?? [];
        this.products = d.products ?? [];
        this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
        this.filterDateRange = d.filterDateRange ?? 7;
        this.isAdmin = d.isAdmin ?? false;
        this.resetFilterDefaults();
        this.searchEntries();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchEntries();
      }
    });
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    this.filterToDate = this.toISODate(now);
    this.filterFromDate = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterWarehouseId = this.defaultWarehouseId || null;
    this.filterGateEntryNo = '';
    this.filterProductId = null;
    this.filterSourceNo = '';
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
    this.searchEntries();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.searchEntries();
  }

  private searchEntries(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterGateEntryNo) params.gateEntryNo = this.filterGateEntryNo;
    if (this.filterWarehouseId) params.warehouseId = this.filterWarehouseId;
    if (this.filterProductId) params.productId = this.filterProductId;
    if (this.filterSourceNo) params.sourceNo = this.filterSourceNo;

    this.gateEntryService.searchPostedQc(params).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.allData = res?.data ?? [];
        this.rowData = [...this.allData];
        this.isLoading = false;
        if (this.allData.length === 0) {
          this.notify.info('No data found');
          this.gridApi?.showNoRowsOverlay();
        } else {
          this.gridApi?.hideOverlay();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.allData = [];
        this.rowData = [];
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  // ── Rollback ──
  async onRollback(row: PostedQcRow): Promise<void> {
    if (!row || row.isRollback) return;

    const confirmed = await this.notify.confirm(
      'Are you sure you want to rollback this quality check entry?',
      { title: 'Rollback Confirmation', confirmText: 'Rollback', type: 'danger' }
    );
    if (!confirmed) return;

    this.gateEntryService.rollbackPostedQc(row.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.notify.success(res.message || 'Rollback successful.');
          this.searchEntries();
        } else {
          this.notify.error(res?.message || 'Rollback failed.');
        }
      },
      error: () => {
        this.notify.error('An error occurred during rollback.');
      }
    });
  }

  // ── Excel Export ──
  exportExcel(): void {
    if (!this.allData.length) {
      this.notify.info('No data to export');
      return;
    }

    const headers = [
      'S.No', 'QualityCheck No', 'Gate Entry No', 'Status', 'Product Name', 'Type',
      'Added Date', 'Quantity', 'LotNo', 'Barcode', 'Source Type', 'Source No',
      'Bin', 'Added By', 'Is RollBack', 'Rollback Remarks', 'Is ReverseEntry'
    ];
    const rows = this.allData.map((item, i) => [
      i + 1,
      item.qualityCheckNo ?? '',
      item.gateEntryNo ?? '',
      item.status ?? '',
      item.productName ?? '',
      item.warehouseName ?? '',
      this.fmtDateTime(item.addedOn),
      item.quantity ?? 0,
      item.lotNo ?? '',
      item.barcode ?? '',
      item.sourceType ?? '',
      item.sourceNo ?? '',
      item.bin ?? '',
      item.addedBy ?? '',
      item.isRollback ? 'Yes' : 'No',
      item.rollbackRemarks ?? '',
      (item.rollbackRemarks ?? '').toLowerCase().includes('reverse') ? 'Yes' : 'No'
    ]);

    let csv = headers.join(',') + '\n';
    rows.forEach(row => {
      csv += row.map(v => `"${v}"`).join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'PostedQualityCheckList.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // ── Utilities ──
  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  }

  fmtDateTime(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    const date = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return `${date} ${time}`;
  }

  private toISODate(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
