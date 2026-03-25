import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { ApiService } from '@core/services/api.service';
import { AuthService } from '@core/authentication/auth.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';
import { ConfirmModalComponent } from '@shared/components/confirm-modal/confirm-modal.component';

interface UserZoneMapping {
  userZoneMapId: number;
  email: string;
  warehouseId: number;
  fromZoneId: number;
  toZoneId: number;
  isActive: boolean;
  tenantId: string;
  addedDate: string;
  addedBy: string;
  modifyDate: string | null;
  modifyBy: string | null;
  fromZone: string;
  toZone: string;
  warehouseName: string;
}

interface UserOption { email: string; }
interface WarehouseOption { warehouseId: number; name: string; }
interface ZoneOption { zoneId: number; code: string; }

@Component({
  selector: 'app-user-zone-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent, ConfirmModalComponent],
  templateUrl: './user-zone-mapping.component.html',
  styleUrls: ['./user-zone-mapping.component.scss']
})
export class UserZoneMappingComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private gridApi!: GridApi;

  // Data
  mappings: UserZoneMapping[] = [];
  users: UserOption[] = [];
  warehouses: WarehouseOption[] = [];
  filterZoneCodes: ZoneOption[] = [];
  modalZoneCodes: ZoneOption[] = [];

  // State
  isLoading = true;
  isModalOpen = false;
  isSaving = false;
  showFilters = false;
  isAdmin = false;

  // Filter model
  filterFromDate = '';
  filterToDate = '';
  filterWarehouseId: number | null = null;
  filterFromZoneId: number | null = null;
  filterToZoneId: number | null = null;
  filterEmail: string | null = null;
  filterIsActive: boolean | null = null;
  defaultWarehouseId = 0;

  // Modal model
  model: Partial<UserZoneMapping> = {};

  activeOptions = [
    { value: true, text: 'Active' },
    { value: false, text: 'InActive' }
  ];

  columnDefs: ColDef[] = [
    { headerName: 'Email', field: 'email', filter: 'agTextColumnFilter', sortable: true, minWidth: 180 },
    { headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter', sortable: true, minWidth: 140 },
    { headerName: 'From Zone', field: 'fromZone', filter: 'agTextColumnFilter', sortable: true, minWidth: 110 },
    { headerName: 'To Zone', field: 'toZone', filter: 'agTextColumnFilter', sortable: true, minWidth: 110 },
    { headerName: 'Added By', field: 'addedBy', filter: 'agTextColumnFilter', sortable: true, minWidth: 140 },
    {
      headerName: 'Added Date', field: 'addedDate', filter: 'agTextColumnFilter', sortable: true, minWidth: 140,
      valueFormatter: p => p.value ? new Date(p.value).toLocaleDateString('en-CA') + ' ' + new Date(p.value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''
    },
    { headerName: 'Modified By', field: 'modifyBy', filter: 'agTextColumnFilter', sortable: true, minWidth: 130 },
    {
      headerName: 'Modified Date', field: 'modifyDate', filter: 'agTextColumnFilter', sortable: true, minWidth: 140,
      valueFormatter: p => p.value ? new Date(p.value).toLocaleDateString('en-CA') + ' ' + new Date(p.value).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : ''
    },
    {
      headerName: 'Active', field: 'isActive', filter: false, sortable: true, width: 100,
      cellRenderer: (p: any) => p.value
        ? '<span class="status-badge active" style="cursor:pointer">Active</span>'
        : '<span class="status-badge inactive" style="cursor:pointer">Inactive</span>',
      onCellClicked: (p: any) => this.toggleStatus(p.data)
    },
    {
      headerName: 'Actions', field: 'userZoneMapId', sortable: false, filter: false, width: 100, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.editMapping(p.data.userZoneMapId);
        if (a === 'delete') this.deleteMapping(p.data.userZoneMapId);
      }
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No mappings found</p></div>'
  };

  constructor(
    private api: ApiService,
    private auth: AuthService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.checkAdmin();
    this.loadInitialData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridApi.sizeColumnsToFit();
  }

  private checkAdmin(): void {
    const role = this.auth.getUserRole();
    this.isAdmin = role === 'Admin';
  }

  private loadInitialData(): void {
    this.isLoading = true;

    // Load filter date range
    this.api.get<any>('/UserZoneMapping/filter-date-range')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          if (res?.success && res.data) {
            this.filterFromDate = res.data.fromDate ? new Date(res.data.fromDate).toISOString().split('T')[0] : '';
            this.filterToDate = res.data.toDate ? new Date(res.data.toDate).toISOString().split('T')[0] : '';
          }
          this.loadLookups();
        },
        error: () => this.loadLookups()
      });
  }

  private loadLookups(): void {
    // Load users
    this.api.get<any>('/UserZoneMapping/users')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          if (res?.success) this.users = res.data || [];
          this.cdr.markForCheck();
        }
      });

    // Load warehouses
    this.api.get<any>('/UserZoneMapping/warehouses')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          if (res?.success) this.warehouses = res.data || [];
          this.cdr.markForCheck();
        }
      });

    // Get default warehouse for current user then load data
    const currentEmail = this.auth.getCurrentUser()?.email || '';
    if (currentEmail) {
      this.api.get<any>(`/UserZoneMapping/default-warehouse/${encodeURIComponent(currentEmail)}`)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: res => {
            if (res?.success) {
              this.defaultWarehouseId = res.data || 0;
              this.filterWarehouseId = this.defaultWarehouseId;
            }
            this.loadData();
          },
          error: () => this.loadData()
        });
    } else {
      this.loadData();
    }
  }

  loadData(): void {
    this.isLoading = true;
    const body = {
      fromDate: this.filterFromDate || new Date().toISOString(),
      toDate: this.filterToDate || new Date().toISOString(),
      warehouseId: this.filterWarehouseId || 0,
      fromZoneId: this.filterFromZoneId || 0,
      toZoneId: this.filterToZoneId || 0,
      email: this.filterEmail || null,
      isActiveToSearch: this.filterIsActive
    };

    this.api.post<any>('/UserZoneMapping/list', body)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.mappings = res?.success ? (res.data || []) : [];
          this.isLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.mappings = [];
          this.isLoading = false;
          this.cdr.markForCheck();
        }
      });
  }

  // ─── Filter Actions ───

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onFilterWarehouseChange(warehouseId: number | null): void {
    this.filterWarehouseId = warehouseId;
    this.filterFromZoneId = null;
    this.filterToZoneId = null;
    this.filterZoneCodes = [];
    if (warehouseId && warehouseId > 0) {
      this.api.get<any>(`/UserZoneMapping/zones-by-warehouse/${warehouseId}`)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: res => {
            if (res?.success) this.filterZoneCodes = res.data || [];
            this.cdr.markForCheck();
          }
        });
    }
  }

  onSearch(): void {
    if (!this.permissions.canShow('User Zone Mapping')) {
      this.notify.error("You don't have permission to Show");
      return;
    }
    if (this.filterFromDate && this.filterToDate && new Date(this.filterFromDate) > new Date(this.filterToDate)) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.loadData();
  }

  onReset(): void {
    this.api.get<any>('/UserZoneMapping/filter-date-range')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          if (res?.success && res.data) {
            this.filterFromDate = res.data.fromDate ? new Date(res.data.fromDate).toISOString().split('T')[0] : '';
            this.filterToDate = res.data.toDate ? new Date(res.data.toDate).toISOString().split('T')[0] : '';
          }
          this.resetFilters();
        },
        error: () => this.resetFilters()
      });
  }

  private resetFilters(): void {
    this.filterWarehouseId = this.defaultWarehouseId;
    this.filterFromZoneId = null;
    this.filterToZoneId = null;
    this.filterEmail = null;
    this.filterIsActive = null;
    this.filterZoneCodes = [];
    this.loadData();
  }

  // ─── Modal Actions ───

  showModal(): void {
    if (!this.permissions.canAdd('User Zone Mapping')) {
      this.notify.error("You don't have permission to Add");
      return;
    }
    this.model = {
      userZoneMapId: 0,
      email: '',
      warehouseId: 0,
      fromZoneId: 0,
      toZoneId: 0,
      isActive: true
    };
    this.modalZoneCodes = [];
    this.isModalOpen = true;
    this.cdr.markForCheck();
  }

  editMapping(id: number): void {
    if (!this.permissions.canEdit('User Zone Mapping')) {
      this.notify.error("You don't have permission to Edit");
      return;
    }
    this.api.get<any>(`/UserZoneMapping/${id}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          if (res?.success && res.data) {
            this.model = { ...res.data };
            if (this.model.warehouseId && this.model.warehouseId > 0) {
              this.api.get<any>(`/UserZoneMapping/zones-by-warehouse/${this.model.warehouseId}`)
                .pipe(takeUntil(this.destroy$))
                .subscribe({
                  next: zRes => {
                    this.modalZoneCodes = zRes?.success ? (zRes.data || []) : [];
                    this.isModalOpen = true;
                    this.cdr.markForCheck();
                  },
                  error: () => {
                    this.modalZoneCodes = [];
                    this.isModalOpen = true;
                    this.cdr.markForCheck();
                  }
                });
            } else {
              this.modalZoneCodes = [];
              this.isModalOpen = true;
              this.cdr.markForCheck();
            }
          }
        },
        error: () => this.notify.error('Failed to load mapping')
      });
  }

  closeModal(): void {
    this.isModalOpen = false;
    this.cdr.markForCheck();
  }

  onModalEmailChange(email: string | null): void {
    this.model.email = email || '';
    if (email) {
      this.api.get<any>(`/UserZoneMapping/default-warehouse/${encodeURIComponent(email)}`)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: res => {
            if (res?.success && res.data > 0) {
              this.model.warehouseId = res.data;
              this.onModalWarehouseChange(res.data);
            }
            this.cdr.markForCheck();
          }
        });
    }
  }

  onModalWarehouseChange(warehouseId: number | null): void {
    this.model.warehouseId = warehouseId || 0;
    this.model.fromZoneId = 0;
    this.model.toZoneId = 0;
    this.modalZoneCodes = [];
    if (warehouseId && warehouseId > 0) {
      this.api.get<any>(`/UserZoneMapping/zones-by-warehouse/${warehouseId}`)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: res => {
            this.modalZoneCodes = res?.success ? (res.data || []) : [];
            this.cdr.markForCheck();
          }
        });
    }
  }

  saveMapping(): void {
    if (!this.model.email) {
      this.notify.error('Select User');
      return;
    }
    if (!this.model.warehouseId || this.model.warehouseId <= 0) {
      this.notify.error('Select Warehouse');
      return;
    }
    if (!this.model.fromZoneId || this.model.fromZoneId <= 0) {
      this.notify.error('Select From Zone');
      return;
    }
    if (!this.model.toZoneId || this.model.toZoneId <= 0) {
      this.notify.error('Select To Zone');
      return;
    }

    this.isSaving = true;
    const isNew = !this.model.userZoneMapId || this.model.userZoneMapId === 0;

    if (isNew) {
      if (!this.permissions.canAdd('User Zone Mapping')) {
        this.notify.error("You don't have permission to Add");
        this.isSaving = false;
        return;
      }
      this.api.post<any>('/UserZoneMapping', this.model)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: res => {
            this.isSaving = false;
            if (res?.success) {
              this.notify.success('Created Successfully');
              this.closeModal();
              this.loadData();
            } else {
              this.notify.error(res?.message || 'Failed to save');
            }
            this.cdr.markForCheck();
          },
          error: (err) => {
            this.isSaving = false;
            this.notify.error(err?.error?.message || 'Failed to save');
            this.cdr.markForCheck();
          }
        });
    } else {
      if (!this.permissions.canEdit('User Zone Mapping')) {
        this.notify.error("You don't have permission to Edit");
        this.isSaving = false;
        return;
      }
      this.api.put<any>('/UserZoneMapping', this.model)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: res => {
            this.isSaving = false;
            if (res?.success) {
              this.notify.success('Updated Successfully');
              this.closeModal();
              this.loadData();
            } else {
              this.notify.error(res?.message || 'Failed to update');
            }
            this.cdr.markForCheck();
          },
          error: (err) => {
            this.isSaving = false;
            this.notify.error(err?.error?.message || 'Failed to update');
            this.cdr.markForCheck();
          }
        });
    }
  }

  async deleteMapping(id: number): Promise<void> {
    if (!this.permissions.canDelete('User Zone Mapping')) {
      this.notify.error("You don't have permission to Delete");
      return;
    }
    const confirmed = await this.notify.confirm('Are you sure?', {
      title: 'Confirm Delete',
      confirmText: 'Yes',
      cancelText: 'No',
      type: 'danger'
    });
    if (!confirmed) return;

    this.api.delete<any>(`/UserZoneMapping/${id}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          if (res?.success) {
            this.notify.success('Deleted Successfully');
            this.loadData();
          } else {
            this.notify.error(res?.message || 'Failed to delete');
          }
        },
        error: () => this.notify.error('Failed to delete')
      });
  }

  toggleStatus(item: UserZoneMapping): void {
    if (!this.permissions.canEdit('User Zone Mapping')) {
      this.notify.error("You don't have permission to Edit");
      return;
    }
    const updated = { ...item, isActive: !item.isActive };
    this.api.put<any>('/UserZoneMapping/toggle-status', updated)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          if (res?.success) {
            this.notify.success('Status Updated Successfully');
            this.loadData();
          } else {
            this.notify.error(res?.message || 'Failed to update status');
          }
        },
        error: () => this.notify.error('Failed to update status')
      });
  }
}
