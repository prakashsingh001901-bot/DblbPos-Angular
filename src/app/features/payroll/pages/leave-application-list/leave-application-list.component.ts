import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import { catchError, takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { LeaveApplicationService, LeaveApplicationItem, CurrentEmployee } from '../../services/leave-application.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-leave-application-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './leave-application-list.component.html',
  styleUrls: ['./leave-application-list.component.scss']
})
export class LeaveApplicationListComponent implements OnInit, OnDestroy {
  isLoading = true;
  activeTab: 'requested' | 'assigned' = 'requested';
  showFilters = false;

  /* ── Current Employee ── */
  employee!: CurrentEmployee;

  /* ── Grid Data ── */
  requestedRows: LeaveApplicationItem[] = [];
  assignedRows: LeaveApplicationItem[] = [];
  filteredRequested: LeaveApplicationItem[] = [];
  filteredAssigned: LeaveApplicationItem[] = [];

  private gridApiRequested!: GridApi;
  private gridApiAssigned!: GridApi;
  private destroy$ = new Subject<void>();

  /* ── Filters ── */
  filterFromDate = '';
  filterToDate = '';
  filterLeaveTypeId = 0;
  filterStatus = '';
  filterDateRange = 7;

  leaveTypeOptions: SelectOption[] = [];

  statusOptions = [
    { label: '-- All --', value: '' },
    { label: 'Pending', value: 'Pending' },
    { label: 'Approved', value: 'Approved' },
    { label: 'Rejected', value: 'Rejected' }
  ];

  /* ── Reject Modal ── */
  showRejectModal = false;
  rejectReason = '';
  rejectAppId = 0;

  /* ── Grid Columns ── */
  requestedCols: ColDef[] = [
    {
      headerName: 'App No',
      field: 'applicationNo',
      flex: 1,
      minWidth: 120,
      filter: 'agTextColumnFilter',
      cellRenderer: (p: any) => `<a class="cell-link" data-action="view-requested">${p.value ?? ''}</a>`
    },
    { headerName: 'Leave Type', field: 'leaveTypeName', flex: 1, minWidth: 130, filter: 'agTextColumnFilter' },
    {
      headerName: 'Start Date', field: 'startDate', flex: 1, minWidth: 110, filter: 'agTextColumnFilter',
      valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''
    },
    {
      headerName: 'End Date', field: 'endDate', flex: 1, minWidth: 110, filter: 'agTextColumnFilter',
      valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''
    },
    { headerName: 'Days', field: 'totalDays', flex: 0.6, minWidth: 70, filter: 'agNumberColumnFilter' },
    { headerName: 'Reason', field: 'reason', flex: 1.5, minWidth: 150, filter: 'agTextColumnFilter' },
    {
      headerName: 'Status', field: 'status', flex: 0.8, minWidth: 100, filter: 'agTextColumnFilter',
      cellRenderer: (p: any) => {
        const v = (p.value || '').toLowerCase();
        let cls = 'inactive';
        if (v === 'approved') cls = 'active';
        else if (v === 'rejected') cls = 'inactive';
        else if (v === 'pending') cls = 'pending';
        return `<span class="status-badge ${cls}">${p.value || ''}</span>`;
      }
    }
  ];

