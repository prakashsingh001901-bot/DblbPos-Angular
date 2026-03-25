import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface BatchView {
  batchId: number;
  batchNo: string;
  productId: number;
  productName: string;
  productCode: string;
  skuNo: string;
  mfgDate: string;
  expDate: string;
  salesRate: number;
  purchaseRate: number;
  mrp: number;
  status: boolean;
}

interface BatchForm {
  batchId: number;
  batchNo: string;
  productId: number;
  mfgDate: string;
  expDate: string;
  salesRate: number;
  purchaseRate: number;
  mrp: number;
  status: boolean;
}

interface ProductOption {
  productId: number;
  productName: string;
}

@Component({
  selector: 'app-batch-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './batch-list.component.html',
  styleUrls: ['./batch-list.component.scss']
})
export class BatchListComponent implements OnInit, OnDestroy {
  rowData: BatchView[] = [];
  products: ProductOption[] = [];
  isLoading = true;

  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Batch No', field: 'batchNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (params: any) => {
        return `<a class="cell-link">${params.value ?? ''}</a>`;
      },
      onCellClicked: (params: any) => this.openEdit(params.data.batchId)
    },
    { headerName: 'Product Name', field: 'productName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    {
      headerName: 'Mfg Date', field: 'mfgDate', filter: 'agDateColumnFilter', sortable: true, flex: 1, minWidth: 150,
      valueFormatter: (params: any) => this.formatDate(params.value),
      filterParams: {
        comparator: (filterDate: Date, cellValue: string) => {
          if (!cellValue) return -1;
          const parts = cellValue.split('-');
          const cell = new Date(+parts[0], +parts[1] - 1, +parts[2]);
          const filter = new Date(filterDate.getFullYear(), filterDate.getMonth(), filterDate.getDate());
          return cell.getTime() - filter.getTime();
        }
      }
    },
    {
      headerName: 'Exp Date', field: 'expDate', filter: 'agDateColumnFilter', sortable: true, flex: 1, minWidth: 150,
      valueFormatter: (params: any) => this.formatDate(params.value),
      filterParams: {
        comparator: (filterDate: Date, cellValue: string) => {
          if (!cellValue) return -1;
          const parts = cellValue.split('-');
          const cell = new Date(+parts[0], +parts[1] - 1, +parts[2]);
          const filter = new Date(filterDate.getFullYear(), filterDate.getMonth(), filterDate.getDate());
          return cell.getTime() - filter.getTime();
        }
      }
    },
    {
      headerName: 'Sales Rate', field: 'salesRate', filter: 'agNumberColumnFilter', sortable: true, flex: 1, minWidth: 110,
      type: 'numericColumn'
    },
    {
      headerName: 'Purchase Rate', field: 'purchaseRate', filter: 'agNumberColumnFilter', sortable: true, flex: 1, minWidth: 120,
      type: 'numericColumn'
    },
    {
      headerName: 'MRP', field: 'mrp', filter: 'agNumberColumnFilter', sortable: true, flex: 1, minWidth: 90,
      type: 'numericColumn'
    },
    {
      headerName: 'Status', field: 'status', filter: false, sortable: true, width: 110,
      cellRenderer: (params: any) => {
        const active = params.value;
        return `<span class="status-badge ${active ? 'active' : 'inactive'}">${active ? 'Active' : 'Inactive'}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'batchId', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: (params: any) => {
        return `<div class="action-btns">
          <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
        </div>`;
      },
      onCellClicked: (params: any) => {
        const target = params.event?.target as HTMLElement;
        const action = target.closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(params.data.batchId);
        if (action === 'delete') this.confirmDelete(params.data.batchId);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No batches found</p></div>'
  };

  // Modal
  showModal = false;
  modalTitle = 'Batch';
  isSaving = false;
  model: BatchForm = this.emptyModel();

  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, public permissions: PermissionService) {}

  ngOnInit(): void { this.loadProducts(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<BatchView[]>('/Batch/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = (res.data ?? []).map(row => ({
          ...row,
          mfgDate: row.mfgDate ? row.mfgDate.split('T')[0] : row.mfgDate,
          expDate: row.expDate ? row.expDate.split('T')[0] : row.expDate
        }));
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  private loadProducts(): void {
    this.api.get<ProductOption[]>('/Product/list-simple').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.products = res.data ?? []; this.cdr.detectChanges(); }
    });
  }

  formatDate(d: string): string {
    if (!d) return '';
    return new Date(d).toLocaleDateString();
  }

  private toDateInput(d: string): string {
    if (!d) return '';
    return new Date(d).toISOString().split('T')[0];
  }

  openAdd(): void {
    if (!this.permissions.require('Batch', 'add')) return;
    this.model = this.emptyModel(); this.modalTitle = 'Add Batch'; this.showModal = true; this.loadProducts();
  }

  openEdit(id: number): void {
    if (!this.permissions.require('Batch', 'edit')) return;
    if (id === 0) { this.notify.info('Default value cannot be edited'); return; }
    this.loadProducts();
    this.api.get<BatchForm>(`/Batch/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data, mfgDate: this.toDateInput(res.data.mfgDate), expDate: this.toDateInput(res.data.expDate) };
          this.modalTitle = 'Edit Batch'; this.showModal = true; this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.batchNo?.trim()) { this.notify.warning('Batch number is required'); return; }
    if (!this.model.productId) { this.notify.warning('Product is required'); return; }
    this.isSaving = true;
    const isNew = this.model.batchId === 0;
    const req$ = isNew ? this.api.post<any>('/Batch', this.model) : this.api.put<any>('/Batch', this.model);
    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) { this.notify.success(res.message ?? (isNew ? 'Saved successfully' : 'Updated successfully')); this.showModal = false; this.loadData(); }
        else { this.notify.error(res.message ?? 'Operation failed'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Batch', 'delete')) return;
    if (id === 0) { this.notify.info('Default value cannot be deleted'); return; }
    this.deleteId = id; this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/Batch/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false; this.showDeleteConfirm = false;
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; this.cdr.detectChanges(); }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; this.cdr.detectChanges(); }

  private emptyModel(): BatchForm {
    const today = new Date().toISOString().split('T')[0];
    return { batchId: 0, batchNo: '', productId: 0, mfgDate: today, expDate: today, salesRate: 0, purchaseRate: 0, mrp: 0, status: true };
  }
}
