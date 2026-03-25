import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';

interface SalesInvoiceView {
  salesMasterId: number;
  voucherNo: string;
  transDate: string;
  ledgerName: string;
  ledgerId: number;
  narration: string;
  warehouseName: string;
  totalQty: number;
  netTotal: number;
  grandTotal: number;
  taxAmount: number;
  discountAmount: number;
  status: string;
  approvalStatus: string;
  isApproved: boolean;
  createdDate: string;
  createdBy: string;
}

@Component({
  selector: 'app-sales-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './sales-list.component.html',
  styleUrls: ['./sales-list.component.scss']
})
export class SalesListComponent implements OnInit, OnDestroy {
  rowData: SalesInvoiceView[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Voucher No', field: 'voucherNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewInvoice(params.data.salesMasterId),
      cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Date', field: 'transDate', filter: 'agDateColumnFilter',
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
      headerName: 'Customer', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 180,
      cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 130,
      cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Total Qty', field: 'totalQty', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 100, type: 'numericColumn', cellRendererParams: { priority: 3 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Tax', field: 'taxAmount', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 100, type: 'numericColumn', cellRendererParams: { priority: 4 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Grand Total', field: 'grandTotal', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 130, type: 'numericColumn',
      cellStyle: { fontWeight: '600', color: '#1e293b' }, cellRendererParams: { priority: 1 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter',
      sortable: true, width: 120, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        const s = (params.value ?? '').toLowerCase();
        const cls = s === 'posted' ? 'active' : s === 'draft' ? 'draft' : 'inactive';
        return `<span class="status-badge ${cls}">${params.value ?? 'Draft'}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'salesMasterId', filter: false, sortable: false,
      width: 110, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="view" title="View"><i class="bi bi-eye"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'view') this.viewInvoice(params.data.salesMasterId);
        if (action === 'delete') this.confirmDelete(params.data.salesMasterId);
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
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-receipt"></i></div><p>No sales invoices found</p></div>'
  };

  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void { }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<SalesInvoiceView[]>('/SalesInvoice/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = (res as any)?.data ?? res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  viewInvoice(id: number): void {
    this.router.navigate(['/app/sales/invoice', id]);
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Sales Invoice', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true;
  }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/SalesInvoice/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }
}

