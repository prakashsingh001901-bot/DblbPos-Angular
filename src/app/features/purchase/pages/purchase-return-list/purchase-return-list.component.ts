import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { PurchaseReturnService } from '../../services/purchase-return.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface ReturnSearchRow {
  purchaseReturnMasterId: number;
  voucherNo: string;
  invoiceNo: string;
  date: string;
  ledgerName: string;
  ledgerId: number;
  warehouseName: string;
  grandTotal: number;
  totalTax: number;
  status: string;
  userId: string;
  narration: string;
}

interface FilterLookupSupplier { ledgerId: number; ledgerName: string; }
interface FilterLookupWarehouse { warehouseId: number; name: string; }

@Component({
  selector: 'app-purchase-return-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './purchase-return-list.component.html',
  styleUrls: ['./purchase-return-list.component.scss']
})
export class PurchaseReturnListComponent implements OnInit, OnDestroy {
  allData: ReturnSearchRow[] = [];
  rowData: ReturnSearchRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // Filters
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterVoucherNo = '';
  filterWarehouseId: number | null = null;
  filterLedgerId: number | null = null;

  // Lookup data for filter dropdowns
  suppliers: FilterLookupSupplier[] = [];
  warehouses: FilterLookupWarehouse[] = [];
  defaultWarehouseId = 0;
  filterDateRange = 7;

  // Delete
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // Action dropdown
  openDropdownId: number | null = null;
  dropdownPosition = { top: 0, left: 0 };

  // Grid columns
  columnDefs: ColDef[] = [
    {
      headerName: 'Supplier Name', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 160, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Voucher No', field: 'voucherNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewReturn(params.data.purchaseReturnMasterId)
    },
    {
      headerName: 'Invoice No', field: 'invoiceNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 130, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Date', field: 'date', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 110, cellRendererParams: { priority: 2 },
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
      headerName: 'Amount', field: 'grandTotal', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 120, type: 'numericColumn', cellRendererParams: { priority: 1 },
      cellStyle: { fontWeight: '600', color: '#1e293b' },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter',
      sortable: true, width: 120, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        const s = (params.value ?? '').toLowerCase();
        const cls = s === 'approved' ? 'active' : 'inactive';
        return `<span class="status-badge ${cls}">${params.value ?? ''}</span>`;
      }
    },
    {
      headerName: 'User', field: 'userId', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Action', field: 'purchaseReturnMasterId', filter: false, sortable: false,
      width: 80, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        this.toggleDropdown(params.data.purchaseReturnMasterId, params.event);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-receipt"></i></div><p>No purchase returns found</p></div>'
  };

  constructor(
    private returnService: PurchaseReturnService,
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
    this.returnService.getSearchLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.suppliers = d.suppliers ?? [];
        this.warehouses = d.warehouses ?? [];
        this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
        this.filterDateRange = d.filterDateRange ?? 7;
        this.resetFilterDefaults();
        this.searchReturns();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchReturns();
      }
    });
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    const to = this.toISODate(now);
    const from = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterFromDate = from;
    this.filterToDate = to;
    this.filterWarehouseId = this.defaultWarehouseId || null;
    this.filterLedgerId = null;
    this.filterVoucherNo = '';
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchReturns();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.searchReturns();
  }

  private searchReturns(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterWarehouseId) params.warehouseId = this.filterWarehouseId;
    if (this.filterLedgerId) params.ledgerId = this.filterLedgerId;
    if (this.filterVoucherNo) params.voucherNo = this.filterVoucherNo;

    this.returnService.search(params).pipe(takeUntil(this.destroy$)).subscribe({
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

  viewReturn(id: number): void {
    this.router.navigate(['/app/purchase/return/view', id]);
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
      const menuHeight = 160;
      const menuWidth = 200;
      let top = me.clientY;
      let left = me.clientX - menuWidth;
      if (top + menuHeight > window.innerHeight) top = window.innerHeight - menuHeight - 8;
      if (left < 8) left = 8;
      this.dropdownPosition = { top, left };
    }
    this.openDropdownId = id;
    this.cdr.detectChanges();
  }

  getRowById(id: number): ReturnSearchRow | undefined {
    return this.allData.find(x => x.purchaseReturnMasterId === id);
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Purchase Return', 'delete')) return;
    this.openDropdownId = null;
    this.deleteId = id;
    this.showDeleteConfirm = true;
  }

  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.returnService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (res.success) {
          this.notify.success('Deleted successfully');
          this.searchReturns();
        } else {
          this.notify.error(res.message ?? 'Cannot delete. Already in use.');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        this.cdr.detectChanges();
      }
    });
  }

  exportExcel(): void {
    if (!this.allData.length) {
      this.notify.info('No data to export');
      return;
    }

    const headers = ['S.No', 'Return No', 'Invoice No', 'Supplier Name', 'Warehouse', 'Date', 'Amount', 'Status'];
    const rows = this.allData.map((item, i) => [
      i + 1,
      item.voucherNo ?? '',
      item.invoiceNo ?? '',
      item.ledgerName ?? '',
      item.warehouseName ?? '',
      this.fmtDate(item.date),
      item.grandTotal ?? 0,
      item.status ?? ''
    ]);

    let csv = headers.join(',') + '\n';
    rows.forEach(row => {
      csv += row.map(v => `"${v}"`).join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'PurchaseReturnList.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  private toISODate(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
