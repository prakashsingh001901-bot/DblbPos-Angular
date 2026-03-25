import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { BankTransactionService } from '../../services/bank-transaction.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';

interface BankTransactionView {
  bankTransactionId: number;
  voucherNo: string;
  date: string;
  fromAccount: string;
  toAccount: string;
  amount: number;
  narration: string;
  status: string;
  userId: string;
}

@Component({
  selector: 'app-bank-transaction-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './bank-transaction-list.component.html',
  styleUrls: ['./bank-transaction-list.component.scss']
})
export class BankTransactionListComponent implements OnInit, OnDestroy {
  allData: BankTransactionView[] = [];
  rowData: BankTransactionView[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Voucher No', field: 'voucherNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.editTransaction(params.data.bankTransactionId)
    },
    {
      headerName: 'Date', field: 'date', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 110, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'From Account', field: 'fromAccount', filter: 'agTextColumnFilter',
      sortable: true, flex: 1.5, minWidth: 160, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'To Account', field: 'toAccount', filter: 'agTextColumnFilter',
      sortable: true, flex: 1.5, minWidth: 160, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Amount', field: 'amount', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 120, type: 'numericColumn', cellRendererParams: { priority: 1 },
      cellStyle: { fontWeight: '600' },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Action', field: 'bankTransactionId', filter: false, sortable: false, width: 120, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const div = document.createElement('div');
        div.className = 'action-btns';
        div.innerHTML = `
          <button class="btn-icon edit" title="Edit"><i class="bi bi-pencil-square"></i></button>
          <button class="btn-icon delete" title="Delete"><i class="bi bi-trash3"></i></button>`;
        div.querySelector('.edit')!.addEventListener('click', (e: Event) => {
          e.stopPropagation();
          this.editTransaction(params.data.bankTransactionId);
        });
        div.querySelector('.delete')!.addEventListener('click', (e: Event) => {
          e.stopPropagation();
          this.confirmDelete(params.data.bankTransactionId);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-bank"></i></div><p>No bank transactions found</p></div>'
  };

  showDeleteConfirm = false; deleteId = 0; isDeleting = false;

  constructor(
    private btService: BankTransactionService,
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
    this.btService.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.allData = (res as any)?.data ?? [];
        this.rowData = [...this.allData];
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  editTransaction(id: number): void { this.router.navigate(['/app/bank/transaction/edit', id]); }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Bank Transaction', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.btService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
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
}
