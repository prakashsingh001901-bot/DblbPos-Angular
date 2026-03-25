import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SupplierPaymentService } from '../../services/supplier-payment.service';

interface AdvancePaymentView {
  paymentId: number;
  voucherNo: string;
  transDate: string;
  ledgerName: string;
  amount: number;
  status: string;
  linkedToInvoice: string;
  userId: string;
}

@Component({
  selector: 'app-supplier-advance-payment-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './supplier-advance-payment-list.component.html',
  styleUrls: ['./supplier-advance-payment-list.component.scss']
})
export class SupplierAdvancePaymentListComponent implements OnInit, OnDestroy {
  allData: AdvancePaymentView[] = [];
  rowData: AdvancePaymentView[] = [];
  activeTab: 'all' | 'approved' | 'draft' = 'all';
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Paid To', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Payment No', field: 'voucherNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewPayment(params.data.paymentId)
    },
    {
      headerName: 'Date', field: 'transDate', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 110, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'Amount', field: 'amount', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 120, type: 'numericColumn', cellRendererParams: { priority: 1 },
      cellStyle: { fontWeight: '600', color: '#dc2626' },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter', sortable: true, width: 120, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        const s = (params.value ?? '').toLowerCase();
        const cls = (s === 'posted' || s === 'approved') ? 'active' : s === 'draft' ? 'draft' : 'inactive';
        return `<span class="status-badge ${cls}">${params.value ?? 'Draft'}</span>`;
      }
    },
    {
      headerName: 'Allocation', field: 'linkedToInvoice', filter: 'agTextColumnFilter', sortable: true, width: 130, cellRendererParams: { priority: 3 },
      cellRenderer: (params: any) => {
        const v = (params.value ?? '').toLowerCase();
        let cls = 'pending';
        if (v === 'completed') cls = 'completed';
        else if (v === 'partial') cls = 'partial';
        return `<span class="allocation-badge ${cls}">${params.value ?? 'Pending'}</span>`;
      }
    },
    {
      headerName: 'User Name', field: 'userId', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 130, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Action', field: 'paymentId', filter: false, sortable: false, width: 110, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="view" title="View"><i class="bi bi-eye"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'view') this.viewPayment(params.data.paymentId);
        if (action === 'delete') this.confirmDelete(params.data.paymentId);
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-cash-stack"></i></div><p>No advance payments found</p></div>'
  };

  showDeleteConfirm = false; deleteId = 0; isDeleting = false;

  constructor(
    private paymentService: SupplierPaymentService,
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
    this.paymentService.getAdvanceList().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.allData = (res as any)?.data ?? [];
        this.applyTab();
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  viewPayment(id: number): void { this.router.navigate(['/app/purchases/advance-payments-made/view', id]); }
  confirmDelete(id: number): void {
    if (!this.permissions.require('Supplier Advance Payment', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true; this.cdr.detectChanges();
  }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.paymentService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false; this.showDeleteConfirm = false;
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

  setTab(tab: 'all' | 'approved' | 'draft'): void {
    this.activeTab = tab;
    this.applyTab();
    if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
    this.cdr.detectChanges();
  }

  applyTab(): void {
    if (this.activeTab === 'approved') {
      this.rowData = this.allData.filter(x => (x.status ?? '').toLowerCase() === 'approved' || (x.status ?? '').toLowerCase() === 'posted');
    } else if (this.activeTab === 'draft') {
      this.rowData = this.allData.filter(x => (x.status ?? '').toLowerCase() === 'draft');
    } else {
      this.rowData = [...this.allData];
    }
  }

  get tabCounts(): { all: number; approved: number; draft: number } {
    return {
      all: this.allData.length,
      approved: this.allData.filter(x => (x.status ?? '').toLowerCase() === 'approved' || (x.status ?? '').toLowerCase() === 'posted').length,
      draft: this.allData.filter(x => (x.status ?? '').toLowerCase() === 'draft').length
    };
  }
}
