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

interface UnitItem {
  unitId: number;
  unitName: string;
  noOfDecimalplaces: number;
}

@Component({
  selector: 'app-unit-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './unit-list.component.html',
  styleUrls: ['./unit-list.component.scss']
})
export class UnitListComponent implements OnInit, OnDestroy {
  rowData: UnitItem[] = [];
  isLoading = true;

  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Name', field: 'unitName', filter: 'agTextColumnFilter',
      sortable: true, flex: 3, minWidth: 200,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openEdit(params.data.unitId)
    },
    {
      headerName: 'No. Of Decimal', field: 'noOfDecimalplaces', filter: 'agNumberColumnFilter',
      sortable: true, flex: 1, minWidth: 140, type: 'numericColumn'
    },
    {
      headerName: 'Action', field: 'unitId', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(params.data.unitId);
        if (action === 'delete') this.confirmDelete(params.data.unitId);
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
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No units found</p></div>'
  };

  showModal = false;
  modalTitle = 'Unit';
  isSaving = false;
  model: UnitItem = this.emptyModel();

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
    this.api.get<UnitItem[]>('/Unit/list').pipe(takeUntil(this.destroy$)).subscribe({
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
    if (!this.permissions.require('Unit', 'add')) return;
    this.model = this.emptyModel(); this.modalTitle = 'Add Unit'; this.showModal = true;
  }

  openEdit(id: number): void {
    if (!this.permissions.require('Unit', 'edit')) return;
    this.api.get<UnitItem>(`/Unit/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) { this.model = { ...res.data }; this.modalTitle = 'Edit Unit'; this.showModal = true; this.cdr.detectChanges(); }
      }
    });
  }

  save(): void {
    if (!this.model.unitName?.trim()) { this.notify.warning('Unit name is required'); return; }
    this.isSaving = true;
    const isNew = this.model.unitId === 0;
    const req$ = isNew ? this.api.post<any>('/Unit', this.model) : this.api.put<any>('/Unit', this.model);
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
    if (!this.permissions.require('Unit', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/Unit/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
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
  private emptyModel(): UnitItem { return { unitId: 0, unitName: '', noOfDecimalplaces: 0 }; }
}
