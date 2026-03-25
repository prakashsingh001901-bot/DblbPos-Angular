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

interface StateItem {
  id: number;
  stateCode: string;
  stateName: string;
  regionId: number;
  regionName: string;
  countryId: number;
  countryName: string;
  referenceNo1: string;
  referenceNo2: string;
  active: boolean;
  inUse: boolean;
}
interface DropdownOption { id: number; regionName?: string; countryName?: string; }

@Component({
  selector: 'app-state-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './state-list.component.html',
  styleUrls: ['./state-list.component.scss']
})
export class StateListComponent implements OnInit, OnDestroy {
  rowData: StateItem[] = [];
  isLoading = true;
  isEditMode = false;
  regions: DropdownOption[] = [];
  countries: DropdownOption[] = [];
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'State Code', field: 'stateCode', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 120,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openEdit(params.data.id)
    },
    { headerName: 'State Name', field: 'stateName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Region', field: 'regionName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 140 },
    { headerName: 'Country', field: 'countryName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 140 },
    { headerName: 'Ref No 1', field: 'referenceNo1', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 110 },
    { headerName: 'Ref No 2', field: 'referenceNo2', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 110 },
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No states found</p></div>'
  };

  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: StateItem = this.emptyModel();
  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}
  ngOnInit(): void { this.loadRegions(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(params: GridReadyEvent): void { this.gridApi = params.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<StateItem[]>('/StateMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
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

  private loadRegions(): void {
    this.api.get<DropdownOption[]>('/StateMaster/regions').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.regions = res.data ?? []; this.cdr.detectChanges(); }
    });
  }

  onRegionChange(): void {
    const r = this.regions.find(x => x.id === Number(this.model.regionId));
    this.model.regionName = r?.regionName ?? '';
    this.model.countryId = 0;
    this.model.countryName = '';
    this.countries = [];
    if (this.model.regionId > 0) {
      this.api.get<DropdownOption[]>(`/StateMaster/countries/${this.model.regionId}`)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => { this.countries = res.data ?? []; this.cdr.detectChanges(); }
        });
    }
  }

  onCountryChange(): void {
    const c = this.countries.find(x => x.id === Number(this.model.countryId));
    this.model.countryName = c?.countryName ?? '';
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.countries = [];
    this.isEditMode = false;
    this.modalTitle = 'Add State';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<StateItem>(`/StateMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data };
          this.isEditMode = true;
          this.modalTitle = 'Edit State';
          this.showModal = true;
          if (this.model.regionId > 0) {
            this.api.get<DropdownOption[]>(`/StateMaster/countries/${this.model.regionId}`)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (r) => { this.countries = r.data ?? []; this.cdr.detectChanges(); }
              });
          }
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.regionId) { this.notify.warning('Please select a region'); return; }
    if (!this.model.countryId) { this.notify.warning('Please select a country'); return; }
    if (!this.model.stateCode?.trim()) { this.notify.warning('State code is required'); return; }
    if (!this.model.stateName?.trim()) { this.notify.warning('State name is required'); return; }

    const r = this.regions.find(x => x.id === Number(this.model.regionId));
    if (r) this.model.regionName = r.regionName ?? '';
    const c = this.countries.find(x => x.id === Number(this.model.countryId));
    if (c) this.model.countryName = c.countryName ?? '';

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/StateMaster', this.model)
      : this.api.put<any>('/StateMaster', this.model);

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
    const confirmed = await this.notify.confirm('Are you sure you want to delete this state?', {
      title: 'Confirm Delete', confirmText: 'Yes, Delete', cancelText: 'No', type: 'danger'
    });
    if (!confirmed) return;

    this.api.delete<any>(`/StateMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete'); }
        this.cdr.detectChanges();
      },
      error: () => { this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): StateItem {
    return { id: 0, stateCode: '', stateName: '', regionId: 0, regionName: '', countryId: 0, countryName: '', referenceNo1: '', referenceNo2: '', active: true, inUse: false };
  }
}
