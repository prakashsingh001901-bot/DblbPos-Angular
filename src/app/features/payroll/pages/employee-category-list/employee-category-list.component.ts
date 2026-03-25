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

interface CategoryItem {
  employeeCategoryId: number;
  name: string;
  code: string;
  isActive: boolean;
}

interface LeaveRuleItem {
  leaveRulesMasterId: number;
  leaveTypeName: string;
  entitlementDays: number;
  carryForwardDays: number;
  maxBalance: number;
  isActive: boolean;
}

@Component({
  selector: 'app-employee-category-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './employee-category-list.component.html',
  styleUrls: ['./employee-category-list.component.scss']
})
export class EmployeeCategoryListComponent implements OnInit, OnDestroy {
  rowData: CategoryItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Name',
      field: 'name',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.employeeCategoryId))
    },
    {
      headerName: 'Code',
      field: 'code',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 120
    },
    {
      headerName: 'Active',
      field: 'isActive',
      filter: false,
      sortable: true,
      width: 100,
      cellRenderer: (p: any) => {
        const checked = p.value ? 'checked' : '';
        return `<div class="toggle-wrapper"><input type="checkbox" class="toggle-checkbox" ${checked} data-action="toggle" /></div>`;
      },
      onCellClicked: (p: any) => {
        const target = p.event?.target as HTMLElement;
        if (target?.closest('[data-action="toggle"]')) {
          this.zone.run(() => this.toggleActive(p.data));
        }
      }
    },
    {
      headerName: 'Action',
      field: 'employeeCategoryId',
      filter: false,
      sortable: false,
      width: 140,
      pinned: 'right',
      cellRenderer: () =>
        `<div class="action-btns">
          <button class="btn-icon edit" data-action="edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button>
          <button class="btn-icon info" data-action="leave" title="Leave Rules"><i class="bi bi-calendar2-check"></i></button>
        </div>`,
      onCellClicked: (p: any) => this.zone.run(() => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.employeeCategoryId);
        if (a === 'delete') this.confirmDelete(p.data.employeeCategoryId);
        if (a === 'leave') this.showLeaveRules(p.data);
      })
    }
  ];

  defaultColDef: ColDef = {
    resizable: true,
    floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy',
    animateRows: true,
    pagination: true,
    paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No categories found</p></div>'
  };

  // Add/Edit modal
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: CategoryItem = this.emptyModel();

  // Delete modal
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // Leave Rules modal
  showLeaveModal = false;
  leaveModalTitle = '';
  leaveRules: LeaveRuleItem[] = [];
  isLoadingLeaveRules = false;

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {}

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<CategoryItem[]>('/EmployeeCategory/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) {
          this.gridApi?.showNoRowsOverlay();
        } else {
          this.gridApi?.hideOverlay();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.model.isActive = true;
    this.modalTitle = 'Add Category';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<CategoryItem>(`/EmployeeCategory/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.modalTitle = 'Edit Category';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.name?.trim()) {
      this.notify.warning('Name is required');
      return;
    }
    if (!this.model.code?.trim()) {
      this.notify.warning('Code is required');
      return;
    }

    this.isSaving = true;
    const isNew = this.model.employeeCategoryId === 0;
    const req$ = isNew
      ? this.api.post<any>('/EmployeeCategory', this.model)
      : this.api.put<any>('/EmployeeCategory', this.model);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) {
          this.notify.success(r.message);
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(r.message);
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSaving = false;
        const msg = err?.error?.message ?? 'Save failed';
        this.notify.error(msg);
        this.cdr.detectChanges();
      }
    });
  }

  toggleActive(item: CategoryItem): void {
    this.api.put<any>(`/EmployeeCategory/toggle-active/${item.employeeCategoryId}`, {}).pipe(takeUntil(this.destroy$)).subscribe({
      next: (r: any) => {
        if (r.success) {
          item.isActive = r.isActive ?? !item.isActive;
          this.notify.success('Updated successfully');
          this.gridApi?.refreshCells({ force: true });
        } else {
          this.notify.error(r.message);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.cdr.detectChanges();
      }
    });
  }

  confirmDelete(id: number): void {
    this.deleteId = id;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/EmployeeCategory/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (r.success) {
          this.notify.success('Deleted successfully');
          this.loadData();
        } else {
          this.notify.error(r.message);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        this.cdr.detectChanges();
      }
    });
  }

  showLeaveRules(item: CategoryItem): void {
    this.leaveModalTitle = `Leave Rules - ${item.name}`;
    this.leaveRules = [];
    this.isLoadingLeaveRules = true;
    this.showLeaveModal = true;
    this.cdr.detectChanges();

    this.api.get<LeaveRuleItem[]>(`/EmployeeCategory/${item.employeeCategoryId}/leave-rules`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.leaveRules = r.data ?? [];
        this.isLoadingLeaveRules = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingLeaveRules = false;
        this.cdr.detectChanges();
      }
    });
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }
  closeLeaveModal(): void { this.showLeaveModal = false; }

  private emptyModel(): CategoryItem {
    return { employeeCategoryId: 0, name: '', code: '', isActive: true };
  }
}
