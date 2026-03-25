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
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface PayHeadItem { payHeadId: number; payHeadName: string; type: string; narration: string; }

@Component({ selector: 'app-payhead-list', standalone: true, imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent], templateUrl: './payhead-list.component.html', styleUrls: ['./payhead-list.component.scss'] })
export class PayheadListComponent implements OnInit, OnDestroy {
  rowData: PayHeadItem[] = []; isLoading = true; private gridApi!: GridApi;
  columnDefs: ColDef[] = [
    { headerName: 'Pay Head', field: 'payHeadName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 200, cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`, onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.payHeadId)) },
    { headerName: 'Type', field: 'type', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'Narration', field: 'narration', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 200 },
    { headerName: 'Action', field: 'payHeadId', filter: false, sortable: false, width: 110, pinned: 'right', cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button></div>`, onCellClicked: (p: any) => this.zone.run(() => { const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action'); if (a === 'edit') this.openEdit(p.data.payHeadId); if (a === 'delete') this.confirmDelete(p.data.payHeadId); }) }
  ];
  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = { theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15, paginationPageSizeSelector: [10,15,25,50,100], domLayout: 'normal', suppressCellFocus: true, overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No pay heads found</p></div>' };
  showModal = false; modalTitle = ''; isSaving = false; model: PayHeadItem = this.emptyModel();
  showDeleteConfirm = false; deleteId = 0; isDeleting = false; private destroy$ = new Subject<void>();
  payHeadTypes = ['Addition', 'Deduction'];
  get payHeadTypeOptions(): { value: string; label: string }[] { return this.payHeadTypes.map(t => ({ value: t, label: t })); }
  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, private zone: NgZone) {}
  ngOnInit(): void { }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }
  loadData(): void { this.isLoading = true; this.gridApi?.showLoadingOverlay(); this.api.get<PayHeadItem[]>('/PayHead/list').pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.rowData = r.data ?? []; this.isLoading = false; if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); } this.cdr.detectChanges(); }, error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); } }); }
  openAdd(): void { this.model = this.emptyModel(); this.modalTitle = 'Add Pay Head'; this.showModal = true; }
  openEdit(id: number): void { this.api.get<PayHeadItem>(`/PayHead/${id}`).pipe(takeUntil(this.destroy$)).subscribe({ next: r => { if (r.success && r.data) { this.model = { ...r.data }; this.modalTitle = 'Edit Pay Head'; this.showModal = true; this.cdr.detectChanges(); } } }); }
  save(): void { if (!this.model.payHeadName?.trim()) { this.notify.warning('Pay head name is required'); return; } this.isSaving = true; const isNew = this.model.payHeadId === 0; const req$ = isNew ? this.api.post<any>('/PayHead', this.model) : this.api.put<any>('/PayHead', this.model); req$.pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.isSaving = false; if (r.success) { this.notify.success(r.message); this.showModal = false; this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); }, error: () => { this.isSaving = false; this.cdr.detectChanges(); } }); }
  confirmDelete(id: number): void { this.deleteId = id; this.showDeleteConfirm = true; this.cdr.detectChanges(); }
  deleteConfirmed(): void { this.isDeleting = true; this.api.delete<any>(`/PayHead/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.isDeleting = false; this.showDeleteConfirm = false; if (r.success) { this.notify.success('Deleted'); this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); }, error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); } }); }
  closeModal(): void { this.showModal = false; } closeDeleteConfirm(): void { this.showDeleteConfirm = false; }
  private emptyModel(): PayHeadItem { return { payHeadId: 0, payHeadName: '', type: '', narration: '' }; }
}
