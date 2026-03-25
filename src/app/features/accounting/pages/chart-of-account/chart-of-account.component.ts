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
import { PermissionService } from '@core/services/permission.service';
import { ChartOfAccountService } from '../../services/chart-of-account.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

/**
 * Chart Of Account — matches Blazor ChartoflistDetails.razor
 * Two tabs: Account Ledger (grid + inline add/edit form) and Account Group (hierarchical table).
 */
@Component({
  selector: 'app-chart-of-account',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './chart-of-account.component.html',
  styleUrls: ['./chart-of-account.component.scss']
})
export class ChartOfAccountComponent implements OnInit, OnDestroy {
  activeTab: 'ledger' | 'group' = 'ledger';
  isLoading = true;
  private destroy$ = new Subject<void>();

  // ═══ Account Ledger Tab ═══
  ledgerRowData: any[] = [];
  private ledgerGridApi!: GridApi;
  showLedgerForm = false;
  ledgerModel: any = {};
  accountGroupList: any[] = [];
  accountGroupOptions: SelectOption[] = [];
  drCrOptions: SelectOption[] = [
    { value: 'Dr', label: 'Dr' },
    { value: 'Cr', label: 'Cr' }
  ];
  isSavingLedger = false;

  ledgerColumnDefs: ColDef[] = [
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1', filter: false,
      sortable: false, width: 70, pinned: 'left',
      cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Code', field: 'ledgerCode', filter: 'agTextColumnFilter',
      sortable: true, width: 120, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Ledger Name', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.editLedger(params.data.ledgerId),
      cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Account Group', field: 'accountGroupName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 180, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Opening Balance', field: 'openingBalance', filter: 'agNumberColumnFilter',
      sortable: true, width: 150, cellRendererParams: { priority: 3 },
      valueFormatter: (params: any) => this.formatAmount(params.value)
    },
    {
      headerName: 'Cr / Dr', field: 'crOrDr', filter: 'agTextColumnFilter',
      sortable: true, width: 100, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Type', field: 'nature', filter: 'agTextColumnFilter',
      sortable: true, width: 120, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Action', field: 'ledgerId', filter: false, sortable: false,
      width: 110, pinned: 'right',
      cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement)
          .closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.editLedger(params.data.ledgerId);
        if (action === 'delete') this.confirmDeleteLedger(params.data);
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true,
    floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  ledgerGridOptions: GridOptions = {
    theme: 'legacy',
    animateRows: true,
    pagination: true,
    paginationPageSize: 10,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-journal-text"></i></div><p>No ledgers found</p></div>'
  };

  // ═══ Account Group Tab ═══
  groupHierarchyRows: any[] = [];
  isLoadingGroups = false;

  // ═══ Delete Confirm ═══
  showDeleteConfirm = false;
  deleteTarget: any = null;
  isDeleting = false;

  constructor(
    private chartService: ChartOfAccountService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  // ═══ Tab Switching ═══
  switchTab(tab: 'ledger' | 'group'): void {
    this.activeTab = tab;
    if (tab === 'group' && this.groupHierarchyRows.length === 0) {
      this.loadGroupHierarchy();
    }
  }

  // ═══════════════════════════════════════
  // Account Ledger — Grid & CRUD
  // ═══════════════════════════════════════

  onLedgerGridReady(params: GridReadyEvent): void {
    this.ledgerGridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.ledgerGridApi, this.ledgerColumnDefs, this.destroy$);
    this.loadLedgers();
  }

