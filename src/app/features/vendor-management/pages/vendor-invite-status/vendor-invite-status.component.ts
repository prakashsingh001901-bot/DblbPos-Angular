import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { WorkflowService } from '../../services/workflow.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface SubmissionRow {
  id: number;
  referenceNo: string;
  vendorName: string;
  email: string;
  phone: string;
  pan: string;
  gst: string;
  status: string;
  addedDate: string;
  relatedEmails: string;
}

interface PendingApproval {
  id: number;
  referenceNo: string;
  referenceType: string;
  referenceId: number;
  currentLevel: number;
  totalLevels: number;
  status: string;
  addedDate: string;
  flowName: string;
  // Vendor submission details
  vendorName: string;
  vendorEmail: string;
  vendorPhone: string;
  vendorPan: string;
  vendorGst: string;
  vendorStatus: string;
  submittedDate: string;
}

interface TransactionDetail {
  id: number;
  levelNo: number;
  approverUserId: string;
  approverEmail: string;
  status: string;
  actionDateTime: string;
  remarks: string;
}

interface TransactionFull {
  id: number;
  referenceNo: string;
  referenceType: string;
  referenceId: number;
  currentLevel: number;
  totalLevels: number;
  status: string;
  createdDate: string;
  details: TransactionDetail[];
}

