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

interface CommonMasterItem {
  id: number;
  master: string;
  value: string;
  subMasterName: string;
  subMasterId: number;
  subMasterValue: string;
  ledgerId: number;
  active: boolean;
  inUse: boolean;
}

interface LedgerOption { ledgerId: number; ledgerName: string; }

@Component({
  selector: 'app-common-master-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './common-master-list.component.html',
  styleUrls: ['./common-master-list.component.scss']
})
export class CommonMasterListComponent implements OnInit, OnDestroy {
  rowData: CommonMasterItem[] = [];
  isLoading = true;
  isEditMode = false;
  masterOptions: string[] = [];
  subMasters: { value: string; label: string }[] = [];
  subMasterValues: CommonMasterItem[] = [];
  dutiesAndTaxesLedgers: LedgerOption[] = [];
  private gridApi!: GridApi;

  get masterSelectOptions(): { value: string; label: string }[] {
    return this.masterOptions.map(o => ({ value: o, label: o }));
  }

  get subMasterSelectOptions(): { value: string; label: string }[] {
    return this.subMasters;
  }

  get subMasterValueSelectOptions(): { id: number; value: string }[] {
    return this.subMasterValues.map(v => ({ id: v.id, value: v.value }));
  }

  columnDefs: ColDef[] = [
    {
      headerName: 'Master', field: 'master', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 160,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.id)
    },
    { headerName: 'Value', field: 'value', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Sub Master', field: 'subMasterName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    { headerName: 'Sub Value', field: 'subMasterValue', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    {
      headerName: 'Ledger Name', field: 'ledgerId', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150,
      valueGetter: (params: any) => {
        const ledger = this.dutiesAndTaxesLedgers.find(l => l.ledgerId === params.data?.ledgerId);
        return ledger?.ledgerName ?? '';
      }
    },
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No records found</p></div>'
  };

  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: CommonMasterItem = this.emptyModel();
  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}
  ngOnInit(): void { this.loadMasterOptions(); this.loadLedgers(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(params: GridReadyEvent): void { this.gridApi = params.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<CommonMasterItem[]>('/CommonMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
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

  private loadMasterOptions(): void {
    this.api.get<string[]>('/CommonMaster/master-options').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.masterOptions = res.data ?? []; this.cdr.detectChanges(); }
    });
  }

  private loadLedgers(): void {
    this.api.get<LedgerOption[]>('/CommonMaster/duties-taxes-ledgers').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.dutiesAndTaxesLedgers = res.data ?? [];
        this.gridApi?.refreshCells({ force: true });
        this.cdr.detectChanges();
      }
    });
  }

  onMasterChange(): void {
    this.subMasters = [];
    this.subMasterValues = [];
    this.model.subMasterName = '';
    this.model.subMasterId = 0;
    this.model.subMasterValue = '';
    if (this.model.master) {
      this.subMasters = this.masterOptions
        .filter(o => o !== this.model.master)
        .map(o => ({ value: o, label: o }));
    }
  }

  onSubMasterChange(): void {
    this.subMasterValues = [];
    this.model.subMasterId = 0;
    this.model.subMasterValue = '';
    if (this.model.subMasterName) {
      this.api.get<CommonMasterItem[]>(`/CommonMaster/by-master/${encodeURIComponent(this.model.subMasterName)}`)
        .pipe(takeUntil(this.destroy$))
        .subscribe({ next: (res) => { this.subMasterValues = res.data ?? []; this.cdr.detectChanges(); } });
    }
  }

  onSubMasterValueChange(): void {
    const selected = this.subMasterValues.find(v => v.id === Number(this.model.subMasterId));
    this.model.subMasterValue = selected?.value ?? '';
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.subMasters = [];
    this.subMasterValues = [];
    this.isEditMode = false;
    this.modalTitle = 'Add Common Master';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<CommonMasterItem>(`/CommonMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data };
          this.isEditMode = true;
          this.modalTitle = 'Edit Common Master';
          this.showModal = true;
          // Populate subMasters = all options except current master
          this.subMasters = this.masterOptions
            .filter(o => o !== this.model.master)
            .map(o => ({ value: o, label: o }));
          // Load subMasterValues if subMasterName is set
          if (this.model.subMasterName) {
            this.api.get<CommonMasterItem[]>(`/CommonMaster/by-master/${encodeURIComponent(this.model.subMasterName)}`)
              .pipe(takeUntil(this.destroy$))
              .subscribe({ next: (r) => { this.subMasterValues = r.data ?? []; this.cdr.detectChanges(); } });
          } else {
            this.subMasterValues = [];
          }
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.master) { this.notify.warning('Please select a master type'); return; }
    if (!this.model.value?.trim()) { this.notify.warning('Value is required'); return; }
    if (this.model.subMasterName && !this.model.subMasterValue) {
      this.notify.warning('Please select a sub master value'); return;
    }

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/CommonMaster', this.model)
      : this.api.put<any>('/CommonMaster', this.model);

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

    this.api.delete<any>(`/CommonMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete'); }
        this.cdr.detectChanges();
      },
      error: () => { this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): CommonMasterItem {
    return {
      id: 0, master: '', value: '', subMasterName: '', subMasterId: 0,
      subMasterValue: '', ledgerId: 0, active: true, inUse: false
    };
  }
}