  loadLedgers(): void {
    this.isLoading = true;
    this.ledgerGridApi?.showLoadingOverlay();
    this.chartService.getAllLedgers().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.ledgerRowData = res?.data ?? [];
        this.isLoading = false;
        if (this.ledgerRowData.length === 0) {
          this.ledgerGridApi?.showNoRowsOverlay();
        } else {
          this.ledgerGridApi?.hideOverlay();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.ledgerGridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  showAddLedger(): void {
    this.showLedgerForm = true;
    this.ledgerModel = {
      ledgerId: 0,
      ledgerName: '',
      ledgerCode: '',
      accountGroupId: 0,
      openingBalance: 0,
      crOrDr: 'Dr',
      address: '',
      phone: '',
      email: '',
      country: '',
      city: '',
      taxNo: '',
      shippingAddress: '',
      creditPeriod: 0,
      creditLimit: 0,
      accountName: '',
      accountNo: '',
      isDefault: false,
      openingDate: new Date().toISOString(),
      type: 'Ledger',
      bankName: '',
      branchName: '',
      bankIFSCCode: '',
      countryId: 0,
      stateId: 0,
      membershipId: 0,
      tdsMasterID: 0,
      currencyId: 0,
      taxAreaId: 0,
      isForCreation: false,
      isMultiAddress: false
    };
    // Load serial number and account groups
    this.chartService.getLedgerSerialNo().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.ledgerModel.ledgerCode = res?.data ?? '';
        this.cdr.detectChanges();
      }
    });
    this.loadAccountGroups();
  }

  editLedger(id: number): void {
    this.showLedgerForm = true;
    this.chartService.getLedgerById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.data) {
          this.ledgerModel = { ...res.data };
        }
        this.cdr.detectChanges();
      }
    });
    this.loadAccountGroups();
  }

  backToList(): void {
    this.showLedgerForm = false;
    this.loadLedgers();
  }

  private loadAccountGroups(): void {
    this.chartService.getAllGroups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.accountGroupList = res?.data ?? [];
        this.accountGroupOptions = this.accountGroupList.map((g: any) => ({
          value: g.accountGroupId,
          label: g.accountGroupName
        }));
        this.cdr.detectChanges();
      }
    });
  }

  onAccountGroupChange(value: any): void {
    this.ledgerModel.accountGroupId = value;
  }

  onDrCrChange(value: any): void {
    this.ledgerModel.crOrDr = value;
  }

  saveLedger(): void {
    if (!this.ledgerModel.ledgerName?.trim()) {
      this.notify.error('Ledger Name is required');
      return;
    }
    if (!this.ledgerModel.accountGroupId || this.ledgerModel.accountGroupId === 0) {
      this.notify.error('Account Group is required');
      return;
    }
    if (!this.ledgerModel.ledgerCode?.trim()) {
      this.notify.error('Ledger Code is required');
      return;
    }

    // Ensure type is always set
    this.ledgerModel.type = this.ledgerModel.type || 'Ledger';
    // Ensure openingDate is set
    if (!this.ledgerModel.openingDate) {
      this.ledgerModel.openingDate = new Date().toISOString();
    }

    this.isSavingLedger = true;

    const obs = this.ledgerModel.ledgerId > 0
      ? this.chartService.updateLedger(this.ledgerModel)
      : this.chartService.saveLedger(this.ledgerModel);

    obs.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isSavingLedger = false;
        if (res?.success) {
          this.notify.success(res.message || 'Saved successfully');
          this.backToList();
        } else {
          this.notify.error(res?.message || 'Save failed');
        }
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.isSavingLedger = false;
        this.notify.error('An error occurred while saving. Please try again.');
        this.cdr.detectChanges();
      }
    });
  }

  confirmDeleteLedger(item: any): void {
    if (item.isDefault) {
      this.notify.info('Default value cannot be deleted');
      return;
    }
    this.deleteTarget = item;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  closeDeleteConfirm(): void {
    this.showDeleteConfirm = false;
    this.deleteTarget = null;
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget) return;
    this.isDeleting = true;
    this.chartService.deleteLedger(this.deleteTarget.ledgerId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.isDeleting = false;
          this.showDeleteConfirm = false;
          if (res?.success) {
            this.notify.success('Deleted successfully');
            this.loadLedgers();
          } else {
            this.notify.error(res?.message || 'Cannot delete, already in use');
          }
          this.deleteTarget = null;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isDeleting = false;
          this.showDeleteConfirm = false;
          this.deleteTarget = null;
          this.cdr.detectChanges();
        }
      });
  }

  // ═══════════════════════════════════════
  // Account Group — Hierarchical Table
  // ═══════════════════════════════════════

  loadGroupHierarchy(): void {
    this.isLoadingGroups = true;
    this.chartService.getGroupHierarchy().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isLoadingGroups = false;
        if (res?.data) {
          this.buildHierarchy(res.data.groups ?? [], res.data.ledgers ?? []);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingGroups = false;
        this.cdr.detectChanges();
      }
    });
  }

  /**
   * Build flat hierarchy rows matching Blazor AccountGroupList.razor nested foreach:
   * Root groups (groupUnder === 0) → Sub-groups → Ledgers under sub-groups
   */
  private buildHierarchy(groups: any[], ledgers: any[]): void {
    const rows: any[] = [];

    for (const root of groups) {
      if (root.groupUnder !== 0) continue;

      rows.push({
        code: root.groupCode,
        name: root.accountGroupName,
        type: root.nature,
        level: 0
      });

      for (const sub of groups) {
        if (sub.groupUnder !== root.accountGroupId) continue;

        rows.push({
          code: sub.groupCode,
          name: sub.accountGroupName,
          type: sub.nature,
          level: 1
        });

        for (const ledger of ledgers) {
          if (ledger.accountGroupId !== sub.accountGroupId) continue;

          rows.push({
            code: ledger.ledgerCode,
            name: ledger.ledgerName,
            type: ledger.nature,
            level: 2
          });
        }
      }
    }
    this.groupHierarchyRows = rows;
  }

  // ═══ Helpers ═══
  formatAmount(val: any): string {
    const n = Number(val) || 0;
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
