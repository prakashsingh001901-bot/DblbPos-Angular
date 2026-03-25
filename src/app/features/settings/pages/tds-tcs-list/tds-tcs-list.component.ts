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

interface TdsTcsItem { id: number; name: string; sectionCode: string; paymentCode: string; ratePercent: number; surchargePercent: number; secondaryAndHigherEducationCessPercent: number; misc: string; status: string; startingDate: string; endDate: string; threshold: number; assesseeCode: string; inUse: boolean; }

@Component({
  selector: 'app-tds-tcs-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './tds-tcs-list.component.html',
  styleUrls: ['./tds-tcs-list.component.scss']
})
export class TdsTcsListComponent implements OnInit, OnDestroy {
  rowData: TdsTcsItem[] = [];
  isLoading = true;
  isEditMode = false;
  statusOptions = [{ value: 'Active', label: 'Active' }, { value: 'InActive', label: 'InActive' }];
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    { headerName: 'Name', field: 'name', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`, onCellClicked: (p: any) => this.openEdit(p.data.id) },
    { headerName: 'Section Code', field: 'sectionCode', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'Payment Code', field: 'paymentCode', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'Rate %', field: 'ratePercent', filter: 'agNumberColumnFilter', sortable: true, width: 100, type: 'numericColumn' },
    { headerName: 'Surcharge %', field: 'surchargePercent', filter: 'agNumberColumnFilter', sortable: true, width: 120, type: 'numericColumn' },
    { headerName: 'Edu Cess %', field: 'secondaryAndHigherEducationCessPercent', filter: 'agNumberColumnFilter', sortable: true, width: 120, type: 'numericColumn' },
    { headerName: 'Misc', field: 'misc', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 100 },
    { headerName: 'Status', field: 'status', filter: 'agTextColumnFilter', sortable: true, width: 100,
      cellRenderer: (p: any) => { const v = p.value; return v === 'Active' ? '<span class="status-badge active">Active</span>' : '<span class="status-badge inactive">InActive</span>'; } },
    { headerName: 'Starting Date', field: 'startingDate', filter: 'agDateColumnFilter', sortable: true, width: 130, cellStyle: { textAlign: 'center' },
      valueFormatter: (p: any) => p.value ? p.value.substring(0, 10) : '' },
    { headerName: 'End Date', field: 'endDate', filter: 'agDateColumnFilter', sortable: true, width: 130, cellStyle: { textAlign: 'center' },
      valueFormatter: (p: any) => p.value ? p.value.substring(0, 10) : '' },
    { headerName: 'Threshold', field: 'threshold', filter: 'agNumberColumnFilter', sortable: true, width: 110, type: 'numericColumn' },
    { headerName: 'Assessee Code', field: 'assesseeCode', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    { headerName: 'Action', field: 'id', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => { const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action'); if (a === 'edit') this.openEdit(p.data.id); if (a === 'delete') this.confirmDelete(p.data.id); } }
  ];
  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = { theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No records found</p></div>' };

  showModal = false; modalTitle = ''; isSaving = false;
  model: TdsTcsItem = this.emptyModel();
  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}
  ngOnInit(): void { }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true; this.gridApi?.showLoadingOverlay();
    this.api.get<TdsTcsItem[]>('/TDSTCSMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.rowData = r.data ?? []; this.isLoading = false; if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); } this.cdr.detectChanges(); },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }
  openAdd(): void { this.model = this.emptyModel(); this.isEditMode = false; this.modalTitle = 'Add TDS/TCS'; this.showModal = true; }
  openEdit(id: number): void {
    this.api.get<TdsTcsItem>(`/TDSTCSMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          if (this.model.startingDate) this.model.startingDate = this.model.startingDate.substring(0, 10);
          if (this.model.endDate) this.model.endDate = this.model.endDate.substring(0, 10);
          this.isEditMode = true; this.modalTitle = 'Edit TDS/TCS'; this.showModal = true; this.cdr.detectChanges();
        }
      }
    });
  }
  async save(): Promise<void> {
    if (!this.model.name?.trim()) { this.notify.warning('Name is required'); return; }
    if (!this.model.paymentCode?.trim()) { this.notify.warning('Payment Code is required'); return; }
    if (!this.model.sectionCode?.trim()) { this.notify.warning('Section Code is required'); return; }
    if (!this.model.assesseeCode?.trim()) { this.notify.warning('Assessee Code is required'); return; }
    if (this.model.ratePercent < 0 || this.model.ratePercent > 100) { this.notify.warning('Rate % must be between 0 and 100'); return; }
    if (this.model.surchargePercent < 0 || this.model.surchargePercent > 100) { this.notify.warning('Surcharge % must be between 0 and 100'); return; }
    if (this.model.secondaryAndHigherEducationCessPercent < 0 || this.model.secondaryAndHigherEducationCessPercent > 100) { this.notify.warning('Education Cess % must be between 0 and 100'); return; }
    if (this.model.endDate && this.model.startingDate && this.model.endDate < this.model.startingDate) { this.notify.warning('End Date must be greater than or equal to Starting Date'); return; }

    if (this.isEditMode) {
      const proceed = await this.notify.confirm('Changes will be Update on Suppliers Also, If TDS is Selected. Continue?', { title: 'Confirm Update' });
      if (!proceed) return;
    }

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew ? this.api.post<any>('/TDSTCSMaster', this.model) : this.api.put<any>('/TDSTCSMaster', this.model);
    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.isSaving = false; if (r.success) { this.notify.success(r.message); this.showModal = false; this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }
  async confirmDelete(id: number): Promise<void> {
    const yes = await this.notify.confirm('Are you sure you want to delete this record?', { title: 'Confirm Delete' });
    if (!yes) return;
    this.api.delete<any>(`/TDSTCSMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { if (r.success) { this.notify.success('Deleted successfully'); this.loadData(); } else { this.notify.error(r.message); } this.cdr.detectChanges(); },
      error: () => { this.cdr.detectChanges(); }
    });
  }
  closeModal(): void { this.showModal = false; }
  private emptyModel(): TdsTcsItem {
    const today = new Date();
    const endDate = new Date(today.getFullYear(), today.getMonth() + 12, today.getDate());
    return { id: 0, name: '', sectionCode: '', paymentCode: '', ratePercent: 0, surchargePercent: 0, secondaryAndHigherEducationCessPercent: 0, misc: '', status: 'Active', startingDate: today.toISOString().split('T')[0], endDate: endDate.toISOString().split('T')[0], threshold: 0, assesseeCode: '', inUse: false };
  }
}
