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

interface PaymentVoucherView {
  paymentMasterId: number;
  voucherNo: string;
  date: string;
  ledgerName: string;
  amount: number;
  status: string;
  userId: string;
}

@Component({
  selector: 'app-payment-voucher-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './payment-voucher-list.component.html',
  styleUrls: ['./payment-voucher-list.component.scss']
})
export class PaymentVoucherListComponent implements OnInit, OnDestroy {
  allData: PaymentVoucherView[] = [];
  rowData: PaymentVoucherView[] = [];
  activeTab: 'all' | 'approved' | 'draft' = 'all';
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Voucher No', field: 'voucherNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewVoucher(params.data.paymentMasterId)
    },
    {
      headerName: 'Date', field: 'date', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 110, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'Paid From', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 160, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Amount', field: 'amount', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 120, type: 'numericColumn', cellRendererParams: { priority: 1 },
      cellStyle: { fontWeight: '600' },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter', sortable: true, width: 120, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        const s = (params.value ?? '').toLowerCase();
        const cls = s === 'approved' ? 'active' : s === 'draft' ? 'draft' : 'inactive';
        return `<span class="status-badge ${cls}">${params.value ?? 'Draft'}</span>`;
      }
    },
    { headerName: 'User', field: 'userId', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 3 } },
    {
      headerName: 'Action', field: 'paymentMasterId', filter: false, sortable: false, width: 140, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const div = document.createElement('div');
        div.className = 'action-btns';
        div.innerHTML = `
          <button class="btn-icon view" title="View"><i class="bi bi-eye"></i></button>
          <button class="btn-icon edit" title="Edit"><i class="bi bi-pencil-square"></i></button>
          <button class="btn-icon delete" title="Delete"><i class="bi bi-trash3"></i></button>`;
        div.querySelector('.view')!.addEventListener('click', (e: Event) => {
          e.stopPropagation();
          this.viewVoucher(params.data.paymentMasterId);
        });
        div.querySelector('.edit')!.addEventListener('click', (e: Event) => {
          e.stopPropagation();
          this.editVoucher(params.data.paymentMasterId);
        });
        div.querySelector('.delete')!.addEventListener('click', (e: Event) => {
          e.stopPropagation();
          this.confirmDelete(params.data.paymentMasterId);
        });
        return div;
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-cash-stack"></i></div><p>No payment vouchers found</p></div>'
  };

  showDeleteConfirm = false; deleteId = 0; isDeleting = false;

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
    this.api.get<any>('/PaymentVoucher/list').pipe(takeUntil(this.destroy$)).subscribe({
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

  viewVoucher(id: number): void { this.router.navigate(['/app/account/payment-voucher/view', id]); }
  editVoucher(id: number): void { this.router.navigate(['/app/account/payment-voucher/edit', id]); }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Payment Voucher', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/PaymentVoucher/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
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
      this.rowData = this.allData.filter(x => (x.status ?? '').toLowerCase() === 'approved');
    } else if (this.activeTab === 'draft') {
      this.rowData = this.allData.filter(x => (x.status ?? '').toLowerCase() === 'draft');
    } else {
      this.rowData = [...this.allData];
    }
  }

  get tabCounts(): { all: number; approved: number; draft: number } {
    return {
      all: this.allData.length,
      approved: this.allData.filter(x => (x.status ?? '').toLowerCase() === 'approved').length,
      draft: this.allData.filter(x => (x.status ?? '').toLowerCase() === 'draft').length
    };
  }
}
