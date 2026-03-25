import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import {
  SalaryVoucherService,
  SalaryVoucherListItem
} from '../../services/salary-voucher.service';
import { NotificationService } from '@core/services/notification.service';

@Component({
  selector: 'app-salary-voucher-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './salary-voucher-list.component.html',
  styleUrls: ['./salary-voucher-list.component.scss']
})
export class SalaryVoucherListComponent implements OnInit, OnDestroy {
  rowData: SalaryVoucherListItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Voucher No',
      field: 'voucherNo',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 160
    },
    {
      headerName: 'Date',
      field: 'date',
      filter: 'agDateColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 130,
      valueFormatter: (p: any) => {
        if (!p.value) return '';
        const d = new Date(p.value);
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      }
    },
    {
      headerName: 'Voucher Type',
      field: 'voucherTypeName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 150
    },
    {
      headerName: 'Cash / Bank',
      field: 'ledgerName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 180
    },
    {
      headerName: 'Amount',
      field: 'totalAmount',
      filter: 'agNumberColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 130,
      cellClass: 'text-right',
      valueFormatter: (p: any) => (p.value ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    },
    {
      headerName: 'Action',
      field: 'salaryVoucherMasterId',
      filter: false,
      sortable: false,
      width: 90,
      pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => this.zone.run(() => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'delete') this.confirmDelete(p.data);
      })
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No salary vouchers found</p></div>'
  };

  showDeleteConfirm = false;
  deleteTarget: SalaryVoucherListItem | null = null;
  isDeleting = false;

  constructor(
    private service: SalaryVoucherService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {}

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.service.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res?.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) {
          this.gridApi?.showNoRowsOverlay();
        } else {
          this.gridApi?.hideOverlay();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  confirmDelete(item: SalaryVoucherListItem): void {
    this.deleteTarget = item;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget) return;
    this.isDeleting = true;
    this.service.delete(this.deleteTarget.salaryVoucherMasterId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (res?.success) {
          this.notify.success('Deleted successfully');
          this.loadData();
        } else {
          this.notify.error(res?.message ?? 'Delete failed');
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

  closeDeleteConfirm(): void {
    this.showDeleteConfirm = false;
  }
}
