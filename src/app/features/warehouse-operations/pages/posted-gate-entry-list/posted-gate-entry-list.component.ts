import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { GateEntryService } from '../../services/gate-entry.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface PostedGateEntryRow {
  id: number;
  gateEntryNo: string;
  sourceType: string;
  sourceNo: string;
  partyType: string;
  partyCode: number;
  partyName: string;
  billNo: string;
  billDate: string;
  llrrNo: string;
  llrrDate: string;
  vehicleNo: string;
  totalQuantity: number;
  totalValue: number;
  passLotNo: string;
  failLotNo: string;
  passQuantity: number;
  failQuantity: number;
  isClosed: boolean;
  driverName: string;
  driverPhoneNo: string;
  addedBy: string;
  addedDate: string;
}

interface LookupWarehouse { warehouseId: number; name: string; }
interface SourceNoItem { text: string; value: string; }

@Component({
  selector: 'app-posted-gate-entry-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './posted-gate-entry-list.component.html',
  styleUrls: ['./posted-gate-entry-list.component.scss']
})
export class PostedGateEntryListComponent implements OnInit, OnDestroy {
  // ── Data ──
  allData: PostedGateEntryRow[] = [];
  rowData: PostedGateEntryRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Filters ──
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterGateEntryNo = '';
  filterWarehouseId: number | null = null;
  filterSourceType: string | null = null;
  filterSourceNo: string | null = null;

  // ── Lookup data ──
  warehouses: LookupWarehouse[] = [];
  sourceTypeOptions = [
    { text: 'Purchase Order', value: 'Purchase Order' },
    { text: 'Transfer', value: 'Transfer' },
    { text: 'Others', value: 'Others' }
  ];
  sourceNoOptions: SourceNoItem[] = [];
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // ── Edit Modal ──
  showEditModal = false;
  isEditLoading = false;
  isSaving = false;
  editModel: any = {};
  editGateEntryNo = '';
  editIsClosed = false;

