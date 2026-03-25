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

interface SalePurchPerson {
  id: number;
  name: string;
  mobileNo: string;
  emailId: string;
  address: string;
  project: string;
  refNo: string;
  applicableFor: string;
  isActive: boolean;
}

@Component({
  selector: 'app-sale-purch-person-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './sale-purch-person-list.component.html',
  styleUrls: ['./sale-purch-person-list.component.scss']
})
export class SalePurchPersonListComponent implements OnInit, OnDestroy {
  rowData: SalePurchPerson[] = [];
  isLoading = true;
  applicableForOptions = [
    { value: 'Sale', label: 'Sale' },
    { value: 'Purchase', label: 'Purchase' },
    { value: 'Both', label: 'Both' }
  ];
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    { headerName: 'Name', field: 'name', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.id) },
    { headerName: 'Mobile No', field: 'mobileNo', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    { headerName: 'Email Id', field: 'emailId', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Applicable For', field: 'applicableFor', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    { headerName: 'Is Active', field: 'isActive', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => p.value ? '<span class="status-badge active">Yes</span>' : '<span class="status-badge inactive">No</span>' },
    { headerName: 'Action', field: 'id', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.id);
        if (a === 'delete') this.confirmDelete(p.data.id);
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
  isEditMode = false;
  model: SalePurchPerson = this.emptyModel();
  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void { }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<SalePurchPerson[]>('/SalePurchPerson/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.isEditMode = false;
    this.modalTitle = 'SalePurchase Person Master';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<SalePurchPerson>(`/SalePurchPerson/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.isEditMode = true;
          this.modalTitle = 'SalePurchase Person Master';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.name?.trim()) { this.notify.warning('Name is required'); return; }

    // Mobile validation — max 10 digits
    if (this.model.mobileNo?.trim()) {
      if (!/^[0-9]{10}$/.test(this.model.mobileNo.trim())) {
        this.notify.warning('Mobile No is not valid. (Max 10 digits allowed)');
        return;
      }
    }

    // Email validation
    if (this.model.emailId?.trim()) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(this.model.emailId.trim())) {
        this.notify.warning('Email Address is not valid');
        return;
      }
    }

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/SalePurchPerson', this.model)
      : this.api.put<any>('/SalePurchPerson', this.model);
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
    const ok = await this.notify.confirm('Are you sure you want to delete?', { title: 'SalePurchase Person Master' });
    if (!ok) return;
    this.api.delete<any>(`/SalePurchPerson/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) { this.notify.success(r.message); this.loadData(); }
        else { this.notify.error(r.message); }
        this.cdr.detectChanges();
      }
    });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): SalePurchPerson {
    return { id: 0, name: '', mobileNo: '', emailId: '', address: '', project: '', refNo: '', applicableFor: 'Sale', isActive: true };
  }
}
