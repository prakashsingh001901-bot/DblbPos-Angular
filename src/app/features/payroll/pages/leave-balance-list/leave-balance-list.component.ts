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

interface LeaveBalanceItem {
  leaveBalanceMasterId: number;
  employeeId: number;
  leaveTypeId: number;
  financialYearId: number;
  employeeName: string;
  leaveTypeName: string;
  leaveAccrualType: string;
  entitlementDays: number;
  carryForwardDays: number;
  openingBalance: number;
  earnedDays: number;
  usedDays: number;
  currentBalance: number;
  inProgressLeaveBalance: number;
}

@Component({
  selector: 'app-leave-balance-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './leave-balance-list.component.html',
  styleUrls: ['./leave-balance-list.component.scss']
})
export class LeaveBalanceListComponent implements OnInit, OnDestroy {
  rowData: LeaveBalanceItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  /* ── Lookups ── */
  employeeOptions: SelectOption[] = [];
  leaveTypeOptions: SelectOption[] = [];

  /* ── Grid ── */
  columnDefs: ColDef[] = [
    {
      headerName: 'Employee',
      field: 'employeeName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 170,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.leaveBalanceMasterId))
    },
    {
      headerName: 'Leave Type',
      field: 'leaveTypeName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 130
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
      width: 110,
      cellClass: 'text-right'
    },
    {
      headerName: 'Carry Fwd',
      field: 'carryForwardDays',
      filter: false,
      sortable: true,
      width: 100,
      cellClass: 'text-right'
    },
    {
      headerName: 'Opening',
      field: 'openingBalance',
      filter: false,
      sortable: true,
      width: 100,
      cellClass: 'text-right'
    },
    {
      headerName: 'Earned',
      field: 'earnedDays',
      filter: false,
      sortable: true,
      width: 90,
      cellClass: 'text-right'
    },
    {
      headerName: 'Used',
      field: 'usedDays',
      filter: false,
      sortable: true,
      width: 80,
      cellClass: 'text-right'
    },
    {
      headerName: 'Current Bal',
      field: 'currentBalance',
      filter: false,
      sortable: true,
      width: 110,
      cellClass: 'text-right',
      cellRenderer: (p: any) => {
        const v = p.value ?? 0;
        const cls = v > 0 ? 'balance-positive' : v < 0 ? 'balance-negative' : '';
        return `<span class="${cls}">${v}</span>`;
      }
    },
    {
      headerName: 'In Progress',
      field: 'inProgressLeaveBalance',
      filter: false,
      sortable: true,
      width: 110,
      cellClass: 'text-right'
    },
    {
      headerName: 'Action',
      field: 'leaveBalanceMasterId',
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
        if (a === 'edit') this.openEdit(p.data.leaveBalanceMasterId);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No leave balances found</p></div>'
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
  deleteTarget: LeaveBalanceItem | null = null;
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
      leaveBalanceMasterId: 0,
      employeeId: 0,
      leaveTypeId: 0,
      openingBalance: 0,
      earnedDays: 0,
      usedDays: 0,
      currentBalance: 0
    };
  }

  /* ── Load lookups ── */
  private loadLookups(): void {
    this.api.get<any>('/EmployeeLeaveBalance/employees')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.employeeOptions = (res.data || []).map((e: any) => ({
              value: e.employeeId,
              label: e.employeeName
            }));
          }
        }
      });

    this.api.get<any>('/EmployeeLeaveBalance/leave-types')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.leaveTypeOptions = (res.data || []).map((t: any) => ({
              value: t.id,
              label: t.name
            }));
          }
        }
      });
  }

  /* ── Load grid ── */
  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    this.api.get<any>('/EmployeeLeaveBalance/list')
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
    this.api.get<any>(`/EmployeeLeaveBalance/${id}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            this.model = { ...res.data };
            this.isEditing = true;
            this.showModal = true;
            this.cdr.detectChanges();
          } else {
            this.notify.error(res?.message || 'Balance not found');
          }
        },
        error: () => this.notify.error('Failed to load balance')
      });
  }

  closeModal(): void {
    this.showModal = false;
    this.model = this.emptyModel();
  }

  /* ── Save ── */
  save(): void {
    if (!this.model.employeeId || this.model.employeeId === 0) {
      this.notify.error('Employee is required');
      return;
    }
    if (!this.model.leaveTypeId || this.model.leaveTypeId === 0) {
      this.notify.error('Leave Type is required');
      return;
    }
    if (this.model.openingBalance < 0) {
      this.notify.error('Opening Balance cannot be negative');
      return;
    }
    if (this.model.earnedDays < 0) {
      this.notify.error('Earned Days cannot be negative');
      return;
    }
    if (this.model.usedDays < 0) {
      this.notify.error('Used Days cannot be negative');
      return;
    }
    if (this.model.currentBalance < 0) {
      this.notify.error('Current Balance cannot be negative');
      return;
    }

    this.saving = true;
    const call$ = this.isEditing
      ? this.api.put<any>('/EmployeeLeaveBalance', this.model)
      : this.api.post<any>('/EmployeeLeaveBalance', this.model);

    call$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.saving = false;
        if (res?.success) {
          this.notify.success(this.isEditing ? 'Balance updated successfully' : 'Balance saved successfully');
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

  /* ── Delete ── */
  confirmDelete(item: LeaveBalanceItem): void {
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

    this.api.delete<any>(`/EmployeeLeaveBalance/${this.deleteTarget.leaveBalanceMasterId}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.deleting = false;
          if (res?.success) {
            this.notify.success('Balance deleted successfully');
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
