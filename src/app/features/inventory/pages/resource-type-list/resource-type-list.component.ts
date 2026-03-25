import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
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

interface ResourceTypeItem { code: number; description: string; active: boolean; type: string; prefix: string; sequenceNumber: number; postfix: string; }

@Component({ selector: 'app-resource-type-list', standalone: true, imports: [CommonModule, FormsModule, RouterLink, AgGridAngular], templateUrl: './resource-type-list.component.html', styleUrls: ['./resource-type-list.component.scss'] })
export class ResourceTypeListComponent implements OnInit, OnDestroy {
  rowData: ResourceTypeItem[] = []; isLoading = true; private gridApi!: GridApi;
  columnDefs: ColDef[] = [
    { headerName: 'Description', field: 'description', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 200, cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`, onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.code)) },
    { headerName: 'Type', field: 'type', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'Prefix', field: 'prefix', filter: 'agTextColumnFilter', sortable: true, width: 100 },
    { headerName: 'Seq #', field: 'sequenceNumber', filter: 'agNumberColumnFilter', sortable: true, width: 90 },
    { headerName: 'Active', field: 'active', filter: false, width: 85, cellRenderer: (p: any) => p.value ? '<span class="status-badge active">Yes</span>' : '<span class="status-badge inactive">No</span>' },
    { headerName: 'Action', field: 'code', filter: false, sortable: false, width: 110, pinned: 'right', cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button></div>`, onCellClicked: (p: any) => { this.zone.run(() => { const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action'); if (a === 'edit') this.openEdit(p.data.code); if (a === 'delete') this.confirmDelete(p.data.code); }); } }
  ];
  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = { theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true, overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No resource types found</p></div>' };
  showModal = false; modalTitle = ''; isSaving = false; model: ResourceTypeItem = this.emptyModel();
  showDeleteConfirm = false; deleteId = 0; isDeleting = false; private destroy$ = new Subject<void>();
  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, public permissions: PermissionService, private zone: NgZone) {}
  ngOnInit(): void { }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }
  loadData(): void { this.isLoading = true; this.gridApi?.showLoadingOverlay(); this.api.get<ResourceTypeItem[]>('/ResourceType/list').pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.rowData = r.data ?? []; this.isLoading = false; if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); } this.cdr.detectChanges(); }, error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); } }); }
  openAdd(): void {
    if (!this.permissions.require('Resource Type', 'add')) return;
    this.model = this.emptyModel(); this.modalTitle = 'Add Resource Type'; this.showModal = true;
  }
  openEdit(id: number): void {
    if (!this.permissions.require('Resource Type', 'edit')) return;
    this.api.get<ResourceTypeItem>(`/ResourceType/${id}`).pipe(takeUntil(this.destroy$)).subscribe({ next: r => { if (r.success && r.data) { this.model = { ...r.data }; this.modalTitle = 'Edit Resource Type'; this.showModal = true; this.cdr.detectChanges(); } } });
  }
  save(): void { if (!this.model.description?.trim()) { this.notify.warning('Description is required'); return; } this.isSaving = true; const isNew = this.model.code === 0; const req$ = isNew ? this.api.post<any>('/ResourceType', this.model) : this.api.put<any>('/ResourceType', this.model); req$.pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.isSaving = false; if (r.success) { this.notify.success(r.message); this.showModal = false; this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); }, error: () => { this.isSaving = false; this.cdr.detectChanges(); } }); }
  confirmDelete(id: number): void {
    if (!this.permissions.require('Resource Type', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true; this.cdr.detectChanges();
  }
  deleteConfirmed(): void { this.isDeleting = true; this.api.delete<any>(`/ResourceType/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.isDeleting = false; this.showDeleteConfirm = false; if (r.success) { this.notify.success('Deleted'); this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); }, error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); } }); }
  closeModal(): void { this.showModal = false; } closeDeleteConfirm(): void { this.showDeleteConfirm = false; }
  private emptyModel(): ResourceTypeItem { return { code: 0, description: '', active: true, type: '', prefix: '', sequenceNumber: 0, postfix: '' }; }
}
