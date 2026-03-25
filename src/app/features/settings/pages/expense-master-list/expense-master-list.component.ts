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

interface ExpenseSubType {
  expenseSubtypeID: number;
  expenseSubtype: string;
  expenseTypeID: number;
  ledgerId: number;
  active: boolean;
}

interface ExpenseType {
  expenseTypeID: number;
  expenseType: string;
  active: boolean;
  expenseSubTypes: ExpenseSubType[];
}

interface LedgerOption { ledgerId: number; ledgerName: string; }

@Component({
  selector: 'app-expense-master-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './expense-master-list.component.html',
  styleUrls: ['./expense-master-list.component.scss']
})
export class ExpenseMasterListComponent implements OnInit, OnDestroy {
  rowData: ExpenseType[] = [];
  isLoading = true;
  private gridApi!: GridApi;

  /* ── Lookups ── */
  ledgers: LedgerOption[] = [];

  /* ── Main grid columns ── */
  columnDefs: ColDef[] = [
    { headerName: 'Expense Type', field: 'expenseType', filter: 'agTextColumnFilter', sortable: true, flex: 3, minWidth: 250,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.expenseTypeID) },
    { headerName: 'Is Active', field: 'active', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => p.value ? '<span class="status-badge active">Yes</span>' : '<span class="status-badge inactive">No</span>' },
    { headerName: 'Expense SubTypes', filter: false, sortable: false, width: 160,
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="view-sub" title="View SubTypes"><i class="bi bi-eye"></i></button><button class="btn-icon edit" data-action="add-sub" title="Add SubType"><i class="bi bi-plus-lg"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'view-sub') this.showSubTypeList(p.data);
        if (a === 'add-sub') this.openAddSubType(p.data);
      }
    },
    { headerName: 'Action', field: 'expenseTypeID', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.expenseTypeID);
        if (a === 'delete') this.confirmDelete(p.data.expenseTypeID);
      }
    }
  ];
  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No expense types found</p></div>'
  };

  /* ── Expense Type modal ── */
  showModal = false;
  modalTitle = '';
  isSaving = false;
  isEditMode = false;
  model: any = this.emptyModel();

  /* ── SubType List modal ── */
  showSubTypeListModal = false;
  subTypeListData: ExpenseSubType[] = [];

  subTypeListColDefs: ColDef[] = [
    { headerName: 'Expense Sub Type', field: 'expenseSubtype', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEditSubType(p.data.expenseSubtypeID) },
    { headerName: 'Ledger', field: 'ledgerId', filter: false, sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (p: any) => {
        const l = this.ledgers.find(x => x.ledgerId === p.value);
        return l ? l.ledgerName : (p.value || '');
      }
    },
    { headerName: 'Is Active', field: 'active', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => p.value ? '<span class="status-badge active">Yes</span>' : '<span class="status-badge inactive">No</span>' },
    { headerName: 'Action', field: 'expenseSubtypeID', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit-sub" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete-sub" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit-sub') this.openEditSubType(p.data.expenseSubtypeID);
        if (a === 'delete-sub') this.confirmDeleteSubType(p.data);
      }
    }
  ];
  subTypeGridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 10,
    paginationPageSizeSelector: [10, 25, 50], domLayout: 'normal', suppressCellFocus: true,
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No sub types found</p></div>'
  };

  /* ── SubType Add/Edit modal ── */
  showSubTypeModal = false;
  subTypeModalTitle = '';
  isSavingSubType = false;
  isEditSubType = false;
  subTypeModel: any = this.emptySubType();
  private currentExpenseTypeID = 0;

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void { this.loadLedgers(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }

  /* ── Data Loading ── */
  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<ExpenseType[]>('/ExpenseMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  loadLedgers(): void {
    this.api.get<LedgerOption[]>('/ExpenseMaster/expense-ledgers').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.ledgers = r.data ?? []; }
    });
  }

  /* ── Expense Type CRUD ── */
  openAdd(): void {
    this.model = this.emptyModel();
    this.isEditMode = false;
    this.modalTitle = 'Expense Master';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<any>(`/ExpenseMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.isEditMode = true;
          this.modalTitle = 'Expense Master';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.expenseType?.trim()) { this.notify.warning('Expense Type is required'); return; }
    this.isSaving = true;
    const isNew = this.model.expenseTypeID === 0;
    const req$ = isNew
      ? this.api.post<any>('/ExpenseMaster', this.model)
      : this.api.put<any>('/ExpenseMaster', this.model);
    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) { this.notify.success(r.message); this.showModal = false; this.loadData(); }
        else { this.notify.error(r.message); }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  async confirmDelete(id: number): Promise<void> {
    const ok = await this.notify.confirm('Are you sure you want to delete this expense type?', { title: 'Expense Master' });
    if (!ok) return;
    this.api.delete<any>(`/ExpenseMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) { this.notify.success(r.message); this.loadData(); }
        else { this.notify.error(r.message); }
        this.cdr.detectChanges();
      }
    });
  }

  closeModal(): void { this.showModal = false; }

  /* ── SubType List Modal ── */
  showSubTypeList(item: ExpenseType): void {
    this.currentExpenseTypeID = item.expenseTypeID;
    this.subTypeListData = item.expenseSubTypes ?? [];
    this.showSubTypeListModal = true;
  }

  closeSubTypeListModal(): void { this.showSubTypeListModal = false; this.subTypeListData = []; }

  /* ── SubType Add/Edit Modal ── */
  openAddSubType(item: ExpenseType): void {
    this.currentExpenseTypeID = item.expenseTypeID;
    this.subTypeModel = this.emptySubType();
    this.subTypeModel.expenseTypeID = item.expenseTypeID;
    this.isEditSubType = false;
    this.subTypeModalTitle = 'SubType / Add';
    this.showSubTypeModal = true;
  }

  openEditSubType(id: number): void {
    this.api.get<any>(`/ExpenseMaster/subtype/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.subTypeModel = { ...r.data };
          this.isEditSubType = true;
          this.subTypeModalTitle = 'SubType / Edit';
          this.showSubTypeModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  saveSubType(): void {
    if (!this.subTypeModel.expenseSubtype?.trim()) { this.notify.warning('Expense SubType is required'); return; }
    this.isSavingSubType = true;
    const isNew = this.subTypeModel.expenseSubtypeID === 0;
    const req$ = isNew
      ? this.api.post<any>('/ExpenseMaster/subtype', this.subTypeModel)
      : this.api.put<any>('/ExpenseMaster/subtype', this.subTypeModel);
    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSavingSubType = false;
        if (r.success) {
          this.notify.success(r.message);
          this.showSubTypeModal = false;
          this.loadData();
          this.refreshSubTypeList();
        } else { this.notify.error(r.message); }
        this.cdr.detectChanges();
      },
      error: () => { this.isSavingSubType = false; this.cdr.detectChanges(); }
    });
  }

  async confirmDeleteSubType(item: ExpenseSubType): Promise<void> {
    const ok = await this.notify.confirm('Are you sure you want to delete this sub type?', { title: 'Expense SubType' });
    if (!ok) return;
    this.api.delete<any>(`/ExpenseMaster/subtype/${item.expenseSubtypeID}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) {
          this.notify.success(r.message);
          this.loadData();
          this.refreshSubTypeList();
        } else { this.notify.error(r.message); }
        this.cdr.detectChanges();
      }
    });
  }

  closeSubTypeModal(): void { this.showSubTypeModal = false; }

  /* ── Helpers ── */
  private refreshSubTypeList(): void {
    setTimeout(() => {
      const parent = this.rowData.find(x => x.expenseTypeID === this.currentExpenseTypeID);
      if (parent) { this.subTypeListData = parent.expenseSubTypes ?? []; }
      this.cdr.detectChanges();
    }, 300);
  }

  private emptyModel(): any { return { expenseTypeID: 0, expenseType: '', active: true }; }
  private emptySubType(): any { return { expenseSubtypeID: 0, expenseSubtype: '', expenseTypeID: 0, ledgerId: 0, active: true }; }
}