@Component({
  selector: 'app-vendor-invite-status',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './vendor-invite-status.component.html',
  styleUrls: ['./vendor-invite-status.component.scss']
})
export class VendorInviteStatusComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private datePipe = new DatePipe('en-US');

  activeTab: 'submissions' | 'approvals' = 'submissions';

  // ── Submissions grid ──
  subRowData: SubmissionRow[] = [];
  isLoadingSub = true;
  private subGridApi!: GridApi;
  filterStatus = '';
  statusOptions = [
    { id: '', name: 'All' },
    { id: 'Pending', name: 'Pending' },
    { id: 'Approved', name: 'Approved' },
    { id: 'Rejected', name: 'Rejected' }
  ];

  subColumnDefs: ColDef[] = [
    {
      headerName: 'Reference No', field: 'referenceNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140,
      cellRenderer: (p: any) => `<span class="cell-code">${p.value ?? ''}</span>`
    },
    { headerName: 'Vendor Name', field: 'vendorName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 160 },
    { headerName: 'Email', field: 'email', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Phone', field: 'phone', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'PAN', field: 'pan', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 110 },
    { headerName: 'GST', field: 'gst', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130 },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter', sortable: true, width: 110,
      cellRenderer: (p: any) => {
        const cls = this.getStatusBadgeClass(p.value);
        return `<span class="badge ${cls}">${p.value ?? ''}</span>`;
      }
    },
    {
      headerName: 'Date', field: 'addedDate', filter: 'agDateColumnFilter', sortable: true, width: 140,
      cellRenderer: (p: any) => this.datePipe.transform(p.value, 'dd-MM-yyyy HH:mm') || ''
    },
    {
      headerName: 'Action', field: 'id', filter: false, sortable: false, width: 80, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon view" data-action="view" title="View Details"><i class="bi bi-eye"></i></button></div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'view') this.openDetailModal(p.data);
      }
    }
  ];

  subGridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No submissions found</p></div>'
  };

  // ── Approvals grid ──
  apprRowData: PendingApproval[] = [];
  isLoadingAppr = true;
  private apprGridApi!: GridApi;

  apprColumnDefs: ColDef[] = [
    {
      headerName: 'Reference No', field: 'referenceNo', filter: 'agTextColumnFilter',
      sortable: true, width: 150, pinned: 'left',
      cellRenderer: (p: any) => `<span class="cell-code">${p.value ?? ''}</span>`
    },
    { headerName: 'Vendor Name', field: 'vendorName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 160 },
    { headerName: 'Email', field: 'vendorEmail', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Phone', field: 'vendorPhone', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    { headerName: 'PAN', field: 'vendorPan', filter: 'agTextColumnFilter', sortable: true, width: 120 },
    { headerName: 'GST', field: 'vendorGst', filter: 'agTextColumnFilter', sortable: true, width: 140 },
    {
      headerName: 'Level', field: 'currentLevel', filter: 'agNumberColumnFilter', sortable: true, width: 90,
      cellRenderer: (p: any) => `<span><strong>${p.value ?? ''}</strong> / ${p.data?.totalLevels ?? ''}</span>`
    },
    {
      headerName: 'Flow', field: 'flowName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120
    },
    {
      headerName: 'Submitted', field: 'submittedDate', filter: 'agDateColumnFilter', sortable: true, width: 140,
      cellRenderer: (p: any) => this.datePipe.transform(p.value, 'dd-MM-yyyy HH:mm') || '—'
    },
    {
      headerName: 'Actions', field: 'id', filter: false, sortable: false, width: 140, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon view" data-action="view" title="View Details"><i class="bi bi-eye"></i></button>
        <button class="btn-icon approve" data-action="approve" title="Approve"><i class="bi bi-check-lg"></i></button>
        <button class="btn-icon delete" data-action="reject" title="Reject"><i class="bi bi-x-lg"></i></button>
      </div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'view') this.openApprovalDetailModal(p.data);
        if (action === 'approve') this.openApproveModal(p.data);
        if (action === 'reject') this.openRejectModal(p.data);
      }
    }
  ];

  apprGridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No pending approvals</p></div>'
  };

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  // ── Detail modal ──
  showDetailModal = false;
  selectedSubmission: SubmissionRow | null = null;
  transactionDetails: TransactionFull | null = null;
  isLoadingDetail = false;

  // ── Action modal ──
  showActionModal = false;
  actionType: 'approve' | 'reject' = 'approve';
  actionTransactionId = 0;
  actionRemarks = '';
  isActioning = false;
  selectedApproval: PendingApproval | null = null;

  constructor(
    private workflowService: WorkflowService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  switchTab(tab: 'submissions' | 'approvals'): void {
    this.activeTab = tab;
    setTimeout(() => {
      if (tab === 'submissions') { this.subGridApi?.sizeColumnsToFit(); }
      else { this.apprGridApi?.sizeColumnsToFit(); }
    });
  }

  // ── Submissions Grid ──

  onSubGridReady(params: GridReadyEvent): void {
    this.subGridApi = params.api;
    this.loadSubmissions();
  }

  loadSubmissions(): void {
    this.isLoadingSub = true;
    this.subGridApi?.showLoadingOverlay();
    const status = this.filterStatus || undefined;
    this.workflowService.getAllSubmissions(status).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const data = res.data ?? [];
        this.subRowData = data;
        this.isLoadingSub = false;
        this.subGridApi?.setGridOption('rowData', data);
        if (data.length === 0) { this.subGridApi?.showNoRowsOverlay(); } else { this.subGridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingSub = false;
        this.subGridApi?.setGridOption('rowData', []);
        this.subGridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  onStatusFilterChange(event: any): void {
    this.filterStatus = event?.id ?? event ?? '';
    this.loadSubmissions();
  }

  getStatusBadgeClass(status: string): string {
    switch (status?.toLowerCase()) {
      case 'approved': return 'bg-success';
      case 'rejected': return 'bg-danger';
      case 'pending': return 'bg-warning text-dark';
      default: return 'bg-secondary';
    }
  }

  openDetailModal(submission: SubmissionRow): void {
    this.selectedSubmission = submission;
    this.transactionDetails = null;
    this.showDetailModal = true;
    this.loadTransactionDetails(submission.referenceNo);
  }

  closeDetailModal(): void {
    this.showDetailModal = false;
    this.selectedSubmission = null;
    this.transactionDetails = null;
  }

  loadTransactionDetails(referenceNo: string): void {
    this.isLoadingDetail = true;
    this.workflowService.getTransactionByRef(referenceNo).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.transactionDetails = res.data || null;
        this.isLoadingDetail = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingDetail = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Approvals Grid ──

  onApprGridReady(params: GridReadyEvent): void {
    this.apprGridApi = params.api;
    this.loadPendingApprovals();
  }

  openApprovalDetailModal(approval: PendingApproval): void {
    // Build a SubmissionRow from the approval's vendor fields and open the shared detail modal
    const sub: SubmissionRow = {
      id: approval.referenceId,
      referenceNo: approval.referenceNo,
      vendorName: approval.vendorName || '—',
      email: approval.vendorEmail || '—',
      phone: approval.vendorPhone || '',
      pan: approval.vendorPan || '',
      gst: approval.vendorGst || '',
      status: approval.vendorStatus || approval.status,
      addedDate: approval.submittedDate,
      relatedEmails: ''
    };
    this.openDetailModal(sub);
  }

  loadPendingApprovals(): void {
    this.isLoadingAppr = true;
    this.apprGridApi?.showLoadingOverlay();
    this.workflowService.getPendingApprovals().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const data = res.data ?? [];
        this.apprRowData = data;
        this.isLoadingAppr = false;
        this.apprGridApi?.setGridOption('rowData', data);
        if (data.length === 0) { this.apprGridApi?.showNoRowsOverlay(); } else { this.apprGridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingAppr = false;
        this.apprGridApi?.setGridOption('rowData', []);
        this.apprGridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  openApproveModal(approval: PendingApproval): void {
    this.actionType = 'approve';
    this.actionTransactionId = approval.id;
    this.actionRemarks = '';
    this.selectedApproval = approval;
    this.showActionModal = true;
    this.cdr.detectChanges();
  }

  openRejectModal(approval: PendingApproval): void {
    this.actionType = 'reject';
    this.actionTransactionId = approval.id;
    this.actionRemarks = '';
    this.selectedApproval = approval;
    this.showActionModal = true;
    this.cdr.detectChanges();
  }

  closeActionModal(): void {
    this.showActionModal = false;
    this.actionRemarks = '';
    this.selectedApproval = null;
  }

  async submitAction(): Promise<void> {
    const confirmMsg = this.actionType === 'approve'
      ? 'Are you sure you want to approve this level?'
      : 'Are you sure you want to reject this submission?';

    const confirmed = await this.notify.confirm(
      confirmMsg,
      {
        title: this.actionType === 'approve' ? 'Approve Submission' : 'Reject Submission',
        type: (this.actionType === 'approve' ? 'warning' : 'danger') as any,
        confirmText: this.actionType === 'approve' ? 'Approve' : 'Reject',
        cancelText: 'Cancel'
      }
    );
    if (!confirmed) return;

    this.isActioning = true;
    const obs = this.actionType === 'approve'
      ? this.workflowService.approve(this.actionTransactionId, this.actionRemarks)
      : this.workflowService.reject(this.actionTransactionId, this.actionRemarks);

    obs.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.notify.success(res.message || `${this.actionType === 'approve' ? 'Approved' : 'Rejected'} successfully.`);
        this.closeActionModal();
        this.loadPendingApprovals();
        this.loadSubmissions();
        this.isActioning = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.notify.error(err?.error?.message || `Failed to ${this.actionType}.`);
        this.isActioning = false;
        this.cdr.detectChanges();
      }
    });
  }
}