  assignedCols: ColDef[] = [
    {
      headerName: 'App No',
      field: 'applicationNo',
      flex: 1,
      minWidth: 120,
      filter: 'agTextColumnFilter',
      cellRenderer: (p: any) => `<a class="cell-link" data-action="view-assigned">${p.value ?? ''}</a>`
    },
    { headerName: 'Employee', field: 'employeeName', flex: 1.2, minWidth: 140, filter: 'agTextColumnFilter' },
    { headerName: 'Leave Type', field: 'leaveTypeName', flex: 1, minWidth: 130, filter: 'agTextColumnFilter' },
    {
      headerName: 'Start Date', field: 'startDate', flex: 1, minWidth: 110, filter: 'agTextColumnFilter',
      valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''
    },
    {
      headerName: 'End Date', field: 'endDate', flex: 1, minWidth: 110, filter: 'agTextColumnFilter',
      valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''
    },
    { headerName: 'Days', field: 'totalDays', flex: 0.6, minWidth: 70, filter: 'agNumberColumnFilter' },
    {
      headerName: 'Status', field: 'status', flex: 0.8, minWidth: 100, filter: 'agTextColumnFilter',
      cellRenderer: (p: any) => {
        const v = (p.value || '').toLowerCase();
        let cls = 'inactive';
        if (v === 'approved') cls = 'active';
        else if (v === 'rejected') cls = 'inactive';
        else if (v === 'pending') cls = 'pending';
        return `<span class="status-badge ${cls}">${p.value || ''}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'leaveApplicationMasterId', flex: 0.8, minWidth: 120,
      filter: false, sortable: false, pinned: 'right',
      cellRenderer: (p: any) => {
        const status = (p.data?.status || '').toLowerCase();
        if (status !== 'pending') return '';
        return `<span class="action-btns">
          <button class="btn-icon text-success" data-action="approve" title="Approve"><i class="bi bi-check-circle"></i></button>
          <button class="btn-icon text-danger" data-action="reject" title="Reject"><i class="bi bi-x-circle"></i></button>
        </span>`;
      }
    }
  ];

  defaultColDef: ColDef = {
    sortable: true,
    resizable: true,
    floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy',
    animateRows: true,
    pagination: true,
    paginationPageSize: 15,
    paginationPageSizeSelector: [15, 30, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No records found</p></div>'
  };

  constructor(
    private svc: LeaveApplicationService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.loadInitial();
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /* ── Initial Load ── */
  private loadInitial(): void {
    forkJoin({
      emp: this.svc.getCurrentEmployee(),
      types: this.svc.getLeaveTypes(),
      lookups: this.svc.getSearchLookups().pipe(catchError(() => of({ success: true, data: { filterDateRange: 7 } })))
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (!res.emp?.success) {
          this.notify.warning('Employee not found for current user.');
          this.isLoading = false;
          this.cdr.detectChanges();
          return;
        }
        this.employee = res.emp.data;
        if (res.types?.success) {
          this.leaveTypeOptions = [
            { label: '-- All --', value: 0 },
            ...(res.types.data || []).map((t: any) => ({ label: t.name, value: t.id }))
          ];
        }
        if (res.lookups?.success && res.lookups.data?.filterDateRange) {
          this.filterDateRange = res.lookups.data.filterDateRange;
        }
        this.resetFilterDefaults();
        this.loadData();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadData(): void {
    if (!this.employee) return;
    forkJoin({
      requested: this.svc.getRequested(this.employee.employeeId),
      assigned: this.svc.getAssigned(this.employee.employeeId)
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.requestedRows = res.requested?.success ? res.requested.data : [];
        this.assignedRows = res.assigned?.success ? res.assigned.data : [];
        this.filteredRequested = [...this.requestedRows];
        this.filteredAssigned = [...this.assignedRows];
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /* ── Filters ── */
  applyFilters(): void {
    const from = this.filterFromDate || '';
    const to = this.filterToDate || '';

    const filterFn = (list: LeaveApplicationItem[]): LeaveApplicationItem[] => {
      return list.filter(r => {
        const start = (r.startDate || '').substring(0, 10);
        const end = (r.endDate || '').substring(0, 10);
        if (from && end < from) return false;
        if (to && start > to) return false;
        if (this.filterLeaveTypeId && r.leaveTypeId !== this.filterLeaveTypeId) return false;
        if (this.filterStatus && r.status !== this.filterStatus) return false;
        return true;
      });
    };

    this.filteredRequested = filterFn(this.requestedRows);
    this.filteredAssigned = filterFn(this.assignedRows);
    this.cdr.detectChanges();
  }

  resetFilters(): void {
    this.resetFilterDefaults();
    this.loadData();
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    this.filterToDate = this.toISODate(now);
    this.filterFromDate = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterLeaveTypeId = 0;
    this.filterStatus = '';
  }

  private toISODate(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /* ── Tab Switch ── */
  switchTab(tab: 'requested' | 'assigned'): void {
    this.activeTab = tab;
    this.cdr.detectChanges();
  }

  /* ── Search (re-fetch + filter for active tab, matching Blazor LoadGrid) ── */
  searchData(): void {
    if (!this.employee) return;
    this.isLoading = true;
    this.cdr.detectChanges();

    const fetch$ = this.activeTab === 'requested'
      ? this.svc.getRequested(this.employee.employeeId)
      : this.svc.getAssigned(this.employee.employeeId);

    fetch$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const data: LeaveApplicationItem[] = res?.success ? res.data : [];
        if (this.activeTab === 'requested') {
          this.requestedRows = data;
        } else {
          this.assignedRows = data;
        }
        this.applyFilters();
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  /* ── Grid Events ── */
  onGridReadyRequested(event: GridReadyEvent): void {
    this.gridApiRequested = event.api;
  }

  onGridReadyAssigned(event: GridReadyEvent): void {
    this.gridApiAssigned = event.api;
  }

  onCellClicked(event: any): void {
    const action = event.event?.target?.closest('[data-action]')?.getAttribute('data-action');
    if (!action) return;
    const data = event.data as LeaveApplicationItem;

    this.zone.run(() => {
      switch (action) {
        case 'view-requested':
          this.router.navigate(['/app/payroll/employee-leaveApplication'], {
            queryParams: { appNo: data.applicationNo, mode: 'requested' }
          });
          break;
        case 'view-assigned':
          this.router.navigate(['/app/payroll/employee-leaveApplication'], {
            queryParams: { appNo: data.applicationNo, mode: 'assigned' }
          });
          break;
        case 'approve':
          this.approveLeave(data);
          break;
        case 'reject':
          this.openRejectModal(data);
          break;
      }
    });
  }

  /* ── Approve / Reject ── */
  approveLeave(item: LeaveApplicationItem): void {
    this.notify.confirm('Are you sure you want to approve this leave?').then(ok => {
      if (!ok) return;
      this.svc.approve(item.leaveApplicationMasterId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            if (res?.success) {
              this.notify.success(res.message || 'Leave approved.');
              this.loadData();
            } else {
              this.notify.error(res?.message || 'Failed to approve.');
            }
          },
          error: () => this.notify.error('Failed to approve.')
        });
    });
  }

  openRejectModal(item: LeaveApplicationItem): void {
    this.rejectAppId = item.leaveApplicationMasterId;
    this.rejectReason = '';
    this.showRejectModal = true;
  }

  confirmReject(): void {
    if (!this.rejectReason.trim()) {
      this.notify.warning('Rejection reason is required.');
      return;
    }
    this.svc.reject(this.rejectAppId, this.rejectReason.trim())
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.notify.success(res.message || 'Leave rejected.');
            this.showRejectModal = false;
            this.loadData();
          } else {
            this.notify.error(res?.message || 'Failed to reject.');
          }
        },
        error: () => this.notify.error('Failed to reject.')
      });
  }

  cancelReject(): void {
    this.showRejectModal = false;
    this.rejectReason = '';
  }
}
