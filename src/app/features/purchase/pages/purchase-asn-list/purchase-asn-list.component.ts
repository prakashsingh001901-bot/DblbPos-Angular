import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

/**
 * Purchase ASN List — matches Blazor PurchaseASNList.razor
 *
 * Vendor portal page listing all Purchase ASNs.
 * Filters: From Date, To Date, Order No, Warehouse (admin-only), Supplier
 * Grid columns: ASN No (link), PO No, Supplier, Warehouse, Date, Status, Action
 * Change Status modal with current/new status + comments
 */

interface AsnRow {
  purchaseAsnId: number;
  voucherNo: string;
  purchaseOrderNo: string;
  date: string;
  ledgerName: string;
  ledgerId: number;
  warehouseName: string;
  warehouseId: number;
  reference: string;
  grandTotal: number;
  status: string;
}

interface StatusOption { statusId: number; statusName: string; purchaseMandatory: boolean | null; ledgerId: number; }
interface FilterLookupSupplier { ledgerId: number; ledgerName: string; }
interface FilterLookupWarehouse { warehouseId: number; name: string; }

@Component({
  selector: 'app-purchase-asn-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './purchase-asn-list.component.html',
  styleUrls: ['./purchase-asn-list.component.scss']
})
export class PurchaseAsnListComponent implements OnInit, OnDestroy {
  allData: AsnRow[] = [];
  rowData: AsnRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterVoucherNo = '';
  filterWarehouseId: number | null = null;
  filterLedgerId: number | null = null;

  suppliers: FilterLookupSupplier[] = [];
  warehouses: FilterLookupWarehouse[] = [];
  allStatuses: StatusOption[] = [];
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  openDropdownId: number | null = null;
  dropdownPosition = { top: 0, left: 0 };

  // Status change modal
  showStatusModal = false;
  statusSaving = false;
  statusItem: AsnRow | null = null;
  statusCurrentName = '';
  statusNextId = 0;
  statusComments = '';
  availableStatuses: StatusOption[] = [];

  columnDefs: ColDef[] = [
    {
      headerName: 'ASN No', field: 'voucherNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewAsn(params.data.purchaseAsnId)
    },
    {
      headerName: 'PO No', field: 'purchaseOrderNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 130, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Supplier Name', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 160, cellRendererParams: { priority: 1 }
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
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter',
      sortable: true, width: 140, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        const s = (params.value ?? '').toLowerCase();
        let cls = 'muted';
        if (s === 'draft') cls = 'warning';
        else if (s === 'submitted') cls = 'muted';
        else if (s) cls = 'active';
        return `<span class="status-badge ${cls}">${params.value ?? ''}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'purchaseAsnId', filter: false, sortable: false,
      width: 80, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        this.toggleDropdown(params.data.purchaseAsnId, params.event);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-receipt"></i></div><p>No purchase ASNs found</p></div>'
  };

  constructor(
    private orderService: PurchaseOrderService,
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
    this.orderService.vendorAsnSearchLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.suppliers = d.suppliers ?? [];
        this.warehouses = d.warehouses ?? [];
        this.allStatuses = d.statuses ?? [];
        this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
        this.filterDateRange = d.filterDateRange ?? 7;
        this.isAdmin = d.isAdmin ?? false;
        this.resetFilterDefaults();
        this.searchAsns();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchAsns();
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
    this.searchAsns();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.searchAsns();
  }

  private searchAsns(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterWarehouseId) params.warehouseId = this.filterWarehouseId;
    if (this.filterLedgerId) params.ledgerId = this.filterLedgerId;
    if (this.filterVoucherNo) params.voucherNo = this.filterVoucherNo;

    this.orderService.vendorAsnSearch(params).pipe(takeUntil(this.destroy$)).subscribe({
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

  viewAsn(id: number): void {
    this.router.navigate(['/app/purchase/asn/view', id]);
  }

  editAsn(id: number): void {
    this.router.navigate(['/app/purchase/asn/edit', id]);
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
      const menuHeight = 120;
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

  getRowById(id: number): AsnRow | undefined {
    return this.allData.find(x => x.purchaseAsnId === id);
  }

  // ── Status Change Modal ──

  openStatusModal(item: AsnRow): void {
    this.openDropdownId = null;
    this.statusItem = item;
    this.statusCurrentName = item.status ?? '';
    this.statusNextId = 0;
    this.statusComments = '';

    const currentStatus = this.allStatuses.find(
      s => s.statusName?.toLowerCase() === item.status?.toLowerCase()
    );
    if (!currentStatus) {
      this.notify.error('Unable to determine current status');
      return;
    }

    if (currentStatus.statusName === 'Draft') {
      this.availableStatuses = this.allStatuses.filter(s => s.statusId === 2);
    } else {
      this.availableStatuses = this.allStatuses.filter(
        s => s.purchaseMandatory === false && s.ledgerId === item.ledgerId
      );
    }

    this.showStatusModal = true;
    this.cdr.detectChanges();
  }

  closeStatusModal(): void {
    this.showStatusModal = false;
    this.statusItem = null;
    this.statusCurrentName = '';
    this.statusNextId = 0;
    this.statusComments = '';
    this.availableStatuses = [];
  }

  submitStatusChange(): void {
    if (!this.statusItem || this.statusNextId <= 0) {
      this.notify.error('Select Next Status');
      return;
    }

    const selected = this.availableStatuses.find(s => s.statusId === this.statusNextId);
    if (!selected) {
      this.notify.error('Select Next Status');
      return;
    }

    this.statusSaving = true;
    this.orderService.vendorAsnUpdateStatus({
      purchaseAsnId: this.statusItem.purchaseAsnId,
      nextStatusId: this.statusNextId,
      nextStatusName: selected.statusName,
      comments: this.statusComments
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.statusSaving = false;
        if (res?.success) {
          this.notify.success('Status Updated');
          this.closeStatusModal();
          this.searchAsns();
        } else {
          this.notify.error(res?.message ?? 'Failed to update status');
        }
      },
      error: (err: any) => {
        this.statusSaving = false;
        this.notify.error(err?.error?.message ?? 'Failed to update status');
      }
    });
  }

  // ── Excel Export ──

  exportExcel(): void {
    if (!this.allData.length) {
      this.notify.info('No data to export');
      return;
    }

    const headers = ['S.No', 'ASN No', 'Supplier Name', 'Warehouse', 'Date', 'Reference', 'Amount', 'Status'];
    const rows = this.allData.map((item, i) => [
      i + 1,
      item.voucherNo ?? '',
      item.ledgerName ?? '',
      item.warehouseName ?? '',
      this.fmtDate(item.date),
      item.reference ?? '',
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
    link.download = 'PurchaseASNList.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  private fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private toISODate(d: Date): string {
    return d.toISOString().slice(0, 10);
  }
}
