import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { FinancialBusinessPostingGroupService, BusinessPostingGroupItem } from '../../../settings/services/financial-business-posting-group.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface CategoryOption {
  attributeCategoryNameID: number;
  attributeCategoryName: string;
}

@Component({
  selector: 'app-financial-business-posting-group-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './financial-business-posting-group-list.component.html',
  styleUrls: ['./financial-business-posting-group-list.component.scss']
})
export class FinancialBusinessPostingGroupListComponent implements OnInit, OnDestroy {
  rowData: any[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  categoryOptions: { value: number; label: string }[] = [];
  private categoryMap = new Map<number, string>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Name', field: 'financialBusinessPostingGroupName', filter: 'agTextColumnFilter',
      sortable: true, flex: 3, minWidth: 250,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.financialBusinessPostingGroupId)
    },
    {
      headerName: 'Attribute Category', field: 'attributeCategoryNameId', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200,
      valueGetter: (p: any) => this.categoryMap.get(p.data?.attributeCategoryNameId) ?? ''
    },
    {
      headerName: 'Active', field: 'isActive', filter: false, sortable: true, width: 100,
      cellRenderer: (p: any) => p.value
        ? '<span class="status-badge active">Yes</span>'
        : '<span class="status-badge inactive">No</span>'
    },
    {
      headerName: 'Action', field: 'financialBusinessPostingGroupId', filter: false, sortable: false,
      width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement)
          .closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(p.data.financialBusinessPostingGroupId);
        if (action === 'delete') this.confirmDelete(p.data.financialBusinessPostingGroupId);
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No business posting groups found</p></div>'
  };

  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: BusinessPostingGroupItem = this.emptyModel();

  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  constructor(
    private service: FinancialBusinessPostingGroupService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    forkJoin({
      list: this.service.getAll(),
      lookups: this.service.getLookups()
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        // Build category map
        const categories: CategoryOption[] = res.lookups?.data ?? [];
        this.categoryMap.clear();
        this.categoryOptions = categories.map(c => ({
          value: c.attributeCategoryNameID,
          label: c.attributeCategoryName
        }));
        categories.forEach(c => this.categoryMap.set(c.attributeCategoryNameID, c.attributeCategoryName));

        this.rowData = res.list.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) this.gridApi?.showNoRowsOverlay();
        else this.gridApi?.hideOverlay();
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
    if (!this.permissions.canAdd('Financial Business Posting Setup')) return;
    this.model = this.emptyModel();
    this.modalTitle = 'Financial Business Posting Setup';
    this.showModal = true;
  }

  openEdit(id: number): void {
    if (!this.permissions.canEdit('Financial Business Posting Setup')) return;
    this.service.getById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.modalTitle = 'Financial Business Posting Setup';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.financialBusinessPostingGroupName?.trim()) {
      this.notify.warning('Name is required');
      return;
    }
    if (!this.model.attributeCategoryNameId || this.model.attributeCategoryNameId <= 0) {
      this.notify.warning('Attribute Category is required');
      return;
    }
    this.isSaving = true;
    const isNew = this.model.financialBusinessPostingGroupId === 0;
    const req$ = isNew
      ? this.service.save(this.model)
      : this.service.update(this.model);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) {
          this.notify.success(r.message || 'Saved successfully');
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(r.message || 'Save failed');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Financial Business Posting Setup', 'delete')) return;
    this.deleteId = id;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.service.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (r.success) {
          this.notify.success('Deleted successfully');
          this.loadData();
        } else {
          this.notify.error(r.message || 'Cannot delete');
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

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  private emptyModel(): BusinessPostingGroupItem {
    return { financialBusinessPostingGroupId: 0, financialBusinessPostingGroupName: '', attributeCategoryNameId: 0, isActive: true };
  }
}
