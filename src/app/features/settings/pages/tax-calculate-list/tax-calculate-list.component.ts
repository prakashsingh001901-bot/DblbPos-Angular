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

interface TaxCalcHeader {
  id: number;
  fromArea: string;
  fromAreaId: number;
  toArea: string;
  toAreaId: number;
  startingDate: string;
  taxType: string;
  taxGroupCode: string;
  taxPercentage: number;
  comparisonOperator: string;
  amount: number;
  active: boolean;
  inUse: boolean;
  taxCalculateMasterLines: TaxCalcLine[];
}

interface TaxCalcLine {
  id: number;
  taxMasterId: number;
  taxComponentType: string;
  taxPercentage: number;
  active: boolean;
}

interface TaxAreaOption { id: number; taxArea: string; }
interface TaxViewOption { taxId: number; taxName: string; taxTypeId: number; taxTypeName: string; rate: number; }
interface TaxComponentItem { id: number; value: string; taxPercent: number; active: boolean; }

@Component({
  selector: 'app-tax-calculate-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './tax-calculate-list.component.html',
  styleUrls: ['./tax-calculate-list.component.scss']
})
export class TaxCalculateListComponent implements OnInit, OnDestroy {
  rowData: TaxCalcHeader[] = [];
  isLoading = true;
  isEditMode = false;
  taxAreas: TaxAreaOption[] = [];
  allTaxes: TaxViewOption[] = [];
  distinctTaxTypes: { taxTypeName: string }[] = [];
  filteredTaxGroupCodes: TaxViewOption[] = [];
  taxComponentTypes: TaxComponentItem[] = [];
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'From Area', field: 'fromArea', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.id)
    },
    { headerName: 'To Area', field: 'toArea', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    {
      headerName: 'Starting Date', field: 'startingDate', filter: 'agTextColumnFilter', sortable: true, width: 130,
      valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString() : ''
    },
    { headerName: 'Tax Type', field: 'taxType', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'Tax Group Code', field: 'taxGroupCode', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    { headerName: 'Tax %', field: 'taxPercentage', filter: 'agNumberColumnFilter', sortable: true, width: 100, type: 'numericColumn' },
    { headerName: 'Operator', field: 'comparisonOperator', filter: false, sortable: true, width: 100 },
    { headerName: 'Amount', field: 'amount', filter: 'agNumberColumnFilter', sortable: true, width: 110, type: 'numericColumn' },
    {
      headerName: 'Is Active', field: 'active', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => p.value
        ? '<span class="status-badge active">Yes</span>'
        : '<span class="status-badge inactive">No</span>'
    },
    {
      headerName: 'Lines', field: 'id', filter: false, sortable: false, width: 80,
      cellRenderer: () => `<button class="btn-icon edit" data-action="lines" title="View Lines"><i class="bi bi-eye"></i></button>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'lines') this.showLineDetailsView(p.data.id);
      }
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No records found</p></div>'
  };

  showModal = false;
  isSaving = false;
  model: TaxCalcHeader = this.emptyModel();

  // Line details edit modal
  showLineModal = false;

  // Line details view modal
  showLineViewModal = false;
  viewLineData: TaxCalcLine[] = [];

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadLookups();
  }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(params: GridReadyEvent): void { this.gridApi = params.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<TaxCalcHeader[]>('/TaxCalculateMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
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

  private loadLookups(): void {
    this.api.get<TaxAreaOption[]>('/TaxAreaMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.taxAreas = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<TaxViewOption[]>('/Tax/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.allTaxes = res.data ?? [];
        const seen = new Set<string>();
        this.distinctTaxTypes = [];
        for (const t of this.allTaxes) {
          if (t.taxTypeName && !seen.has(t.taxTypeName)) {
            seen.add(t.taxTypeName);
            this.distinctTaxTypes.push({ taxTypeName: t.taxTypeName });
          }
        }
        this.cdr.detectChanges();
      }
    });
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.filteredTaxGroupCodes = [];
    this.taxComponentTypes = [];
    this.isEditMode = false;
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<TaxCalcHeader>(`/TaxCalculateMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data };
          if (this.model.startingDate) {
            this.model.startingDate = this.model.startingDate.substring(0, 10);
          }
          this.isEditMode = true;
          // Populate filteredTaxGroupCodes for current TaxType
          this.filteredTaxGroupCodes = this.allTaxes.filter(t => t.taxTypeName === this.model.taxType);
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  onFromAreaChange(): void {
    const area = this.taxAreas.find(a => a.id === Number(this.model.fromAreaId));
    this.model.fromArea = area?.taxArea ?? '';
  }

  onToAreaChange(): void {
    const area = this.taxAreas.find(a => a.id === Number(this.model.toAreaId));
    this.model.toArea = area?.taxArea ?? '';
  }

  onTaxTypeChange(): void {
    this.filteredTaxGroupCodes = [];
    this.model.taxGroupCode = '';
    this.model.taxPercentage = 0;
    this.model.taxCalculateMasterLines = [];
    this.taxComponentTypes = [];
    if (this.model.taxType) {
      this.filteredTaxGroupCodes = this.allTaxes.filter(t => t.taxTypeName === this.model.taxType);
    }
  }

  onTaxGroupCodeChange(): void {
    this.model.taxPercentage = 0;
    this.model.taxCalculateMasterLines = [];
    this.taxComponentTypes = [];
  }

  // Line Details modal — dispatches based on Add/Edit mode per Blazor logic
  openLineDetails(): void {
    if (!this.model.taxType) {
      this.notify.warning('TaxType is Blank');
      return;
    }
    const masterName = 'Tax Component Type';
    const subVal = this.model.taxType;
    this.api.get<any[]>(`/CommonMaster/by-master-and-sub/${encodeURIComponent(masterName)}/${encodeURIComponent(subVal)}`)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          const data = res.data ?? [];
          if (!data.length) {
            this.notify.warning('TaxComponentType Data Not Found');
            return;
          }
          this.taxComponentTypes = data.map((d: any) => ({
            id: d.id,
            value: d.value,
            taxPercent: 0,
            active: false
          }));
          if (this.isEditMode) {
            // Edit mode: map existing line values onto components
            if (this.model.taxCalculateMasterLines?.length) {
              for (const line of this.model.taxCalculateMasterLines) {
                const comp = this.taxComponentTypes.find(c => c.value === line.taxComponentType);
                if (comp) {
                  comp.taxPercent = line.taxPercentage;
                  comp.active = line.active;
                }
              }
            }
          } else {
            // Add mode: start fresh — reset TaxPercentage, all components inactive
            this.model.taxPercentage = 0;
            for (const c of this.taxComponentTypes) {
              c.active = false;
              c.taxPercent = 0;
            }
          }
          this.taxComponentTypes.sort((a, b) => a.value.localeCompare(b.value));
          this.showLineModal = true;
          this.cdr.detectChanges();
        }
      });
  }

  onLinePercentChange(comp: TaxComponentItem): void {
    comp.active = comp.taxPercent > 0;
  }

  saveLine(): void {
    // If not active, reset percent
    for (const c of this.taxComponentTypes) {
      if (!c.active) c.taxPercent = 0;
    }
    const hasNegative = this.taxComponentTypes.some(c => c.taxPercent < 0);
    if (hasNegative) { this.notify.warning('Remove negative values'); return; }
    const sum = this.taxComponentTypes.reduce((s, c) => s + c.taxPercent, 0);
    if (sum < 0) { this.notify.warning('Sum of all cannot be less than 0'); return; }
    if (sum > 100) { this.notify.warning('Sum of all cannot be more than 100'); return; }

    this.model.taxPercentage = sum;
    this.model.taxCalculateMasterLines = this.taxComponentTypes.map(c => ({
      id: 0,
      taxMasterId: this.model.id,
      taxComponentType: c.value,
      taxPercentage: c.taxPercent,
      active: c.active
    }));
    this.showLineModal = false;
  }

  closeLineModal(): void { this.showLineModal = false; }

  // View line details (grid eye icon)
  showLineDetailsView(headerId: number): void {
    this.api.get<TaxCalcLine[]>(`/TaxCalculateMaster/lines/${headerId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.viewLineData = res.data ?? [];
        this.showLineViewModal = true;
        this.cdr.detectChanges();
      }
    });
  }

  closeLineViewModal(): void { this.showLineViewModal = false; this.viewLineData = []; }

  save(): void {
    if (!this.model.comparisonOperator) {
      this.notify.warning('Please Select ComparisonOperator'); return;
    }
    if (!this.model.fromAreaId || Number(this.model.fromAreaId) === 0) {
      this.notify.warning('Please Select FromArea'); return;
    }
    if (!this.model.toAreaId || Number(this.model.toAreaId) === 0) {
      this.notify.warning('Please Select ToArea'); return;
    }
    if (!this.model.startingDate) {
      this.notify.warning('Please select Starting Date'); return;
    }
    if (!this.model.taxType) {
      this.notify.warning('Please select Tax Type'); return;
    }
    if (!this.model.taxGroupCode) {
      this.notify.warning('Please select Tax Group Code'); return;
    }
    if (!this.model.taxCalculateMasterLines?.length) {
      this.notify.warning('Line Data Not Found'); return;
    }

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/TaxCalculateMaster', this.model)
      : this.api.put<any>('/TaxCalculateMaster', this.model);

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
    const confirmed = await this.notify.confirm('Are you sure you want to delete this record?', {
      title: 'Confirm Delete', confirmText: 'Yes, Delete', cancelText: 'No', type: 'danger'
    });
    if (!confirmed) return;

    this.api.delete<any>(`/TaxCalculateMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): TaxCalcHeader {
    const today = new Date().toISOString().substring(0, 10);
    return {
      id: 0, fromArea: '', fromAreaId: 0, toArea: '', toAreaId: 0,
      startingDate: today, taxType: '', taxGroupCode: '', taxPercentage: 0,
      comparisonOperator: '>', amount: 0, active: true, inUse: false,
      taxCalculateMasterLines: []
    };
  }
}
