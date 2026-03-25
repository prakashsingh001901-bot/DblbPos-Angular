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

interface TaxItem {
  taxId: number;
  taxName: string;
  taxTypeId: number;
  taxTypeName: string;
  rate: number;
  isActive: boolean;
}

interface TaxTypeOption {
  id: number;
  value: string;
}

@Component({
  selector: 'app-tax-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './tax-list.component.html',
  styleUrls: ['./tax-list.component.scss']
})
export class TaxListComponent implements OnInit, OnDestroy {
  rowData: TaxItem[] = [];
  isLoading = true;
  isEditMode = false;
  taxTypeOptions: TaxTypeOption[] = [];
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Name', field: 'taxName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.taxId)
    },
    { headerName: 'Tax Type', field: 'taxTypeName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 150 },
    {
      headerName: 'Percentage', field: 'rate', filter: 'agNumberColumnFilter', sortable: true, flex: 1, minWidth: 120,
      type: 'numericColumn',
      valueFormatter: (p: any) => p.value != null ? `${p.value}%` : ''
    },
    {
      headerName: 'Is Active', field: 'isActive', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => p.value
        ? '<span class="status-badge active">Yes</span>'
        : '<span class="status-badge inactive">No</span>'
    },
    {
      headerName: 'Action', field: 'taxId', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.taxId);
        if (a === 'delete') this.confirmDelete(p.data.taxId);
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
  modalTitle = '';
  isSaving = false;
  model: TaxItem = this.emptyModel();
  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}
  ngOnInit(): void { this.loadTaxTypes(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(params: GridReadyEvent): void { this.gridApi = params.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<TaxItem[]>('/Tax/list').pipe(takeUntil(this.destroy$)).subscribe({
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

  private loadTaxTypes(): void {
    this.api.get<TaxTypeOption[]>('/Tax/tax-types').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.taxTypeOptions = (res.data ?? []).map(t => ({ id: t.id, value: t.value })); this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.isEditMode = false;
    this.modalTitle = 'Add Tax';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<TaxItem>(`/Tax/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data };
          this.isEditMode = true;
          this.modalTitle = 'Edit Tax';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  onTaxTypeChange(): void {
    const selected = this.taxTypeOptions.find(t => t.id === Number(this.model.taxTypeId));
    this.model.taxTypeName = selected?.value ?? '';
  }

  save(): void {
    if (!this.model.taxTypeName) { this.notify.warning('Please select a tax type'); return; }
    if (!this.model.taxName?.trim()) { this.notify.warning('Tax name is required'); return; }
    if (this.model.rate == null || this.model.rate < 0) { this.notify.warning('Please enter a valid percentage'); return; }

    this.isSaving = true;
    const isNew = this.model.taxId === 0;
    const req$ = isNew
      ? this.api.post<any>('/Tax', this.model)
      : this.api.put<any>('/Tax', this.model);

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
    const confirmed = await this.notify.confirm('Are you sure you want to delete this tax?', {
      title: 'Confirm Delete', confirmText: 'Yes, Delete', cancelText: 'No', type: 'danger'
    });
    if (!confirmed) return;

    this.api.delete<any>(`/Tax/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): TaxItem {
    return { taxId: 0, taxName: '', taxTypeId: 0, taxTypeName: '', rate: 0, isActive: true };
  }
}
