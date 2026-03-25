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

interface RegionItem {
  id: number;
  regionName: string;
  active: boolean;
  inUse: boolean;
}

@Component({
  selector: 'app-region-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './region-list.component.html',
  styleUrls: ['./region-list.component.scss']
})
export class RegionListComponent implements OnInit, OnDestroy {
  rowData: RegionItem[] = [];
  isLoading = true;
  isEditMode = false;
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Region Name', field: 'regionName', filter: 'agTextColumnFilter',
      sortable: true, flex: 3, minWidth: 200,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openEdit(params.data.id)
    },
    {
      headerName: 'Is Active', field: 'active', filter: false, sortable: true, width: 110,
      cellRenderer: (params: any) => params.value
        ? '<span class="status-badge active">Yes</span>'
        : '<span class="status-badge inactive">No</span>'
    },
    {
      headerName: 'Action', field: 'id', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(params.data.id);
        if (action === 'delete') this.confirmDelete(params.data.id);
      }
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No regions found</p></div>'
  };

  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: RegionItem = this.emptyModel();
  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}
  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(params: GridReadyEvent): void { this.gridApi = params.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<RegionItem[]>('/RegionMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) this.gridApi?.showNoRowsOverlay();
        else this.gridApi?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.isEditMode = false;
    this.modalTitle = 'Add Region';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<RegionItem>(`/RegionMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data };
          this.isEditMode = true;
          this.modalTitle = 'Edit Region';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.regionName?.trim()) { this.notify.warning('Region name is required'); return; }
    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/RegionMaster', this.model)
      : this.api.put<any>('/RegionMaster', this.model);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) { this.notify.success(res.message); this.showModal = false; this.loadData(); }
        else { this.notify.error(res.message); }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  async confirmDelete(id: number): Promise<void> {
    const confirmed = await this.notify.confirm('Are you sure you want to delete this region?', {
      title: 'Confirm Delete', confirmText: 'Yes, Delete', cancelText: 'No', type: 'danger'
    });
    if (!confirmed) return;

    this.api.delete<any>(`/RegionMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete'); }
        this.cdr.detectChanges();
      },
      error: () => { this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): RegionItem { return { id: 0, regionName: '', active: true, inUse: false }; }
}
