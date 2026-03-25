import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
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
 * Purchase ASN History — matches Blazor PurchaseASNHistoryList.razor
 *
 * Read-only list of ASNs with a History Modal that shows status-change records.
 * Filters: From Date, To Date, Order No, Warehouse (admin-only), Supplier
 * Grid columns: S.No, ASN No (clickable→history modal), PO No, Supplier, Warehouse, Date, Status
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

interface HistoryRecord {
  id: number;
  statusName: string;
  addedBy: string;
  addedDate: string;
  comments: string;
}

interface FilterLookupSupplier { ledgerId: number; ledgerName: string; }
interface FilterLookupWarehouse { warehouseId: number; name: string; }

@Component({
  selector: 'app-purchase-asn-history',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './purchase-asn-history.component.html',
  styleUrls: ['./purchase-asn-history.component.scss']
})
export class PurchaseAsnHistoryComponent implements OnInit, OnDestroy {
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
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // History modal
  showHistoryModal = false;
  historyLoading = false;
  historyAsnNo = '';
  historyList: HistoryRecord[] = [];

  columnDefs: ColDef[] = [
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1',
      filter: false, sortable: false, width: 70, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'ASN No', field: 'voucherNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openHistoryModal(params.data)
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-receipt"></i></div><p>No ASN history found</p></div>'
  };

  constructor(
    private orderService: PurchaseOrderService,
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

  private loadLookups(): void {
    this.orderService.vendorAsnSearchLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.suppliers = d.suppliers ?? [];
        this.warehouses = d.warehouses ?? [];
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

  // ── History Modal ──

  openHistoryModal(item: AsnRow): void {
    this.historyAsnNo = item.voucherNo ?? '';
    this.historyList = [];
    this.historyLoading = true;
    this.showHistoryModal = true;
    this.cdr.detectChanges();

    this.orderService.vendorAsnHistory(item.purchaseAsnId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.historyList = res?.data ?? [];
        this.historyLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.historyList = [];
        this.historyLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  closeHistoryModal(): void {
    this.showHistoryModal = false;
    this.historyList = [];
    this.historyAsnNo = '';
  }

  exportExcel(): void {
    this.gridApi?.exportDataAsCsv({ fileName: 'PurchaseASNHistory.csv' });
  }

  // ── Helpers ──

  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  }

  fmtDateTime(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
  }

  private toISODate(d: Date): string {
    return d.toISOString().substring(0, 10);
  }
}
