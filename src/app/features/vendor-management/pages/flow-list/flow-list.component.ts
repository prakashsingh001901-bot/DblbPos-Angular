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
import { UserPartyMappingService, UserItem } from '@features/settings/services/user-party-mapping.service';

interface FlowLevel {
  levelNo: number;
  approverUserId: string;
  approverUserName: string;
}

interface FlowCondition {
  fieldName: string;
  operator: string;
  fieldValue: string;
  errorMessage: string;
}

interface FlowMaster {
  id: number;
  flowCode: string;
  flowName: string;
  description: string;
  isActive: boolean;
  levels: FlowLevel[];
  conditions: FlowCondition[];
}

@Component({
  selector: 'app-flow-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './flow-list.component.html',
  styleUrls: ['./flow-list.component.scss']
})
export class FlowListComponent implements OnInit, OnDestroy {
  rowData: FlowMaster[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Flow Code', field: 'flowCode', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 130,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openEditModal(params.data)
    },
    { headerName: 'Flow Name', field: 'flowName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Description', field: 'description', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    {
      headerName: 'Levels', field: 'levels', filter: false, sortable: false, width: 90,
      cellRenderer: (params: any) => `<span class="text-center d-block">${params.value?.length ?? 0}</span>`
    },
    {
      headerName: 'Conditions', field: 'conditions', filter: false, sortable: false, width: 110,
      cellRenderer: (params: any) => `<span class="text-center d-block">${params.value?.length ?? 0}</span>`
    },
    {
      headerName: 'Active', field: 'isActive', filter: false, sortable: true, width: 90,
      cellRenderer: (params: any) => {
        const cls = params.value ? 'bg-success' : 'bg-secondary';
        return `<span class="badge ${cls}">${params.value ? 'Yes' : 'No'}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'id', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEditModal(params.data);
        if (action === 'delete') this.deleteFlow(params.data);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No workflow flows found</p></div>'
  };

  // Modal
  showModal = false;
  isEditing = false;
  isSaving = false;
  formModel: FlowMaster = this.newFlow();

  // User lookup for approver email dropdown
  users: UserItem[] = [];
  userEmailOptions: { value: string; label: string }[] = [];

  constructor(
    private workflowService: WorkflowService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService,
    private userPartyMappingService: UserPartyMappingService
  ) {}

  ngOnInit(): void { }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.loadFlows();
    this.loadUsers();
  }

  loadUsers(): void {
    this.userPartyMappingService.getUsers().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.users = r.data;
          this.userEmailOptions = this.users.map(u => ({ value: u.email, label: u.email }));
          this.cdr.detectChanges();
        }
      }
    });
  }

  onApproverEmailSelect(level: FlowLevel, email: string): void {
    level.approverUserId = email;
    const user = this.users.find(u => u.email === email);
    level.approverUserName = user ? ((user.firstName ?? '') + ' ' + (user.lastName ?? '')).trim() : '';
    this.cdr.detectChanges();
  }

  loadFlows(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.workflowService.getAllFlows()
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

  newFlow(): FlowMaster {
    return {
      id: 0,
      flowCode: '',
      flowName: '',
      description: '',
      isActive: true,
      levels: [],
      conditions: []
    };
  }

  openAddModal(): void {
    this.formModel = this.newFlow();
    this.isEditing = false;
    this.showModal = true;
  }

  openEditModal(flow: FlowMaster): void {
    this.workflowService.getFlowById(flow.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.formModel = {
            ...res.data,
            levels: (res.data.levels || []).map((l: any) => ({ ...l })),
            conditions: (res.data.conditions || []).map((c: any) => ({ ...c }))
          };
          this.isEditing = true;
          this.showModal = true;
          this.cdr.detectChanges();
        },
        error: () => this.notify.error('Failed to load flow details.')
      });
  }

  closeModal(): void {
    this.showModal = false;
  }

  addLevel(): void {
    const nextNo = this.formModel.levels.length > 0
      ? Math.max(...this.formModel.levels.map(l => l.levelNo)) + 1
      : 1;
    this.formModel.levels.push({ levelNo: nextNo, approverUserId: '', approverUserName: '' });
  }

  removeLevel(index: number): void {
    this.formModel.levels.splice(index, 1);
  }

  addCondition(): void {
    this.formModel.conditions.push({ fieldName: '', operator: '==', fieldValue: '', errorMessage: '' });
  }

  removeCondition(index: number): void {
    this.formModel.conditions.splice(index, 1);
  }

  saveFlow(): void {
    if (!this.formModel.flowCode?.trim()) {
      this.notify.warning('Flow Code is required.');
      return;
    }
    if (!this.formModel.flowName?.trim()) {
      this.notify.warning('Flow Name is required.');
      return;
    }
    if (this.formModel.levels.length === 0) {
      this.notify.warning('At least one approval level is required.');
      return;
    }
    for (const level of this.formModel.levels) {
      if (!level.approverUserId?.trim() || !level.approverUserName?.trim()) {
        this.notify.warning(`Level ${level.levelNo}: Approver User ID and Name are required.`);
        return;
      }
    }

    this.isSaving = true;
    const obs = this.isEditing
      ? this.workflowService.updateFlow(this.formModel)
      : this.workflowService.saveFlow(this.formModel);

    obs.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) {
          this.notify.success(res.message || 'Flow saved successfully.');
          this.closeModal();
          this.loadFlows();
        } else {
          this.notify.error(res.message || 'Operation failed.');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.notify.error(err?.error?.message || 'Failed to save flow.');
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  async deleteFlow(flow: FlowMaster): Promise<void> {
    const confirmed = await this.notify.confirm(
      `Are you sure you want to delete flow "${flow.flowName}"?`,
      { title: 'Delete Flow', type: 'danger', confirmText: 'Delete', cancelText: 'Cancel' }
    );
    if (!confirmed) return;

    this.workflowService.deleteFlow(flow.id)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) { this.notify.success(res.message || 'Flow deleted.'); this.loadFlows(); }
          else { this.notify.error(res.message || 'Cannot delete flow.'); }
          this.cdr.detectChanges();
        },
        error: (err) => this.notify.error(err?.error?.message || 'Failed to delete flow.')
      });
  }
}
