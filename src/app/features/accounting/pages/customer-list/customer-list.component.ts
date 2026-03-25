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
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface CustomerView {
  ledgerId: number;
  ledgerName: string;
  ledgerType: string;
  phoneNo: string;
  email: string;
  address: string;
  city: string;
  gstNo: string;
  panNo: string;
  creditLimit: number;
  creditDays: number;
  accountGroupId: number;
  accountGroupName: string;
  isActive: boolean;
  openingBalance: number;
  openingBalanceType: string;
}

interface CustomerForm {
  ledgerId: number;
  ledgerName: string;
  ledgerType: string;
  phoneNo: string;
  email: string;
  address: string;
  city: string;
  state: string;
  country: string;
  pinCode: string;
  gstNo: string;
  panNo: string;
  creditLimit: number;
  creditDays: number;
  accountGroupId: number;
  openingBalance: number;
  openingBalanceType: string;
  isActive: boolean;
}

interface AccountGroupOption { accountGroupId: number; accountGroupName: string; }

@Component({
  selector: 'app-customer-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './customer-list.component.html',
  styleUrls: ['./customer-list.component.scss']
})
export class CustomerListComponent implements OnInit, OnDestroy {
  rowData: CustomerView[] = [];
  accountGroups: AccountGroupOption[] = [];
  balanceTypeOptions = [
    { text: 'Debit', value: 'Debit' },
    { text: 'Credit', value: 'Credit' }
  ];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Name', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openEdit(params.data.ledgerId),
      cellRendererParams: { priority: 1 }
    },
    { headerName: 'Phone', field: 'phoneNo', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130, cellRendererParams: { priority: 2 } },
    { headerName: 'Email', field: 'email', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 180, cellRendererParams: { priority: 3 } },
    { headerName: 'City', field: 'city', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 3 } },
    { headerName: 'GST No', field: 'gstNo', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 4 } },
    {
      headerName: 'Credit Limit', field: 'creditLimit', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 120, type: 'numericColumn', cellRendererParams: { priority: 4 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'Status', field: 'isActive', filter: false, sortable: true, width: 110, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => `<span class="status-badge ${params.value ? 'active' : 'inactive'}">${params.value ? 'Active' : 'Inactive'}</span>`
    },
    {
      headerName: 'Action', field: 'ledgerId', filter: false, sortable: false, width: 110, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(params.data.ledgerId);
        if (action === 'delete') this.confirmDelete(params.data.ledgerId);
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
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-people"></i></div><p>No customers found</p></div>'
  };

  showModal = false;
  modalTitle = 'Customer';
  isSaving = false;
  model: CustomerForm = this.emptyModel();

  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, private gridResponsive: GridResponsiveService, public permissions: PermissionService) {}

  ngOnInit(): void {
    this.loadAccountGroups();
  }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
    this.loadData();
  }

  loadAccountGroups(): void {
    this.api.get<AccountGroupOption[]>('/masterdata/account-groups/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.accountGroups = res.data ?? []; }
    });
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<CustomerView[]>('/masterdata/customers-suppliers/list', { type: 'Customer' }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = (res as any)?.data ?? res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    if (!this.permissions.require('Customer', 'add')) return;
    this.model = this.emptyModel(); this.modalTitle = 'Add Customer'; this.showModal = true;
  }

  openEdit(id: number): void {
    if (!this.permissions.require('Customer', 'edit')) return;
    this.api.get<CustomerForm>(`/masterdata/customers-suppliers/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) { this.model = { ...res.data }; this.modalTitle = 'Edit Customer'; this.showModal = true; this.cdr.detectChanges(); }
      }
    });
  }

  save(): void {
    if (!this.model.ledgerName?.trim()) { this.notify.warning('Customer name is required'); return; }
    this.isSaving = true;
    const isNew = this.model.ledgerId === 0;
    const payload = { ...this.model, ledgerType: 'Customer' };
    const req$ = isNew ? this.api.post<any>('/masterdata/customers-suppliers', payload) : this.api.put<any>('/masterdata/customers-suppliers', payload);
    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) { this.notify.success(res.message ?? (isNew ? 'Customer saved' : 'Customer updated')); this.showModal = false; this.loadData(); }
        else { this.notify.error(res.message ?? 'Operation failed'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Customer', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true;
  }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/masterdata/customers-suppliers/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false; this.showDeleteConfirm = false;
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): CustomerForm {
    return { ledgerId: 0, ledgerName: '', ledgerType: 'Customer', phoneNo: '', email: '', address: '', city: '', state: '', country: '', pinCode: '', gstNo: '', panNo: '', creditLimit: 0, creditDays: 0, accountGroupId: 0, openingBalance: 0, openingBalanceType: 'Debit', isActive: true };
  }
}

