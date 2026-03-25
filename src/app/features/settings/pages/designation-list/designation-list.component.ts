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

interface DesignationItem { designationId: number; designationName: string; leaveDays: number; advanceAmount: number; narration: string; }

@Component({ selector: 'app-designation-list', standalone: true, imports: [CommonModule, FormsModule, RouterLink, AgGridAngular], templateUrl: './designation-list.component.html', styleUrls: ['./designation-list.component.scss'] })
export class DesignationListComponent implements OnInit, OnDestroy {
  rowData: DesignationItem[] = []; isLoading = true; private gridApi!: GridApi;
  columnDefs: ColDef[] = [
    { headerName: 'Designation', field: 'designationName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 200, cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`, onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.designationId)) },
    { headerName: 'Leave Days', field: 'leaveDays', filter: 'agNumberColumnFilter', sortable: true, width: 110 },
    { headerName: 'Advance Amount', field: 'advanceAmount', filter: 'agNumberColumnFilter', sortable: true, width: 140, valueFormatter: (p: any) => p.value?.toFixed(2) },
    { headerName: 'Narration', field: 'narration', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Action', field: 'designationId', filter: false, sortable: false, width: 110, pinned: 'right', cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button></div>`, onCellClicked: (p: any) => this.zone.run(() => { const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action'); if (a === 'edit') this.openEdit(p.data.designationId); if (a === 'delete') this.confirmDelete(p.data.designationId); }) }
  ];
  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = { theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15, paginationPageSizeSelector: [10,15,25,50,100], domLayout: 'normal', suppressCellFocus: true, overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No designations found</p></div>' };
  showModal = false; modalTitle = ''; isSaving = false; model: DesignationItem = this.emptyModel();
  showDeleteConfirm = false; deleteId = 0; isDeleting = false; private destroy$ = new Subject<void>();
  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, private zone: NgZone) {}
  ngOnInit(): void { }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }
  loadData(): void { this.isLoading = true; this.gridApi?.showLoadingOverlay(); this.api.get<DesignationItem[]>('/Designation/list').pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.rowData = r.data ?? []; this.isLoading = false; if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); } this.cdr.detectChanges(); }, error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); } }); }
  openAdd(): void { this.model = this.emptyModel(); this.modalTitle = 'Add Designation'; this.showModal = true; }
  openEdit(id: number): void { this.api.get<DesignationItem>(`/Designation/${id}`).pipe(takeUntil(this.destroy$)).subscribe({ next: r => { if (r.success && r.data) { this.model = { ...r.data }; this.modalTitle = 'Edit Designation'; this.showModal = true; this.cdr.detectChanges(); } } }); }
  save(): void { if (!this.model.designationName?.trim()) { this.notify.warning('Designation name is required'); return; } this.isSaving = true; const isNew = this.model.designationId === 0; const req$ = isNew ? this.api.post<any>('/Designation', this.model) : this.api.put<any>('/Designation', this.model); req$.pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.isSaving = false; if (r.success) { this.notify.success(r.message); this.showModal = false; this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); }, error: () => { this.isSaving = false; this.cdr.detectChanges(); } }); }
  confirmDelete(id: number): void { this.deleteId = id; this.showDeleteConfirm = true; this.cdr.detectChanges(); }
  deleteConfirmed(): void { this.isDeleting = true; this.api.delete<any>(`/Designation/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.isDeleting = false; this.showDeleteConfirm = false; if (r.success) { this.notify.success('Deleted'); this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); }, error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); } }); }
  closeModal(): void { this.showModal = false; } closeDeleteConfirm(): void { this.showDeleteConfirm = false; }
  private emptyModel(): DesignationItem { return { designationId: 0, designationName: '', leaveDays: 0, advanceAmount: 0, narration: '' }; }
}
