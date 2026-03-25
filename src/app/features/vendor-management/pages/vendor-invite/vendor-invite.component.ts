import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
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

interface FlowOption { id: number; flowCode: string; flowName: string; }

interface InviteRow {
  id: number;
  inviteCode: string;
  flowMasterId: number;
  flowName: string;
  description: string;
  isActive: boolean;
  addedBy: string;
  addedDate: string;
}

@Component({
  selector: 'app-vendor-invite',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './vendor-invite.component.html',
  styleUrls: ['./vendor-invite.component.scss']
})
export class VendorInviteComponent implements OnInit, OnDestroy {
  rowData: InviteRow[] = [];
  flowOptions: FlowOption[] = [];
  isLoading = true;
  retryingIds = new Set<number>();
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Invite Code', field: 'inviteCode', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (params: any) => `<code class="cell-code">${params.value ?? ''}</code>`
    },
    { headerName: 'Flow', field: 'flowName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 150 },
    { headerName: 'Description', field: 'description', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 150 },
    {
      headerName: 'Active', field: 'isActive', filter: false, sortable: true, width: 90,
      cellRenderer: (params: any) => {
        const cls = params.value ? 'bg-success' : 'bg-secondary';
        return `<span class="badge ${cls}">${params.value ? 'Yes' : 'No'}</span>`;
      }
    },
    { headerName: 'Added By', field: 'addedBy', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    {
      headerName: 'Added Date', field: 'addedDate', filter: false, sortable: true, width: 140,
      cellRenderer: (params: any) => {
        if (!params.value) return '';
        const d = new Date(params.value);
        return d.toLocaleDateString('en-GB') + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      }
    },
    {
      headerName: 'Action', field: 'id', filter: false, sortable: false, width: 175, pinned: 'right',
      cellRenderer: (params: any) => {
        const id = params.data?.id;
        const isRetrying = this.retryingIds.has(id);
        return `<div class="action-btns">
          <button class="btn-action copy" data-action="copy" title="Copy Invite Link"><i class="bi bi-clipboard-fill"></i></button>
          <button class="btn-action edit" data-action="edit" title="Edit Invite"><i class="bi bi-pencil-fill"></i></button>
          <button class="btn-action retry${isRetrying ? ' is-loading' : ''}" data-action="retry" title="Retry Pending Emails"${isRetrying ? ' disabled' : ''}>
            ${isRetrying ? '<span class="btn-spinner"></span>' : '<i class="bi bi-envelope-arrow-up-fill"></i>'}
          </button>
          <button class="btn-action delete" data-action="delete" title="Delete Invite"><i class="bi bi-trash3-fill"></i></button>
        </div>`;
      },
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'copy') this.copyLink(params.data);
        if (action === 'edit') this.openEditModal(params.data);
        if (action === 'retry') this.retryEmails(params.data);
        if (action === 'delete') this.deleteInvite(params.data);
      }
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No vendor invites found</p></div>'
  };

  // Modal
  showModal = false;
  isEditing = false;
  isSaving = false;
  editId = 0;
  formFlowMasterId = 0;
  formDescription = '';

  constructor(
    private workflowService: WorkflowService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.loadFlows();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.loadInvites();
  }

  loadFlows(): void {
    this.workflowService.getAllFlows()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.flowOptions = (res.data || []).filter((f: any) => f.isActive);
        },
        error: () => this.notify.error('Failed to load flows.')
      });
  }

  loadInvites(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.workflowService.getAllInvites()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          const data = res.data || [];
          this.rowData = data;
          this.isLoading = false;
          this.gridApi?.setGridOption('rowData', data);
          if (data.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
          this.cdr.detectChanges();
        },
        error: () => {
          this.rowData = [];
          this.isLoading = false;
          this.gridApi?.setGridOption('rowData', []);
          this.gridApi?.showNoRowsOverlay();
          this.cdr.detectChanges();
        }
      });
  }

  getInviteUrl(inviteCode: string): string {
    return `${window.location.origin}/vendor-register/${inviteCode}`;
  }

  copyLink(invite: InviteRow): void {
    const url = this.getInviteUrl(invite.inviteCode);
    navigator.clipboard.writeText(url).then(() => {
      this.notify.success('Invite link copied to clipboard!');
    });
  }

  openAddModal(): void {
    this.formFlowMasterId = 0;
    this.formDescription = '';
    this.isEditing = false;
    this.editId = 0;
    this.showModal = true;
  }

  openEditModal(invite: InviteRow): void {
    this.formFlowMasterId = invite.flowMasterId;
    this.formDescription = invite.description || '';
    this.isEditing = true;
    this.editId = invite.id;
    this.showModal = true;
    this.cdr.detectChanges();
  }

  closeModal(): void {
    this.showModal = false;
  }

  saveInvite(): void {
    if (!this.formFlowMasterId) {
      this.notify.warning('Please select a Workflow Flow.');
      return;
    }

    if (this.isEditing) {
      this.executeSaveInvite();
      return;
    }

    // For new invites: validate SMTP first
    this.isSaving = true;
    this.workflowService.testSmtp()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (!res.success) {
            this.notify.error(res.message || 'SMTP not configured. Please set up email in Company Settings first.');
            this.isSaving = false;
            this.cdr.detectChanges();
            return;
          }
          this.executeSaveInvite();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'SMTP validation failed. Please configure email settings first.');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  private executeSaveInvite(): void {
    this.isSaving = true;
    const dto = { flowMasterId: this.formFlowMasterId, description: this.formDescription };

    const obs = this.isEditing
      ? this.workflowService.updateInvite(this.editId, dto)
      : this.workflowService.createInvite(dto);

    obs.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) {
          this.notify.success(res.message || 'Invite saved.');
          this.closeModal();
          this.loadInvites();
        } else {
          this.notify.error(res.message || 'Operation failed.');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.notify.error(err?.error?.message || 'Failed to save invite.');
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  async deleteInvite(invite: InviteRow): Promise<void> {
    const confirmed = await this.notify.confirm(
      'Are you sure you want to delete this invite link?',
      { title: 'Delete Invite', type: 'danger', confirmText: 'Delete', cancelText: 'Cancel' }
    );
    if (!confirmed) return;

    this.workflowService.deleteInvite(invite.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) { this.notify.success(res.message || 'Invite deleted.'); this.loadInvites(); }
          else { this.notify.error(res.message || 'Cannot delete invite.'); }
          this.cdr.detectChanges();
        },
        error: (err) => this.notify.error(err?.error?.message || 'Failed to delete invite.')
      });
  }

  retryEmails(invite: InviteRow): void {
    if (this.retryingIds.has(invite.id)) return;
    this.retryingIds.add(invite.id);
    this.refreshActionCell(invite.id);

    this.workflowService.retryEmails(invite.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.retryingIds.delete(invite.id);
          this.refreshActionCell(invite.id);
          if (res.success) { this.notify.success(res.message || 'Emails retried successfully.'); }
          else { this.notify.error(res.message || 'Failed to retry emails.'); }
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.retryingIds.delete(invite.id);
          this.refreshActionCell(invite.id);
          this.notify.error(err?.error?.message || 'Failed to retry emails.');
          this.cdr.detectChanges();
        }
      });
  }

  private refreshActionCell(id: number): void {
    let targetNode: any = null;
    this.gridApi?.forEachNode((node) => {
      if (node.data?.id === id) targetNode = node;
    });
    if (targetNode) {
      this.gridApi.refreshCells({ rowNodes: [targetNode], columns: ['id'], force: true });
    }
  }

  onFlowChange(val: any): void {
    this.formFlowMasterId = val;
  }
}
