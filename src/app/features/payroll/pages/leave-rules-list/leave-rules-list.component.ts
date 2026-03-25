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
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

interface LeaveRuleItem {
  leaveRulesMasterId: number;
  employeeCategoryId: number;
  leaveTypeId: number;
  employeeCategoryName: string;
  leaveTypeName: string;
  leaveAccrualType: string;
  entitlementDays: number;
  carryForwardDays: number;
  maxBalance: number;
  monthlyCappingDays: number;
  sandwichCappingDays: number;
  requiresDocument: boolean;
  isActive: boolean;
}

interface CategoryLookup {
  employeeCategoryId: number;
  name: string;
}

interface LeaveTypeLookup {
  id: number;
  name: string;
}

@Component({
  selector: 'app-leave-rules-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './leave-rules-list.component.html',
  styleUrls: ['./leave-rules-list.component.scss']
})
export class LeaveRulesListComponent implements OnInit, OnDestroy {
  rowData: LeaveRuleItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  /* ── Lookups ── */
  categories: CategoryLookup[] = [];
  leaveTypes: LeaveTypeLookup[] = [];
  categoryOptions: SelectOption[] = [];
  leaveTypeOptions: SelectOption[] = [];
  accrualTypeOptions: SelectOption[] = [
    { value: 'Fixed', label: 'Fixed' },
    { value: 'Monthly', label: 'Monthly' },
    { value: 'Quarterly', label: 'Quarterly' },
    { value: 'HalfYearly', label: 'Half Yearly' },
    { value: 'Yearly', label: 'Yearly' }
  ];

