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

interface TaxAreaItem {
  id: number; taxArea: string; countryName: string; countryId: number;
  regionName: string; regionId: number; stateName: string; stateId: number;
  taxRegNo: string; referenceNo1: string; referenceNo2: string;
  active: boolean; inUse: boolean;
}
interface RegionOption { id: number; regionName: string; }
interface CountryOption { id: number; countryName: string; }
interface StateOption { id: number; stateName: string; }

@Component({
  selector: 'app-tax-area-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './tax-area-list.component.html',
  styleUrls: ['./tax-area-list.component.scss']
})
export class TaxAreaListComponent implements OnInit, OnDestroy {
  rowData: TaxAreaItem[] = [];
  isLoading = true;
  isEditMode = false;
  regions: RegionOption[] = [];
  countries: CountryOption[] = [];
  states: StateOption[] = [];
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Tax Area', field: 'taxArea', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.id)
    },
    { headerName: 'Country', field: 'countryName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    { headerName: 'Region', field: 'regionName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    { headerName: 'Tax Reg No', field: 'taxRegNo', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    { headerName: 'Ref No 1', field: 'referenceNo1', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 110 },
    { headerName: 'Ref No 2', field: 'referenceNo2', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 110 },
    {
      headerName: 'Is Active', field: 'active', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => p.value
        ? '<span class="status-badge active">Yes</span>'
        : '<span class="status-badge inactive">No</span>'
    },
    {
      headerName: 'Action', field: 'id', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No tax areas found</p></div>'
  };

  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: TaxAreaItem = this.emptyModel();
  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}
  ngOnInit(): void { this.loadRegions(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<TaxAreaItem[]>('/TaxAreaMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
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
    this.api.get<RegionOption[]>('/TaxAreaMaster/regions').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.regions = res.data ?? []; this.cdr.detectChanges(); }
    });
  }

  onRegionChange(): void {
    const r = this.regions.find(x => x.id === Number(this.model.regionId));
    this.model.regionName = r?.regionName ?? '';
    this.model.countryId = 0;
    this.model.countryName = '';
    this.model.stateId = 0;
    this.model.stateName = '';
    this.countries = [];
    this.states = [];
    if (this.model.regionId > 0) {
      this.api.get<CountryOption[]>(`/TaxAreaMaster/countries/${this.model.regionId}`)
        .pipe(takeUntil(this.destroy$))
        .subscribe({ next: (res) => { this.countries = res.data ?? []; this.cdr.detectChanges(); } });
    }
  }

  onCountryChange(): void {
    const c = this.countries.find(x => x.id === Number(this.model.countryId));
    this.model.countryName = c?.countryName ?? '';
    this.model.stateId = 0;
    this.model.stateName = '';
    this.states = [];
    if (this.model.countryId > 0) {
      this.api.get<StateOption[]>(`/TaxAreaMaster/states/${this.model.countryId}`)
        .pipe(takeUntil(this.destroy$))
        .subscribe({ next: (res) => { this.states = res.data ?? []; this.cdr.detectChanges(); } });
    }
  }

  onStateChange(): void {
    const s = this.states.find(x => x.id === Number(this.model.stateId));
    this.model.stateName = s?.stateName ?? '';
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.countries = [];
    this.states = [];
    this.isEditMode = false;
    this.modalTitle = 'Add Tax Area';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<TaxAreaItem>(`/TaxAreaMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data };
          this.isEditMode = true;
          this.modalTitle = 'Edit Tax Area';
          this.showModal = true;
          if (this.model.regionId > 0) {
            this.api.get<CountryOption[]>(`/TaxAreaMaster/countries/${this.model.regionId}`)
              .pipe(takeUntil(this.destroy$))
              .subscribe({ next: (cr) => { this.countries = cr.data ?? []; this.cdr.detectChanges(); } });
          }
          if (this.model.countryId > 0) {
            this.api.get<StateOption[]>(`/TaxAreaMaster/states/${this.model.countryId}`)
              .pipe(takeUntil(this.destroy$))
              .subscribe({ next: (sr) => { this.states = sr.data ?? []; this.cdr.detectChanges(); } });
          }
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.taxArea?.trim()) { this.notify.warning('Tax Area name is required'); return; }
    if (!this.model.regionId) { this.notify.warning('Please select a region'); return; }
    if (!this.model.countryId) { this.notify.warning('Please select a country'); return; }

    const r = this.regions.find(x => x.id === Number(this.model.regionId));
    if (r) this.model.regionName = r.regionName ?? '';
    const c = this.countries.find(x => x.id === Number(this.model.countryId));
    if (c) this.model.countryName = c.countryName ?? '';
    const s = this.states.find(x => x.id === Number(this.model.stateId));
    if (s) this.model.stateName = s.stateName ?? '';

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/TaxAreaMaster', this.model)
      : this.api.put<any>('/TaxAreaMaster', this.model);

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
    const confirmed = await this.notify.confirm('Are you sure you want to delete this tax area?', {
      title: 'Confirm Delete', confirmText: 'Yes, Delete', cancelText: 'No', type: 'danger'
    });
    if (!confirmed) return;

    this.api.delete<any>(`/TaxAreaMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete'); }
        this.cdr.detectChanges();
      },
      error: () => { this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): TaxAreaItem {
    return {
      id: 0, taxArea: '', countryName: '', countryId: 0, regionName: '', regionId: 0,
      stateName: '', stateId: 0, taxRegNo: '', referenceNo1: '', referenceNo2: '',
      active: true, inUse: false
    };
  }
}
