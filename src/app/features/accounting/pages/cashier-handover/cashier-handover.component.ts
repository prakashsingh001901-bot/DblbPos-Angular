import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { CashierHandoverService } from '../../services/cashier-handover.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

/**
 * Cashier Handover — matches Blazor CashierHandover.razor
 * Main page: 2 tabs (Pending sent to me, Approved).
 * Add modal: create new handover.
 * View Send Postings modal: 3 tabs (Pending, Approved, Rejected from me).
 * View All Entries modal: ledger postings for a document.
 * After Reject modal: re-send rejected handover.
 */
@Component({
  selector: 'app-cashier-handover',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './cashier-handover.component.html',
  styleUrls: ['./cashier-handover.component.scss']
})
export class CashierHandoverComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;

  // ═══ Main Page — Pending & Approved Tabs ═══
  activeMainTab: 'pending' | 'approved' = 'pending';
  pendingRowData: any[] = [];
  approvedRowData: any[] = [];
  private pendingGridApi!: GridApi;
  private approvedGridApi!: GridApi;
  rejectPostingCount = 0;

  // ═══ Users list for Assign To ═══
  userList: any[] = [];
  userOptions: SelectOption[] = [];

  // ═══ Add Modal ═══
  showAddModal = false;
  addModel: any = {};
  isSaving = false;
  tenderOptions: SelectOption[] = [
    { value: '27', label: 'Cash' },
    { value: '28', label: 'Bank' }
  ];

  // ═══ View Send Postings Modal ═══
  showPostingsModal = false;
  postingsTab: 'pending' | 'approved' | 'rejected' = 'pending';
  myPostingsPending: any[] = [];
  myPostingsApproved: any[] = [];
  myPostingsRejected: any[] = [];

  // ═══ View All Entries Modal ═══
  showEntriesModal = false;
  ledgerPostings: any[] = [];

  // ═══ After Reject Modal ═══
  showResendModal = false;
  resendModel: any = {};
  isSavingResend = false;

  // ═══ AG Grid Config ═══
  defaultColDef: ColDef = {
    resizable: true,
    floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  pendingColDefs: ColDef[] = [
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1', filter: false,
      sortable: false, width: 70, pinned: 'left'
    },
    {
      headerName: 'Document No', field: 'documentNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.showAllEntries(params.data.documentNo)
    },
    {
      headerName: 'Ledger Name', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, width: 120
    },
    {
      headerName: 'Amount', field: 'amount', filter: 'agNumberColumnFilter',
      sortable: true, width: 120,
      valueFormatter: (p: any) => this.formatAmount(p.value)
    },
    {
      headerName: 'Action', field: 'documentNo', filter: false, sortable: false,
      width: 200, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-approve" data-action="approve" title="Approve"><i class="bi bi-check-lg"></i> Approve</button>
        <button class="btn-reject" data-action="reject" title="Reject"><i class="bi bi-x-lg"></i> Reject</button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement)
          .closest('[data-action]')?.getAttribute('data-action');
        if (action === 'approve') this.approveEntry(params.data.documentNo);
        if (action === 'reject') this.rejectEntry(params.data.documentNo);
      }
    }
  ];

  approvedColDefs: ColDef[] = [
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1', filter: false,
      sortable: false, width: 70, pinned: 'left'
    },
    {
      headerName: 'Document No', field: 'documentNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.showAllEntries(params.data.documentNo)
    },
    {
      headerName: 'From User', field: 'fromUserEmail', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 180
    },
    {
      headerName: 'Amount', field: 'amount', filter: 'agNumberColumnFilter',
      sortable: true, width: 120,
      valueFormatter: (p: any) => this.formatAmount(p.value)
    }
  ];

  gridOptions: GridOptions = {
    theme: 'legacy',
    animateRows: true,
    pagination: true,
    paginationPageSize: 10,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-journal-text"></i></div><p>No records found</p></div>'
  };

  constructor(
    private cashierService: CashierHandoverService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService
  ) {}

  ngOnInit(): void {
    this.loadRejectedCount();
    this.loadUsers();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ═══════════════════════════════════════
  // Main Page — Tab switching & Data
  // ═══════════════════════════════════════

  switchMainTab(tab: 'pending' | 'approved'): void {
    this.activeMainTab = tab;
    if (tab === 'approved' && this.approvedRowData.length === 0) {
      this.loadApproved();
    }
  }

  onPendingGridReady(params: GridReadyEvent): void {
    this.pendingGridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.pendingGridApi, this.pendingColDefs, this.destroy$);
    this.loadPending();
  }

  onApprovedGridReady(params: GridReadyEvent): void {
    this.approvedGridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.approvedGridApi, this.approvedColDefs, this.destroy$);
    this.loadApproved();
  }

  loadPending(): void {
    this.isLoading = true;
    this.pendingGridApi?.showLoadingOverlay();
    this.cashierService.getPending().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.pendingRowData = res?.data ?? [];
        this.isLoading = false;
        if (this.pendingRowData.length === 0) this.pendingGridApi?.showNoRowsOverlay();
        else this.pendingGridApi?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.pendingGridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  loadApproved(): void {
    this.cashierService.getApprovedReceived().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.approvedRowData = res?.data ?? [];
        if (this.approvedRowData.length === 0) this.approvedGridApi?.showNoRowsOverlay();
        else this.approvedGridApi?.hideOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  loadRejectedCount(): void {
    this.cashierService.getRejectedCount().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.rejectPostingCount = res?.data ?? 0;
        this.cdr.detectChanges();
      }
    });
  }

  loadUsers(): void {
    this.cashierService.getUsers().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.userList = res?.data ?? [];
        this.userOptions = this.userList.map((u: any) => ({
          value: u.id,
          label: u.email
        }));
        this.cdr.detectChanges();
      }
    });
  }

  // ═══════════════════════════════════════
  // Approve / Reject (main grid)
  // ═══════════════════════════════════════

  async approveEntry(documentNo: string): Promise<void> {
    const confirmed = await this.notify.confirm(
      'Are you sure you want to approve this handover?',
      { title: 'Approve', type: 'info', confirmText: 'Approve' }
    );
    if (!confirmed) return;

    this.cashierService.approve(documentNo).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.notify.success('Approved successfully');
          this.refreshAll();
        } else {
          this.notify.error(res?.message || 'Failed to approve');
        }
      },
      error: () => this.notify.error('An error occurred')
    });
  }

  async rejectEntry(documentNo: string): Promise<void> {
    const confirmed = await this.notify.confirm(
      'Are you sure you want to reject this handover?',
      { title: 'Reject', type: 'danger', confirmText: 'Reject' }
    );
    if (!confirmed) return;

    this.cashierService.reject(documentNo).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.notify.success('Rejected successfully');
          this.refreshAll();
        } else {
          this.notify.error(res?.message || 'Failed to reject');
        }
      },
      error: () => this.notify.error('An error occurred')
    });
  }

  // ═══════════════════════════════════════
  // Add Modal — matches Blazor Show() + Save()
  // ═══════════════════════════════════════

  openAddModal(): void {
    const today = new Date().toISOString().split('T')[0];
    this.addModel = {
      date: today,
      accountGroupId: '27',
      amount: '0',
      assignToUserId: ''
    };
    this.isSaving = false;

    // Pre-fetch amount for cash (27) on today's date
    this.fetchLedgerAmount(today, 27).then(amount => {
      if (amount === 0) {
        // Try bank (28)
        this.addModel.accountGroupId = '28';
        this.fetchLedgerAmount(today, 28).then(bankAmount => {
          if (bankAmount === 0) {
            this.notify.warning('No new transactions found');
          } else {
            this.addModel.amount = bankAmount.toString();
            this.showAddModal = true;
            this.cdr.detectChanges();
          }
        });
      } else {
        this.addModel.amount = amount.toString();
        this.showAddModal = true;
        this.cdr.detectChanges();
      }
    });
  }

  closeAddModal(): void {
    this.showAddModal = false;
    this.addModel = {};
  }

  onTenderChange(value: any): void {
    this.addModel.accountGroupId = value;
    if (this.addModel.date) {
      this.fetchLedgerAmount(this.addModel.date, parseInt(value)).then(amount => {
        this.addModel.amount = amount.toString();
        if (amount === 0) {
          this.notify.warning('No transactions found');
          this.isSaving = true;
        } else {
          this.isSaving = false;
        }
        this.cdr.detectChanges();
      });
    }
  }

  onDateChange(): void {
    if (this.addModel.date && this.addModel.accountGroupId) {
      this.fetchLedgerAmount(this.addModel.date, parseInt(this.addModel.accountGroupId)).then(amount => {
        this.addModel.amount = amount.toString();
        if (amount === 0) {
          this.notify.warning('No transactions found');
          this.isSaving = true;
        } else {
          this.isSaving = false;
        }
        this.cdr.detectChanges();
      });
    }
  }

  onAssignToChange(value: any): void {
    this.addModel.assignToUserId = value;
  }

  saveHandover(): void {
    if (!this.addModel.assignToUserId) {
      this.notify.error('Please choose Assign To');
      return;
    }
    if (!this.addModel.accountGroupId) {
      this.notify.error('Please choose Tender type');
      return;
    }
    if (!this.addModel.date) {
      this.notify.error('Please choose Date');
      return;
    }
    if (!this.addModel.amount || this.addModel.amount === '0') {
      this.notify.error('No transactions to post');
      return;
    }

    this.isSaving = true;
    this.cashierService.save({
      assignToUserId: this.addModel.assignToUserId,
      accountGroupId: this.addModel.accountGroupId,
      amount: this.addModel.amount,
      date: this.addModel.date
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success('Saved successfully');
          this.closeAddModal();
          this.refreshAll();
        } else {
          this.notify.error(res?.message || 'Failed to save');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.notify.error('An error occurred');
        this.cdr.detectChanges();
      }
    });
  }

  // ═══════════════════════════════════════
  // View Send Postings Modal — 3 tabs
  // ═══════════════════════════════════════

  openPostingsModal(): void {
    this.postingsTab = 'pending';
    this.cashierService.getMyPostings().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.data) {
          this.myPostingsPending = res.data.pending ?? [];
          this.myPostingsApproved = res.data.approved ?? [];
          this.myPostingsRejected = res.data.rejected ?? [];
        }
        this.showPostingsModal = true;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to load postings');
      }
    });
  }

  closePostingsModal(): void {
    this.showPostingsModal = false;
    this.myPostingsPending = [];
    this.myPostingsApproved = [];
    this.myPostingsRejected = [];
  }

  switchPostingsTab(tab: 'pending' | 'approved' | 'rejected'): void {
    this.postingsTab = tab;
  }

  getStatusLabel(item: any): string {
    if (item.isApproved) return 'Approved';
    if (item.isRejected) return 'Rejected';
    if (item.isSendForApproval) return 'Send For Approval';
    return 'Pending';
  }

  getStatusClass(item: any): string {
    if (item.isApproved) return 'status-approved';
    if (item.isRejected) return 'status-rejected';
    if (item.isSendForApproval) return 'status-pending';
    return 'status-default';
  }

  // ═══════════════════════════════════════
  // View All Entries Modal — ledger postings
  // ═══════════════════════════════════════

  showAllEntries(documentNo: string): void {
    if (!documentNo) return;
    this.cashierService.getLedgerPostingsByDocument(documentNo).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.ledgerPostings = res?.data ?? [];
        this.showEntriesModal = true;
        this.cdr.detectChanges();
      },
      error: () => this.notify.error('Failed to load entries')
    });
  }

  closeEntriesModal(): void {
    this.showEntriesModal = false;
    this.ledgerPostings = [];
  }

  getEntryStatus(item: any): string {
    if (item.isApproved) return 'Approved';
    if (item.isRejected) return 'Rejected';
    return 'Pending';
  }

  // ═══════════════════════════════════════
  // After Reject — Re-send for Approval
  // ═══════════════════════════════════════

  openResendModal(documentNo: string, accountGroupId: string): void {
    if (!documentNo) {
      this.notify.warning('No transaction found');
      return;
    }

    this.cashierService.getLedgerAmountByDoc(documentNo).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const amount = res?.data?.amount ?? 0;
        if (amount === 0) {
          this.notify.warning('No transactions found');
          return;
        }
        this.resendModel = {
          documentNo,
          accountGroupId,
          amount: amount.toString(),
          assignToUserId: ''
        };
        this.isSavingResend = false;
        this.showResendModal = true;
        this.cdr.detectChanges();
      },
      error: () => this.notify.error('Failed to load data')
    });
  }

  closeResendModal(): void {
    this.showResendModal = false;
    this.resendModel = {};
  }

  onResendAssignToChange(value: any): void {
    this.resendModel.assignToUserId = value;
  }

  saveResend(): void {
    if (!this.resendModel.assignToUserId) {
      this.notify.error('Please choose Assign To');
      return;
    }

    this.isSavingResend = true;
    this.cashierService.resend({
      documentNo: this.resendModel.documentNo,
      assignToUserId: this.resendModel.assignToUserId,
      accountGroupId: this.resendModel.accountGroupId,
      amount: this.resendModel.amount
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSavingResend = false;
        if (res?.success) {
          this.notify.success('Sent for approval successfully');
          this.closeResendModal();
          this.closePostingsModal();
          this.refreshAll();
        } else {
          this.notify.error(res?.message || 'Failed to resend');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSavingResend = false;
        this.notify.error('An error occurred');
        this.cdr.detectChanges();
      }
    });
  }

  // ═══════════════════════════════════════
  // Helpers
  // ═══════════════════════════════════════

  private refreshAll(): void {
    this.loadPending();
    this.loadApproved();
    this.loadRejectedCount();
  }

  private fetchLedgerAmount(date: string, accountGroupId: number): Promise<number> {
    return new Promise<number>((resolve) => {
      this.cashierService.getLedgerAmount(date, accountGroupId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => resolve(res?.data?.amount ?? 0),
          error: () => resolve(0)
        });
    });
  }

  formatAmount(val: any): string {
    const n = Number(val) || 0;
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
