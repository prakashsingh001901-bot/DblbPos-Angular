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
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface MappingRow {
  id: number;
  userEmail: string;
  groupId: number;
  binId: number;
  salesBinId: number;
  warehouseId: number;
  isConsumable: boolean;
  active: boolean;
  categoryName: string;
  binCode: string;
  salesBinCode: string;
  warehouseName: string;
}

interface MappingForm {
  id: number;
  userEmail: string;
  groupId: number;
  binId: number;
  salesBinId: number;
  warehouseId: number;
  isConsumable: boolean;
  active: boolean;
}

interface UserOption { email: string; }
interface CategoryOption { groupId: number; groupName: string; }
interface WarehouseOption { warehouseId: number; name: string; }
interface BinOption { binId: number; code: string; }

@Component({
  selector: 'app-user-category-bin-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './user-category-bin-mapping.component.html',
  styleUrls: ['./user-category-bin-mapping.component.scss']
})
export class UserCategoryBinMappingComponent implements OnInit, OnDestroy {
  rowData: MappingRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  users: UserOption[] = [];
  categories: CategoryOption[] = [];
  warehouses: WarehouseOption[] = [];
  bins: BinOption[] = [];

  columnDefs: ColDef[] = [
    {
      headerName: 'Category', field: 'categoryName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 140,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openEdit(params.data.id)
    },
    { headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 140 },
    { headerName: 'Purchase Bin', field: 'binCode', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'Sales Bin', field: 'salesBinCode', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'User', field: 'userEmail', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 160 },
    {
      headerName: 'Active', field: 'active', filter: false, sortable: true, width: 80,
      cellRenderer: (params: any) => params.value ? '<i class="bi bi-check-circle-fill text-success"></i>' : '<i class="bi bi-x-circle text-danger"></i>'
    },
    {
      headerName: 'Consumable', field: 'isConsumable', filter: false, sortable: true, width: 100,
      cellRenderer: (params: any) => params.value ? '<i class="bi bi-check-circle-fill text-success"></i>' : '<i class="bi bi-x-circle text-danger"></i>'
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
    paginationPageSizeSelector: [10, 15, 25, 50], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>', overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No mappings found</p></div>'
  };

  showModal = false; modalTitle = 'User Category Bin Mapping'; isSaving = false;
  model: MappingForm = this.emptyModel();
  showDeleteConfirm = false; deleteId = 0; isDeleting = false;

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, public permissions: PermissionService) {}

  ngOnInit(): void { this.loadDropdowns(); }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }
  onGridReady(params: GridReadyEvent): void { this.gridApi = params.api; this.loadData(); }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<MappingRow[]>('/Category/user-category-bin-mapping/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) this.gridApi?.showNoRowsOverlay(); else this.gridApi?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  private loadDropdowns(): void {
    this.api.get<any[]>('/Auth/users/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.users = ((res as any)?.data ?? []).map((u: any) => ({ email: u.email })); this.cdr.detectChanges(); }
    });
    this.api.get<any[]>('/Category/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.categories = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<any[]>('/masterdata/warehouses/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.warehouses = res.data ?? []; this.cdr.detectChanges(); }
    });
  }

  onWarehouseChange(): void {
    this.model.binId = 0;
    this.model.salesBinId = 0;
    this.bins = [];
    if (this.model.warehouseId > 0) {
      this.api.get<BinOption[]>(`/Category/bins-by-warehouse/${this.model.warehouseId}`).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => { this.bins = res.data ?? []; this.cdr.detectChanges(); }
      });
    }
  }

  openAdd(): void {
    if (!this.permissions.require('User Category Bin Mapping', 'add')) return;
    this.model = this.emptyModel();
    this.model.active = true;
    this.bins = [];
    this.modalTitle = 'Add Mapping';
    this.showModal = true;
  }

  openEdit(id: number): void {
    if (!this.permissions.require('User Category Bin Mapping', 'edit')) return;
    this.api.get<MappingForm>(`/Category/user-category-bin-mapping/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data };
          this.modalTitle = 'Edit Mapping';
          this.showModal = true;
          // Load bins for the selected warehouse
          if (this.model.warehouseId > 0) {
            this.api.get<BinOption[]>(`/Category/bins-by-warehouse/${this.model.warehouseId}`).pipe(takeUntil(this.destroy$)).subscribe({
              next: (bRes) => { this.bins = bRes.data ?? []; this.cdr.detectChanges(); }
            });
          }
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    // Validation (matches Blazor Validation())
    if (!this.model.userEmail) { this.notify.warning('User is required'); return; }
    if (this.model.groupId <= 0) { this.notify.warning('Category is required'); return; }
    if (this.model.warehouseId <= 0) { this.notify.warning('Warehouse is required'); return; }
    if (this.model.binId <= 0) { this.notify.warning('Purchase Bin is required'); return; }
    if (this.model.salesBinId <= 0) { this.notify.warning('Sales Bin is required'); return; }

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/Category/user-category-bin-mapping', this.model)
      : this.api.put<any>('/Category/user-category-bin-mapping', this.model);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) {
          this.notify.success(res.message ?? (isNew ? 'Saved successfully' : 'Updated successfully'));
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(res.message ?? 'Operation failed');
        }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('User Category Bin Mapping', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/Category/user-category-bin-mapping/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false; this.showDeleteConfirm = false;
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  private emptyModel(): MappingForm {
    return { id: 0, userEmail: '', groupId: 0, binId: 0, salesBinId: 0, warehouseId: 0, isConsumable: false, active: true };
  }
}
