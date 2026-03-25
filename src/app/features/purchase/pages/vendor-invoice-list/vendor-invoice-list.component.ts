import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { PurchaseInvoiceService } from '../../services/purchase-invoice.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

/**
 * Vendor Purchase Invoice List — matches Blazor PurchaseInvoiceListASN.razor
 *
 * Vendor portal page showing purchase invoices.
 * Three tabs: All / Approved / Draft
 * Filters: From Date, To Date, Invoice No, Warehouse (disabled for non-admin), Supplier
 * Grid columns: Supplier Name, Voucher No (link), Order No, Warehouse, Date, Reference,
 *   Taxable Total, Tax Amount, TDS Amount, Total Amount, Paid Amount, Status badge, User, Action
 */

interface InvoiceRow {
  purchaseMasterId: number;
  voucherNo: string;
  purchaseOrderNo: string;
  date: string;
  ledgerName: string;
  ledgerId: number;
  warehouseName: string;
  warehouseId: number;
  reference: string;
  totalAmount: number;
  totalTax: number;
  totalTdsAmount: number;
  grandTotal: number;
  payAmount: number;
  paymentStatus: string;
  returnStatus: string;
  userId: string;
}

interface FilterLookupSupplier { ledgerId: number; ledgerName: string; }
interface FilterLookupWarehouse { warehouseId: number; name: string; }

@Component({
  selector: 'app-vendor-invoice-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './vendor-invoice-list.component.html',
  styleUrls: ['./vendor-invoice-list.component.scss']
})
export class VendorInvoiceListComponent implements OnInit, OnDestroy {
  allData: InvoiceRow[] = [];
  rowData: InvoiceRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // Tabs — matches Blazor RadzenTabs (All / Approved / Draft)
  activeTab: 'all' | 'approved' | 'draft' = 'all';

  // Filters
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterVoucherNo = '';
  filterWarehouseId: number | null = null;
  filterLedgerId: number | null = null;

  // Lookups
  suppliers: FilterLookupSupplier[] = [];
  warehouses: FilterLookupWarehouse[] = [];
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // Action dropdown
  openDropdownId: number | null = null;
  dropdownPosition = { top: 0, left: 0 };

  columnDefs: ColDef[] = [
    {
      headerName: 'Supplier Name', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 160, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Voucher No', field: 'voucherNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewInvoice(params.data.purchaseMasterId)
    },
    {
      headerName: 'Order No', field: 'purchaseOrderNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 3 }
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
      headerName: 'Reference', field: 'reference', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 100, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Taxable Total', field: 'totalAmount', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 110, type: 'numericColumn', cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Tax Amount', field: 'totalTax', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 100, type: 'numericColumn', cellRendererParams: { priority: 3 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'TDS Amount', field: 'totalTdsAmount', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 100, type: 'numericColumn', cellRendererParams: { priority: 4 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Total Amount', field: 'grandTotal', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 120, type: 'numericColumn', cellRendererParams: { priority: 1 },
      cellStyle: { fontWeight: '600', color: '#1e293b' },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Paid Amount', field: 'payAmount', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 110, type: 'numericColumn', cellRendererParams: { priority: 3 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Status', field: 'paymentStatus', filter: 'agTextColumnFilter',
      sortable: true, width: 120, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        const s = (params.value ?? '').toLowerCase();
        const cls = s === 'approved' ? 'active' : 'draft';
        return `<span class="status-badge ${cls}">${params.value ?? 'Draft'}</span>`;
      }
    },
    {
      headerName: 'User', field: 'userId', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Action', field: 'purchaseMasterId', filter: false, sortable: false,
      width: 80, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        this.toggleDropdown(params.data.purchaseMasterId, params.event);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-receipt"></i></div><p>No purchase invoices found</p></div>'
  };

  constructor(
    private purchaseService: PurchaseInvoiceService,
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

  // ── Lookups — matches Blazor OnInitializedAsync ──
  private loadLookups(): void {
    this.purchaseService.vendorSearchLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.suppliers = d.suppliers ?? [];
        this.warehouses = d.warehouses ?? [];
        this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
        this.filterDateRange = d.filterDateRange ?? 7;
        this.isAdmin = d.isAdmin ?? false;
        this.resetFilterDefaults();
        this.searchInvoices();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchInvoices();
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

  // ── Search / Filters ──
  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchInvoices();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.searchInvoices();
  }

  private searchInvoices(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterWarehouseId) params.warehouseId = this.filterWarehouseId;
    if (this.filterLedgerId) params.ledgerId = this.filterLedgerId;
    if (this.filterVoucherNo) params.voucherNo = this.filterVoucherNo;

    this.purchaseService.vendorSearch(params).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.allData = res?.data ?? [];
        this.applyTab();
        this.isLoading = false;
        if (this.allData.length === 0) {
          this.notify.info('No data found');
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

  // ── Tabs — matches Blazor RadzenTabs (All / Approved / Draft) ──
  setTab(tab: 'all' | 'approved' | 'draft'): void {
    this.activeTab = tab;
    this.applyTab();
  }

  private applyTab(): void {
    if (this.activeTab === 'approved') {
      this.rowData = this.allData.filter(x => x.paymentStatus === 'Approved');
    } else if (this.activeTab === 'draft') {
      this.rowData = this.allData.filter(x => x.paymentStatus === 'Draft');
    } else {
      this.rowData = [...this.allData];
    }
    if (this.rowData.length === 0) {
      this.gridApi?.showNoRowsOverlay();
    } else {
      this.gridApi?.hideOverlay();
    }
  }

  get tabCounts() {
    return {
      all: this.allData.length,
      approved: this.allData.filter(x => x.paymentStatus === 'Approved').length,
      draft: this.allData.filter(x => x.paymentStatus === 'Draft').length
    };
  }

  // ── Actions ──
  viewInvoice(id: number): void {
    this.router.navigate(['/app/vendor/purchase/invoice/view', id]);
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

  getRowById(id: number): InvoiceRow | undefined {
    return this.allData.find(x => x.purchaseMasterId === id);
  }

  // ── Excel Export — matches Blazor GenerateExcel ──
  exportExcel(): void {
    if (!this.allData.length) {
      this.notify.info('No data to export');
      return;
    }

    const headers = ['S.No', 'Invoice No', 'Supplier Name', 'Warehouse', 'Date', 'Reference', 'Amount', 'Status', 'Return Status'];
    const rows = this.allData.map((item, i) => [
      i + 1,
      item.voucherNo ?? '',
      item.ledgerName ?? '',
      item.warehouseName ?? '',
      this.fmtDate(item.date),
      item.reference ?? '',
      item.grandTotal ?? 0,
      item.paymentStatus ?? '',
      item.returnStatus ?? ''
    ]);

    let csv = headers.join(',') + '\n';
    rows.forEach(row => {
      csv += row.map(v => `"${v}"`).join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'VendorPurchaseInvoiceList.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // ── Utilities ──
  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  private toISODate(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