  /* ── Grid ── */
  columnDefs: ColDef[] = [
    {
      headerName: 'Category',
      field: 'employeeCategoryName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 160,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.leaveRulesMasterId))
    },
    {
      headerName: 'Leave Type',
      field: 'leaveTypeName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 150
    },
    {
      headerName: 'Accrual Type',
      field: 'leaveAccrualType',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 120
    },
    {
      headerName: 'Entitlement',
      field: 'entitlementDays',
      filter: false,
      sortable: true,
      width: 120,
      cellClass: 'text-right'
    },
    {
      headerName: 'Carry Fwd',
      field: 'carryForwardDays',
      filter: false,
      sortable: true,
      width: 110,
      cellClass: 'text-right'
    },
    {
      headerName: 'Max Bal',
      field: 'maxBalance',
      filter: false,
      sortable: true,
      width: 100,
      cellClass: 'text-right'
    },
    {
      headerName: 'Monthly Cap',
      field: 'monthlyCappingDays',
      filter: false,
      sortable: true,
      width: 115,
      cellClass: 'text-right'
    },
    {
      headerName: 'Sandwich Cap',
      field: 'sandwichCappingDays',
      filter: false,
      sortable: true,
      width: 125,
      cellClass: 'text-right'
    },
    {
      headerName: 'Active',
      field: 'isActive',
      filter: false,
      sortable: true,
      width: 100,
      cellRenderer: (p: any) => {
        const label = p.value ? 'Active' : 'Inactive';
        const cls = p.value ? 'active' : 'inactive';
        return `<span class="status-badge ${cls}">${label}</span>`;
      }
    },
    {
      headerName: 'Action',
      field: 'leaveRulesMasterId',
      filter: false,
      sortable: false,
      width: 120,
      pinned: 'right',
      cellRenderer: () =>
        `<div class="action-btns">
          <button class="btn-icon edit" data-action="edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button>
        </div>`,
      onCellClicked: (p: any) => this.zone.run(() => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.leaveRulesMasterId);
        if (a === 'delete') this.confirmDelete(p.data);
      })
    }
  ];

  gridOptions: GridOptions = {
    theme: 'legacy',
    animateRows: true,
    pagination: true,
    paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No leave rules found</p></div>'
  };

  defaultColDef: ColDef = {
    resizable: true,
    floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  /* ── Modal state ── */
  showModal = false;
  isEditing = false;
  saving = false;
  model: any = this.emptyModel();

  /* ── Delete ── */
  showDeleteModal = false;
  deleteTarget: LeaveRuleItem | null = null;
  deleting = false;

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  private emptyModel(): any {
    return {
      leaveRulesMasterId: 0,
      employeeCategoryId: 0,
      leaveTypeId: 0,
      leaveAccrualType: 'Fixed',
      entitlementDays: 0,
      carryForwardDays: 0,
      maxBalance: 0,
      monthlyCappingDays: 0,
      sandwichCappingDays: 0,
      requiresDocument: false,
      isActive: true
    };
  }

  /* ── Load lookups ── */
  private loadLookups(): void {
    this.api.get<any>('/EmployeeCategoryLeaveRules/categories')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.categories = res.data || [];
            this.categoryOptions = this.categories.map(c => ({
              value: c.employeeCategoryId,
              label: c.name
            }));
          }
        }
      });

    this.api.get<any>('/EmployeeCategoryLeaveRules/leave-types')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.leaveTypes = res.data || [];
            this.leaveTypeOptions = this.leaveTypes.map(t => ({
              value: t.id,
              label: t.name
            }));
          }
        }
      });
  }

  /* ── Load grid ── */
  private loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    this.api.get<any>('/EmployeeCategoryLeaveRules/list')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.rowData = res?.success ? (res.data || []) : [];
          this.isLoading = false;
          if (!this.rowData.length) this.gridApi?.showNoRowsOverlay();
          else this.gridApi?.hideOverlay();
          this.cdr.detectChanges();
        },
        error: () => {
          this.rowData = [];
          this.isLoading = false;
          this.gridApi?.showNoRowsOverlay();
          this.cdr.detectChanges();
        }
      });
  }

  /* ── Add / Edit ── */
  openAdd(): void {
    this.model = this.emptyModel();
    this.isEditing = false;
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<any>(`/EmployeeCategoryLeaveRules/${id}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            this.model = { ...res.data };
            this.isEditing = true;
            this.showModal = true;
            this.cdr.detectChanges();
          } else {
            this.notify.error(res?.message || 'Rule not found');
          }
        },
        error: () => this.notify.error('Failed to load rule')
      });
  }

  closeModal(): void {
    this.showModal = false;
    this.model = this.emptyModel();
  }

  /* ── Save ── */
  save(): void {
    // Validation
    if (!this.model.employeeCategoryId || this.model.employeeCategoryId === 0) {
      this.notify.error('Employee Category is required');
      return;
    }
    if (!this.model.leaveTypeId || this.model.leaveTypeId === 0) {
      this.notify.error('Leave Type is required');
      return;
    }
    if (!this.model.leaveAccrualType) {
      this.notify.error('Leave Accrual Type is required');
      return;
    }
    if (this.model.entitlementDays < 0) {
      this.notify.error('Entitlement Days cannot be negative');
      return;
    }
    if (this.model.carryForwardDays < 0) {
      this.notify.error('Carry Forward Days cannot be negative');
      return;
    }
    if (this.model.maxBalance < 0) {
      this.notify.error('Max Balance cannot be negative');
      return;
    }
    if (this.model.maxBalance < this.model.entitlementDays) {
      this.notify.error('Max Balance cannot be less than Entitlement Days');
      return;
    }
    if (this.model.monthlyCappingDays < 0) {
      this.notify.error('Monthly Capping Days cannot be negative');
      return;
    }
    if (this.model.sandwichCappingDays < 0) {
      this.notify.error('Sandwich Capping Days cannot be negative');
      return;
    }

    this.saving = true;
    const call$ = this.isEditing
      ? this.api.put<any>('/EmployeeCategoryLeaveRules', this.model)
      : this.api.post<any>('/EmployeeCategoryLeaveRules', this.model);

    call$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.saving = false;
        if (res?.success) {
          this.notify.success(this.isEditing ? 'Rule updated successfully' : 'Rule saved successfully');
          this.closeModal();
          this.loadData();
        } else {
          this.notify.error(res?.message || 'Failed to save');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.saving = false;
        this.notify.error(err?.error?.message || 'Failed to save');
        this.cdr.detectChanges();
      }
    });
  }

  /* ── Toggle active ── */
  toggleActive(item: LeaveRuleItem): void {
    this.api.put<any>(`/EmployeeCategoryLeaveRules/toggle-active/${item.leaveRulesMasterId}`, {})
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            item.isActive = !item.isActive;
            this.gridApi?.refreshCells({ force: true });
            this.notify.success('Status updated');
          } else {
            this.notify.error(res?.message || 'Failed to update');
          }
        },
        error: () => this.notify.error('Failed to update status')
      });
  }

  /* ── Delete ── */
  confirmDelete(item: LeaveRuleItem): void {
    this.deleteTarget = item;
    this.showDeleteModal = true;
  }

  cancelDelete(): void {
    this.showDeleteModal = false;
    this.deleteTarget = null;
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget || this.deleting) return;
    this.deleting = true;

    this.api.delete<any>(`/EmployeeCategoryLeaveRules/${this.deleteTarget.leaveRulesMasterId}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.deleting = false;
          if (res?.success) {
            this.notify.success('Rule deleted successfully');
            this.cancelDelete();
            this.loadData();
          } else {
            this.notify.error(res?.message || 'Failed to delete');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.deleting = false;
          this.notify.error('Failed to delete');
          this.cdr.detectChanges();
        }
      });
  }
}
