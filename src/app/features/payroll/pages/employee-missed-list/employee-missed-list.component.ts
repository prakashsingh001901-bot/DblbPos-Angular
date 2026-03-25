import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { EmployeeCheckInService, MissedCheckInListItem } from '../../services/employee-checkin.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

@Component({
  selector: 'app-employee-missed-list',
  standalone: true,
  imports: [CommonModule, RouterLink, AgGridAngular],
  templateUrl: './employee-missed-list.component.html',
  styleUrls: ['./employee-missed-list.component.scss']
})
export class EmployeeMissedListComponent implements OnInit, OnDestroy {
  activeTab: 'requested' | 'assigned' = 'requested';

  requestedData: MissedCheckInListItem[] = [];
  assignedData: MissedCheckInListItem[] = [];
  isLoading = true;

  private gridApiRequested!: GridApi;
  private gridApiAssigned!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Request No', field: 'requestNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 130,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openDetail(p.data))
    },
    { headerName: 'Name', field: 'employeeName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 150 },
    {
      headerName: 'Status', field: 'approvalStatusHeader', filter: 'agTextColumnFilter',
      sortable: true, width: 150,
      cellRenderer: (p: any) => {
        const val = p.value || '';
        if (val === 'Approved') return '<span class="status-badge active">Approved</span>';
        if (val.includes('Partial')) return '<span class="status-badge pending">' + val + '</span>';
        if (val === 'Rejected') return '<span class="status-badge inactive">Rejected</span>';
        if (!val) return '';
        return '<span class="status-badge default">' + val + '</span>';
      }
    },
    { headerName: 'Added On', field: 'addedOn', filter: false, sortable: true, width: 140,
      valueFormatter: (p: any) => p.value ? new Date(p.value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '' },
    { headerName: 'Added By', field: 'addedBy', filter: false, sortable: true, width: 160 }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50], domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No records found</p></div>'
  };

  private destroy$ = new Subject<void>();

  constructor(
    private service: EmployeeCheckInService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone,
    private router: Router
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReadyRequested(e: GridReadyEvent): void {
    this.gridApiRequested = e.api;
    this.loadRequested();
  }

  onGridReadyAssigned(e: GridReadyEvent): void {
    this.gridApiAssigned = e.api;
    this.loadAssigned();
  }

  switchTab(tab: 'requested' | 'assigned'): void {
    this.activeTab = tab;
    this.cdr.detectChanges();
  }

  loadRequested(): void {
    this.isLoading = true;
    this.gridApiRequested?.showLoadingOverlay();
    this.service.getRequestedMissedList().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.requestedData = r.data ?? [];
        this.isLoading = false;
        if (!this.requestedData.length) this.gridApiRequested?.showNoRowsOverlay();
        else this.gridApiRequested?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApiRequested?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  loadAssigned(): void {
    this.isLoading = true;
    this.gridApiAssigned?.showLoadingOverlay();
    this.service.getAssignedMissedList().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.assignedData = r.data ?? [];
        this.isLoading = false;
        if (!this.assignedData.length) this.gridApiAssigned?.showNoRowsOverlay();
        else this.gridApiAssigned?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApiAssigned?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    if (!this.permissions.require('Employee Missed Attendance', 'add')) return;
    this.router.navigate(['/app/payroll/employee-missedCheckIn'], { queryParams: { mode: 'add' } });
  }

  openDetail(item: MissedCheckInListItem): void {
    const mode = this.activeTab === 'requested' ? 'requested' : 'assigned';
    this.router.navigate(['/app/payroll/employee-missedCheckIn'], {
      queryParams: { requestNo: item.requestNo, voucherTypeId: item.voucherTypeId, mode }
    });
  }
}