  columnDefs: ColDef[] = [
    {
      headerName: 'Gate Entry No', field: 'gateEntryNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const val = params.value ?? '';
        const isClosed = params.data?.isClosed;
        return isClosed
          ? `<span class="cell-no-link">${val}</span>`
          : `<a class="cell-link" style="font-weight:600;">${val}</a>`;
      },
      onCellClicked: (params: any) => {
        if (params.data && !params.data.isClosed) this.openEditModal(params.data.id);
      }
    },
    {
      headerName: 'Source Type', field: 'sourceType', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 120, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Source No', field: 'sourceNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Party Type', field: 'partyType', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Party Name', field: 'partyName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Bill No', field: 'billNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Bill Date', field: 'billDate', filter: 'agDateColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 3 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'LLRR No', field: 'llrrNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'LLRR Date', field: 'llrrDate', filter: 'agDateColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 4 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'Vehicle No', field: 'vehicleNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Quantity', field: 'totalQuantity', filter: 'agNumberColumnFilter',
      sortable: true, minWidth: 100, type: 'numericColumn', cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Value', field: 'totalValue', filter: 'agNumberColumnFilter',
      sortable: true, minWidth: 100, type: 'numericColumn', cellRendererParams: { priority: 2 },
      cellStyle: { fontWeight: '600', color: '#1e293b' },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Pass Lot No', field: 'passLotNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Fail Lot No', field: 'failLotNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Pass Qty', field: 'passQuantity', filter: 'agNumberColumnFilter',
      sortable: true, minWidth: 90, type: 'numericColumn', cellRendererParams: { priority: 3 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Fail Qty', field: 'failQuantity', filter: 'agNumberColumnFilter',
      sortable: true, minWidth: 90, type: 'numericColumn', cellRendererParams: { priority: 3 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Closed', field: 'isClosed', filter: 'agTextColumnFilter',
      sortable: true, width: 90, cellRendererParams: { priority: 3 },
      cellRenderer: (params: any) => {
        const val = params.value;
        const cls = val ? 'active' : 'inactive';
        const label = val ? 'Yes' : 'No';
        return `<span class="status-badge ${cls}">${label}</span>`;
      },
      cellStyle: { textAlign: 'center' }
    },
    {
      headerName: 'Driver', field: 'driverName', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Driver Phone', field: 'driverPhoneNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 120, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Added By', field: 'addedBy', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Added Date', field: 'addedDate', filter: 'agDateColumnFilter',
      sortable: true, minWidth: 140, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDateTime(p.value)
    },
    {
      headerName: 'Action',
      sortable: false,
      filter: false,
      width: 100,
      pinned: 'right',
      cellRenderer: (params: any) => {
        if (params.data && !params.data.isClosed) {
          return `<button class="btn-icon btn-edit" title="Edit"><i class="bi bi-pencil"></i></button>`;
        }
        return '';
      },
      onCellClicked: (params: any) => {
        if (params.data && !params.data.isClosed && params.event.target.closest('.btn-edit')) {
          this.openEditModal(params.data.id);
        }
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No posted gate entries found</p></div>'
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

  // ── Lookup loading ──
  private loadLookups(): void {
    this.gateEntryService.getPostedLookups().pipe(takeUntil(this.destroy$)).subscribe({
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
    this.filterGateEntryNo = '';
    this.filterSourceType = null;
    this.filterSourceNo = null;
    this.sourceNoOptions = [];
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

  onSourceTypeChange(): void {
    this.filterSourceNo = null;
    this.sourceNoOptions = [];
    if (!this.filterSourceType) return;

    this.gateEntryService.getDistinctSourceNo(this.filterSourceType)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.sourceNoOptions = res?.data ?? [];
          this.cdr.detectChanges();
        },
        error: () => {
          this.sourceNoOptions = [];
        }
      });
  }

  private searchEntries(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterGateEntryNo) params.gateEntryNo = this.filterGateEntryNo;
    if (this.filterWarehouseId) params.warehouseId = this.filterWarehouseId;
    if (this.filterSourceType) params.sourceType = this.filterSourceType;
    if (this.filterSourceNo) params.sourceNo = this.filterSourceNo;

    this.gateEntryService.searchPosted(params).pipe(takeUntil(this.destroy$)).subscribe({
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

  // ── Excel Export ──
  exportExcel(): void {
    if (!this.allData.length) {
      this.notify.info('No data to export');
      return;
    }

    const headers = [
      'S.No', 'Gate Entry No', 'Source Type', 'Source No', 'Party Type', 'Party Name',
      'Bill No', 'Bill Date', 'LLRR No', 'LLRR Date', 'Vehicle No',
      'Quantity', 'Value', 'Pass Lot No', 'Fail Lot No', 'Pass Qty', 'Fail Qty',
      'Closed', 'Driver', 'Driver Phone', 'Added By', 'Added Date'
    ];
    const rows = this.allData.map((item, i) => [
      i + 1,
      item.gateEntryNo ?? '',
      item.sourceType ?? '',
      item.sourceNo ?? '',
      item.partyType ?? '',
      item.partyName ?? '',
      item.billNo ?? '',
      this.fmtDate(item.billDate),
      item.llrrNo ?? '',
      this.fmtDate(item.llrrDate),
      item.vehicleNo ?? '',
      item.totalQuantity ?? 0,
      item.totalValue ?? 0,
      item.passLotNo ?? '',
      item.failLotNo ?? '',
      item.passQuantity ?? 0,
      item.failQuantity ?? 0,
      item.isClosed ? 'Yes' : 'No',
      item.driverName ?? '',
      item.driverPhoneNo ?? '',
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
    link.download = 'PostedGateEntryList.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // ── Utilities ──
  openEditModal(id: number): void {
    this.isEditLoading = true;
    this.showEditModal = true;
    this.editModel = { id };

    this.gateEntryService.getGateEntryById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.editModel = res.data;
          this.editGateEntryNo = res.data.gateEntryNo;
          this.editIsClosed = res.data.isClosed;
        } else {
          this.notify.error(res?.message || 'Failed to load gate entry details');
          this.closeEditModal();
        }
        this.isEditLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Error fetching gate entry details');
        this.closeEditModal();
        this.isEditLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  closeEditModal(): void {
    this.showEditModal = false;
    this.editModel = {};
    this.editGateEntryNo = '';
    this.editIsClosed = false;
    this.isSaving = false;
  }

  saveGateEntry(): void {
    if (!this.editModel.id) return;
    if (!this.editModel.billNo || !this.editModel.billDate || !this.editModel.vehicleNo || 
        this.editModel.totalQuantity == null || this.editModel.totalQuantity < 0 || 
        this.editModel.totalValue == null || this.editModel.totalValue < 0) {
      this.notify.error('Please fill all required fields (Quantity and Value must be 0 or greater)');
      return;
    }

    this.isSaving = true;
    const saveModel = {
      billNo: this.editModel.billNo,
      billDate: this.editModel.billDate,
      llrrNo: this.editModel.llrrNo,
      llrrDate: this.editModel.llrrDate,
      vehicleNo: this.editModel.vehicleNo,
      totalQuantity: +this.editModel.totalQuantity,
      totalValue: +this.editModel.totalValue,
      driverName: this.editModel.driverName,
      driverPhoneNo: this.editModel.driverPhoneNo,
      nameOfTransporter: this.editModel.nameOfTransporter
    };

    this.gateEntryService.updateGateEntry(this.editModel.id, saveModel).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message || 'Gate entry updated successfully');
          this.closeEditModal();
          this.searchEntries();
        } else {
          this.notify.error(res?.message || 'Failed to update gate entry');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSaving = false;
        this.notify.error('Error updating gate entry');
        this.cdr.detectChanges();
      }
    });
  }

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
