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

interface GateOutRow {
  id: number;
  type: string;
  invoiceNo: string;
  referenceNo: string;
  vehicleNo: string;
  gateOutDone: boolean;
  gateOutDoneDateTime: string;
  orderMasterId: number;
  warehouseId: number;
  addedBy: string;
  addedDate: string;
}

interface LookupWarehouse { warehouseId: number; name: string; }

@Component({
  selector: 'app-gate-out-manage',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './gate-out-manage.component.html',
  styleUrls: ['./gate-out-manage.component.scss']
})
export class GateOutManageComponent implements OnInit, OnDestroy {
  // ── Data ──
  allData: GateOutRow[] = [];
  rowData: GateOutRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Filters ──
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterInvoiceNo = '';
  filterWarehouseId: number | null = null;
  filterGateOutDone = 'No';

  // ── Lookup data ──
  warehouses: LookupWarehouse[] = [];
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  gateOutDoneOptions = [
    { text: 'All', value: '' },
    { text: 'Yes', value: 'Yes' },
    { text: 'No', value: 'No' }
  ];

  // ── Grid columns ──
  columnDefs: ColDef[] = [
    {
      headerName: 'Type', field: 'type', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 100, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Invoice No', field: 'invoiceNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 140, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Reference No', field: 'referenceNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 200, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const val = params.value ?? '';
        return `<div style="white-space: normal; line-height: 1.4;">${val.replace(/\r?\n/g, '<br />')}</div>`;
      },
      autoHeight: true
    },
    {
      headerName: 'Vehicle No', field: 'vehicleNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 150, cellRendererParams: { priority: 1 },
      editable: (params: any) => !params.data?.gateOutDone,
      cellEditor: 'agTextCellEditor',
      cellClass: (params: any) => params.data?.gateOutDone ? '' : 'editable-cell'
    },
    {
      headerName: 'GateOut Done', field: 'gateOutDone', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        const val = params.value;
        const cls = val ? 'active' : 'inactive';
        const label = val ? 'Yes' : 'No';
        return `<span class="status-badge ${cls}">${label}</span>`;
      },
      cellStyle: { textAlign: 'center' }
    },
    {
      headerName: 'Actions', field: 'actions', sortable: false, filter: false,
      minWidth: 120, maxWidth: 140, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        if (params.data?.gateOutDone) return '';
        return `<button class="action-btn post-btn" title="Post"><i class="bi bi-check-lg"></i> Post</button>`;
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
    stopEditingWhenCellsLoseFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No gate out entries found</p></div>'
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
    if (event.colDef.field !== 'actions' || !event.data) return;

    const target = event.event?.target as HTMLElement;
    const btn = target?.closest('button');
    if (!btn || !btn.classList.contains('post-btn')) return;

    if (!event.data.gateOutDone) {
      this.onPost(event.data);
    }
  }

  // ── Lookup loading ──
  private loadLookups(): void {
    this.gateEntryService.getGateOutLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.warehouses = d.warehouses ?? [];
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
    this.filterInvoiceNo = '';
    this.filterGateOutDone = 'No';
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
    if (this.filterInvoiceNo) params.invoiceNo = this.filterInvoiceNo;
    if (this.filterWarehouseId) params.warehouseId = this.filterWarehouseId;
    params.gateOutDone = this.filterGateOutDone || '';

    this.gateEntryService.searchGateOut(params).pipe(takeUntil(this.destroy$)).subscribe({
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

  // ── Post (Mark as GateOut Done) ──
  async onPost(row: GateOutRow): Promise<void> {
    if (!row || row.gateOutDone) return;

    const confirmed = await this.notify.confirm(
      'Are you sure you want to post this gate out entry?',
      { title: 'Gate Out', confirmText: 'Yes, Post', cancelText: 'Cancel', type: 'warning' }
    );
    if (!confirmed) return;

    this.gateEntryService.postGateOut({
      id: row.id,
      invoiceNo: row.invoiceNo,
      type: row.type,
      vehicleNo: row.vehicleNo
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.notify.success(res.message || 'GateOut Posted');
          this.searchEntries();
        } else {
          this.notify.error(res?.message || 'Failed to post gate out entry.');
        }
      },
      error: () => {
        this.notify.error('An error occurred while posting gate out entry.');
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
      'S.No', 'Type', 'Invoice No', 'Reference No', 'Vehicle No', 'GateOut Done', 'Added By', 'Added Date'
    ];
    const rows = this.allData.map((item, i) => [
      i + 1,
      item.type ?? '',
      item.invoiceNo ?? '',
      (item.referenceNo ?? '').replace(/\r?\n/g, ' | '),
      item.vehicleNo ?? '',
      item.gateOutDone ? 'Yes' : 'No',
      item.addedBy ?? '',
      this.fmtDateTime(item.addedDate)
    ]);

    let csv = headers.join(',') + '\n';
    rows.forEach(row => {
      csv += row.map(v => `"${v}"`).join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'GateOutEntries.csv';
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
