import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridModule } from 'ag-grid-angular';
import { AllCommunityModule, ColDef, GridApi, GridReadyEvent, GridOptions, ModuleRegistry, provideGlobalGridOptions } from 'ag-grid-community';
import { MaterialRequisitionService } from '../../services/material-requisition.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';

ModuleRegistry.registerModules([AllCommunityModule]);
provideGlobalGridOptions({ theme: 'legacy' });

interface MaterialRequisitionRow {
  materialIssueMasterId: number;
  voucherNo: string;
  date: string;
  warehouseName: string;
  fromBin: string;
  toBin: string;
  status: string;
}

@Component({
  selector: 'app-material-requisition-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridModule],
  templateUrl: './material-requisition-list.component.html',
  styleUrls: ['./material-requisition-list.component.scss']
})
export class MaterialRequisitionListComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private gridApi!: GridApi;

  isLoadingPage = true;
  showFilters = false;
  rowData: MaterialRequisitionRow[] = [];

  // Lookups
  warehouses: any[] = [];
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // Filters
  filterFromDate = '';
  filterToDate = '';
  filterVoucherNo = '';
  filterWarehouseId = 0;

  // Permissions
  canAdd = false;
  canDelete = false;

  // Action dropdown
  activeRowId: number | null = null;
  dropdownStyle: { [key: string]: string } = {};

  // Delete modal
  showDeleteModal = false;
  deletingId = 0;
  isDeleting = false;

  columnDefs: ColDef[] = [
    {
      headerName: 'S.No',
      valueGetter: 'node.rowIndex + 1',
      filter: false,
      sortable: false,
      width: 70,
      cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Date',
      field: 'date',
      filter: 'agDateColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 120,
      cellRendererParams: { priority: 1 },
      valueFormatter: (p: any) => {
        if (!p.value) return '';
        const d = new Date(p.value);
        return d.toLocaleDateString('en-CA');
      },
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
      headerName: 'Voucher No',
      field: 'voucherNo',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 150,
      cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => {
        if (params.data) {
          this.router.navigate(['/app/MaterialRequisition/view', params.data.materialIssueMasterId]);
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
      minWidth: 130,
      cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'To Bin',
      field: 'toBin',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 130,
      cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Status',
      field: 'status',
      filter: 'agTextColumnFilter',
      sortable: true,
      width: 130,
      cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const val = params.value ?? '';
        let cls = 'status-draft';
        if (val === 'Completed') cls = 'status-completed';
        else if (val === 'Issued') cls = 'status-issued';
        else if (val === 'Rejected' || val === 'Cancelled') cls = 'status-rejected';
        else if (val === 'Open') cls = 'status-open';
        return `<span class="${cls}">${val}</span>`;
      }
    },
    {
      headerName: 'Action',
      field: 'materialIssueMasterId',
      filter: false,
      sortable: false,
      width: 80,
      pinned: 'right',
      cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        if (params.data) {
          this.toggleActionDropdown(params.data.materialIssueMasterId, params.event);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-box-seam"></i></div><p>No material requisitions found</p></div>'
  };

  constructor(
    private materialRequisitionService: MaterialRequisitionService,
    private notification: NotificationService,
    private permission: PermissionService,
    private gridResponsive: GridResponsiveService,
    private cdr: ChangeDetectorRef,
    private router: Router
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
    this.materialRequisitionService.getListLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            this.warehouses = res.data.warehouses || [];
            this.defaultWarehouseId = res.data.defaultWarehouseId || 0;
            this.filterDateRange = res.data.filterDateRange || 7;
            this.isAdmin = res.data.isAdmin || false;
            this.filterWarehouseId = this.defaultWarehouseId;
            this.initDateRange();
            this.loadPermissions();
            this.searchRequisitions();
          }
        },
        error: () => {
          this.notification.error('Failed to load lookups.');
          this.isLoadingPage = false;
        }
      });
  }

  private loadPermissions(): void {
    this.canAdd = this.permission.canAdd('Material Requisition');
    this.canDelete = this.permission.canDelete('Material Requisition');
  }

  private initDateRange(): void {
    const to = new Date();
    const from = new Date();
    from.setDate(from.getDate() - this.filterDateRange);
    this.filterToDate = this.toLocalDate(to);
    this.filterFromDate = this.toLocalDate(from);
  }

  private toLocalDate(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  searchRequisitions(): void {
    this.isLoadingPage = true;
    const params: any = {
      fromDate: this.filterFromDate,
      toDate: this.filterToDate
    };
    if (this.filterVoucherNo) params.voucherNo = this.filterVoucherNo;
    if (this.filterWarehouseId > 0) params.warehouseId = this.filterWarehouseId;

    this.materialRequisitionService.search(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.rowData = res?.success ? (res.data || []) : [];
          this.isLoadingPage = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load material requisitions.');
          this.rowData = [];
          this.isLoadingPage = false;
        }
      });
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  resetFilters(): void {
    this.initDateRange();
    this.filterVoucherNo = '';
    this.filterWarehouseId = this.defaultWarehouseId;
    this.searchRequisitions();
  }

  // ── Action dropdown ──
  toggleActionDropdown(id: number, event: MouseEvent): void {
    if (this.activeRowId === id) {
      this.activeRowId = null;
      this.cdr.detectChanges();
      return;
    }
    const btn = (event.target as HTMLElement).closest('.btn-icon') as HTMLElement;
    const rect = (btn ?? event.target as HTMLElement).getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow < 160) {
      this.dropdownStyle = { bottom: `${window.innerHeight - rect.top + 4}px`, left: `${rect.left - 100}px`, top: 'auto' };
    } else {
      this.dropdownStyle = { top: `${rect.bottom + 4}px`, left: `${rect.left - 100}px`, bottom: 'auto' };
    }
    this.activeRowId = id;
    this.cdr.detectChanges();
  }

  closeDropdown(): void {
    this.activeRowId = null;
  }

  getActiveRow(): MaterialRequisitionRow | undefined {
    return this.rowData.find(r => r.materialIssueMasterId === this.activeRowId);
  }

  // ── Delete ──
  confirmDelete(id: number): void {
    this.closeDropdown();
    this.deletingId = id;
    this.showDeleteModal = true;
  }

  cancelDelete(): void {
    this.showDeleteModal = false;
    this.deletingId = 0;
  }

  deleteRequisition(): void {
    if (this.deletingId <= 0) return;
    this.isDeleting = true;
    this.materialRequisitionService.delete(this.deletingId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isDeleting = false;
          this.showDeleteModal = false;
          if (res?.success) {
            this.notification.success(res.message || 'Deleted successfully.');
            this.searchRequisitions();
          } else {
            this.notification.error(res?.message || 'Failed to delete.');
          }
          this.deletingId = 0;
        },
        error: () => {
          this.isDeleting = false;
          this.showDeleteModal = false;
          this.notification.error('Failed to delete material requisition.');
          this.deletingId = 0;
        }
      });
  }
}
