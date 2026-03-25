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

interface BrandItem {
  brandId: number;
  name: string;
  image: string;
}

@Component({
  selector: 'app-brand-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './brand-list.component.html',
  styleUrls: ['./brand-list.component.scss']
})
export class BrandListComponent implements OnInit, OnDestroy {
  rowData: BrandItem[] = [];
  isLoading = true;

  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Name', field: 'name', filter: 'agTextColumnFilter',
      sortable: true, flex: 3, minWidth: 200,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openEdit(params.data.brandId)
    },
    {
      headerName: 'Image', field: 'image', filter: false, sortable: false, width: 90,
      cellRenderer: (params: any) => {
        const src = params.value || '/img/noimage.png';
        return `<img src="${src}" width="36" height="36" class="cell-image" />`;
      }
    },
    {
      headerName: 'Action', field: 'brandId', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(params.data.brandId);
        if (action === 'delete') this.confirmDelete(params.data.brandId);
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
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No brands found</p></div>'
  };

  showModal = false;
  modalTitle = 'Brand';
  isSaving = false;
  model: BrandItem = this.emptyModel();

  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, public permissions: PermissionService) {}

  ngOnInit(): void { }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<BrandItem[]>('/Brand/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    if (!this.permissions.require('Brand', 'add')) return;
    this.model = this.emptyModel(); this.modalTitle = 'Add Brand'; this.showModal = true;
  }

  openEdit(id: number): void {
    if (!this.permissions.require('Brand', 'edit')) return;
    this.api.get<BrandItem>(`/Brand/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) { this.model = { ...res.data }; this.modalTitle = 'Edit Brand'; this.showModal = true; this.cdr.detectChanges(); }
      }
    });
  }

  save(): void {
    if (!this.model.name?.trim()) { this.notify.warning('Brand name is required'); return; }
    this.isSaving = true;
    const isNew = this.model.brandId === 0;
    const req$ = isNew ? this.api.post<any>('/Brand', this.model) : this.api.put<any>('/Brand', this.model);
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
    if (!this.permissions.require('Brand', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/Brand/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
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
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  onImageChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const reader = new FileReader();
      reader.onload = (e) => { this.model.image = e.target?.result as string; this.cdr.detectChanges(); };
      reader.readAsDataURL(input.files[0]);
    }
  }

  private emptyModel(): BrandItem { return { brandId: 0, name: '', image: '' }; }
}
