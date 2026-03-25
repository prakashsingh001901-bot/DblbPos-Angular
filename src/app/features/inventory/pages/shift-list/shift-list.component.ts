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

interface ShiftItem { id: number; shiftName: string; activeTimeFrom: string; activeTimeTo: string; }

@Component({ selector: 'app-shift-list', standalone: true, imports: [CommonModule, FormsModule, RouterLink, AgGridAngular], templateUrl: './shift-list.component.html', styleUrls: ['./shift-list.component.scss'] })
export class ShiftListComponent implements OnInit, OnDestroy {
  rowData: ShiftItem[] = []; isLoading = true; private gridApi!: GridApi;
  columnDefs: ColDef[] = [
    { headerName: 'Shift Name', field: 'shiftName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 200, cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`, onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.id)) },
    { headerName: 'Active From', field: 'activeTimeFrom', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'Active To', field: 'activeTimeTo', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'Action', field: 'id', filter: false, sortable: false, width: 110, pinned: 'right', cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`, onCellClicked: (p: any) => { this.zone.run(() => { const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action'); if (a === 'edit') this.openEdit(p.data.id); if (a === 'delete') this.confirmDelete(p.data.id); }); } }
  ];
  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = { theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true, overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No shifts found</p></div>' };
  showModal = false; modalTitle = ''; isSaving = false; model: ShiftItem = this.emptyModel();
  showDeleteConfirm = false; deleteId = 0; isDeleting = false; private destroy$ = new Subject<void>();
  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, public permissions: PermissionService, private zone: NgZone) {}
  ngOnInit(): void { }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }
  loadData(): void { this.isLoading = true; this.gridApi?.showLoadingOverlay(); this.api.get<ShiftItem[]>('/ShiftMaster/list').pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.rowData = r.data ?? []; this.isLoading = false; if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); } this.cdr.detectChanges(); }, error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); } }); }
  openAdd(): void {
    if (!this.permissions.require('Shift Master', 'add')) return;
    this.model = this.emptyModel(); this.modalTitle = 'Add Shift'; this.showModal = true;
  }
  openEdit(id: number): void {
    if (!this.permissions.require('Shift Master', 'edit')) return;
    this.api.get<ShiftItem>(`/ShiftMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({ next: r => { if (r.success && r.data) { this.model = { ...r.data }; this.model.activeTimeFrom = this.convertTo24h(this.model.activeTimeFrom); this.model.activeTimeTo = this.convertTo24h(this.model.activeTimeTo); this.modalTitle = 'Edit Shift'; this.showModal = true; this.cdr.detectChanges(); } } });
  }
  save(): void { if (!this.model.shiftName?.trim()) { this.notify.warning('Shift name is required'); return; } this.isSaving = true; const payload = { ...this.model, activeTimeFrom: this.convertTo12h(this.model.activeTimeFrom), activeTimeTo: this.convertTo12h(this.model.activeTimeTo) }; const isNew = payload.id === 0; const req$ = isNew ? this.api.post<any>('/ShiftMaster', payload) : this.api.put<any>('/ShiftMaster', payload); req$.pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.isSaving = false; if (r.success) { this.notify.success(r.message); this.showModal = false; this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); }, error: () => { this.isSaving = false; this.cdr.detectChanges(); } }); }
  confirmDelete(id: number): void {
    if (!this.permissions.require('Shift Master', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true; this.cdr.detectChanges();
  }
  deleteConfirmed(): void { this.isDeleting = true; this.api.delete<any>(`/ShiftMaster/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({ next: r => { this.isDeleting = false; this.showDeleteConfirm = false; if (r.success) { this.notify.success('Deleted'); this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); }, error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); } }); }
  closeModal(): void { this.showModal = false; } closeDeleteConfirm(): void { this.showDeleteConfirm = false; }
  private convertTo24h(time12h: string): string {
    if (!time12h) return '';
    const match = time12h.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return time12h;
    let h = parseInt(match[1], 10);
    const m = match[2];
    const period = match[3].toUpperCase();
    if (period === 'AM' && h === 12) h = 0;
    else if (period === 'PM' && h !== 12) h += 12;
    return `${h.toString().padStart(2, '0')}:${m}`;
  }
  private convertTo12h(time24h: string): string {
    if (!time24h) return '';
    const parts = time24h.split(':');
    if (parts.length < 2) return time24h;
    let h = parseInt(parts[0], 10);
    const m = parts[1];
    const period = h >= 12 ? 'PM' : 'AM';
    if (h === 0) h = 12;
    else if (h > 12) h -= 12;
    return `${h.toString().padStart(2, '0')}:${m} ${period}`;
  }
  private emptyModel(): ShiftItem { return { id: 0, shiftName: '', activeTimeFrom: '', activeTimeTo: '' }; }
}
