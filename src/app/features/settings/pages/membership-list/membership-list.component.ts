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
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface MembershipItem {
  membershipID: number;
  membershipType: string;
  startDate: string;
  endDate: string;
  period: number;
  discountPercentage: number;
  status: string;
  productId: number;
  productName: string;
}

interface ProductOption { productId: number; productName: string; }

@Component({
  selector: 'app-membership-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './membership-list.component.html',
  styleUrls: ['./membership-list.component.scss']
})
export class MembershipListComponent implements OnInit, OnDestroy {
  rowData: MembershipItem[] = [];
  isLoading = true;
  isEditMode = false;
  products: ProductOption[] = [];
  statusOptions = [{ value: 'Active', label: 'Active' }, { value: 'Expired', label: 'Expired' }];
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Type', field: 'membershipType', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 160,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.membershipID)
    },
    {
      headerName: 'Start Date', field: 'startDate', filter: 'agTextColumnFilter', sortable: true, width: 130,
      valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString() : ''
    },
    {
      headerName: 'End Date', field: 'endDate', filter: 'agTextColumnFilter', sortable: true, width: 130,
      valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString() : ''
    },
    { headerName: 'Period (Days)', field: 'period', filter: 'agNumberColumnFilter', sortable: true, width: 120, type: 'numericColumn' },
    {
      headerName: 'Discount %', field: 'discountPercentage', filter: 'agNumberColumnFilter', sortable: true, width: 120, type: 'numericColumn',
      valueFormatter: (p: any) => p.value != null ? `${p.value}%` : ''
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter', sortable: true, width: 110,
      cellRenderer: (p: any) => {
        if (p.value === 'Active') return '<span class="status-badge active">Active</span>';
        if (p.value === 'Expired') return '<span class="status-badge inactive">Expired</span>';
        return p.value ?? '';
      }
    },
    { headerName: 'Product', field: 'productName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 150 },
    {
      headerName: 'Action', field: 'membershipID', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.membershipID);
        if (a === 'delete') this.confirmDelete(p.data.membershipID);
      }
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No records found</p></div>'
  };

  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: MembershipItem = this.emptyModel();

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadLookups();
  }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<MembershipItem[]>('/Membership/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) this.gridApi?.showNoRowsOverlay();
        else this.gridApi?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  private loadLookups(): void {
    this.api.get<ProductOption[]>('/Product/list-simple').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.products = res.data ?? []; this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.isEditMode = false;
    this.modalTitle = 'Add Membership Details';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<MembershipItem>(`/Membership/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          if (this.model.startDate) this.model.startDate = this.model.startDate.substring(0, 10);
          if (this.model.endDate) this.model.endDate = this.model.endDate.substring(0, 10);
          this.isEditMode = true;
          this.modalTitle = 'Edit Membership Details';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  onProductChange(): void {
    if (this.model.productId && Number(this.model.productId) > 0) {
      const prod = this.products.find(p => p.productId === Number(this.model.productId));
      this.model.productName = prod?.productName ?? '';
    } else {
      this.model.productName = '';
    }
  }

  save(): void {
    if (!this.model.membershipType?.trim()) {
      this.notify.warning('Membership Type is required'); return;
    }
    if (this.model.discountPercentage < 0 || this.model.discountPercentage > 100) {
      this.notify.warning('Discount % must be between 0 and 100'); return;
    }
    if (!this.model.startDate) {
      this.notify.warning('Start Date is required'); return;
    }
    if (!this.model.endDate) {
      this.notify.warning('End Date is required'); return;
    }
    if (this.model.endDate < this.model.startDate) {
      this.notify.warning('End Date cannot be less than Start Date'); return;
    }
    if (this.model.period < 0) {
      this.notify.warning('Period cannot be negative'); return;
    }
    if (!this.model.status) {
      this.notify.warning('Please select Status'); return;
    }

    // Resolve product name
    if (this.model.productId && Number(this.model.productId) > 0) {
      const prod = this.products.find(p => p.productId === Number(this.model.productId));
      this.model.productName = prod?.productName ?? '';
    } else {
      this.model.productId = 0;
      this.model.productName = '';
    }

    this.isSaving = true;
    const isNew = this.model.membershipID === 0;
    const req$ = isNew
      ? this.api.post<any>('/Membership', this.model)
      : this.api.put<any>('/Membership', this.model);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) { this.notify.success(r.message); this.showModal = false; this.loadData(); }
        else { this.notify.error(r.message); }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  async confirmDelete(id: number): Promise<void> {
    const confirmed = await this.notify.confirm('Are you sure you want to delete this membership?', {
      title: 'Confirm Delete', confirmText: 'Yes, Delete', cancelText: 'No', type: 'danger'
    });
    if (!confirmed) return;

    this.api.delete<any>(`/Membership/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(r.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): MembershipItem {
    const today = new Date().toISOString().substring(0, 10);
    return {
      membershipID: 0, membershipType: '', startDate: today, endDate: today,
      period: 0, discountPercentage: 0, status: 'Active', productId: 0, productName: ''
    };
  }
}
