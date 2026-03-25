import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { CashBankAccountService } from '../../services/cash-bank-account.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

interface CashBankRow {
  ledgerId: number;
  ledgerCode: string;
  ledgerName: string;
  accountNo: string;
  cashBalance: number;
  bankBalance: number;
  isDefault: boolean;
}

interface CashBankForm {
  ledgerId: number;
  ledgerCode: string;
  ledgerName: string;
  type: string;
  accountNo: string;
  bankName: string;
  branchName: string;
  bankIFSCCode: string;
  accountName: string;
  openingDate: string;
  openingBalance: number;
  crOrDr: string;
  isDefault: boolean;
}

@Component({
  selector: 'app-cash-bank-account',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './cash-bank-account.component.html',
  styleUrls: ['./cash-bank-account.component.scss']
})
export class CashBankAccountComponent implements OnInit, OnDestroy {
  rowData: CashBankRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Code', field: 'ledgerCode', filter: 'agTextColumnFilter',
      sortable: true, width: 120, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Ledger Name', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200, cellRendererParams: { priority: 1 },
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.ledgerId)
    },
    {
      headerName: 'Account No', field: 'accountNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Cash Balance', field: 'cashBalance', filter: 'agNumberColumnFilter',
      sortable: true, width: 140, cellRendererParams: { priority: 3 },
      valueFormatter: (p: any) => this.fmtNum(p.value)
    },
    {
      headerName: 'Bank Balance', field: 'bankBalance', filter: 'agNumberColumnFilter',
      sortable: true, width: 140, cellRendererParams: { priority: 3 },
      valueFormatter: (p: any) => this.fmtNum(p.value)
    },
    {
      headerName: 'Action', field: 'ledgerId', filter: false, sortable: false,
      width: 110, pinned: 'right',
      cellRenderer: () =>
        `<div class="action-btns">
          <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
        </div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(p.data.ledgerId);
        if (action === 'delete') this.confirmDelete(p.data);
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No cash/bank accounts found</p></div>'
  };

  // Modal state
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: CashBankForm = this.emptyModel();

  // Delete confirmation
  showDeleteConfirm = false;
  deleteTarget: CashBankRow | null = null;
  isDeleting = false;

  canAdd = false;
  canEdit = false;
  canDelete = false;

  constructor(
    private cbService: CashBankAccountService,
    private notify: NotificationService,
    private permission: PermissionService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.canAdd = this.permission.canAdd('Bank Account');
    this.canEdit = this.permission.canEdit('Bank Account');
    this.canDelete = this.permission.canDelete('Bank Account');
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.cbService.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res?.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) this.gridApi?.showNoRowsOverlay();
        else this.gridApi?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  openAdd(): void {
    if (!this.canAdd) { this.notify.error('You do not have permission to add'); return; }
    this.cbService.getSerialNo().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.model = this.emptyModel();
        if (res?.success && res.data) {
          this.model.ledgerCode = res.data;
        }
        this.modalTitle = 'Cash & Bank Account';
        this.showModal = true;
        this.cdr.detectChanges();
      },
      error: () => {
        this.model = this.emptyModel();
        this.modalTitle = 'Cash & Bank Account';
        this.showModal = true;
        this.cdr.detectChanges();
      }
    });
  }

  openEdit(id: number): void {
    if (!this.canEdit) { this.notify.error('You do not have permission to edit'); return; }
    this.cbService.getById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          const d = res.data;
          this.model = {
            ledgerId: d.ledgerId,
            ledgerCode: d.ledgerCode || '',
            ledgerName: d.ledgerName || '',
            type: d.type || 'Bank',
            accountNo: d.accountNo || '',
            bankName: d.bankName || '',
            branchName: d.branchName || '',
            bankIFSCCode: d.bankIFSCCode || '',
            accountName: d.accountName || '',
            openingDate: d.openingDate ? new Date(d.openingDate).toISOString().substring(0, 10) : new Date().toISOString().substring(0, 10),
            openingBalance: d.openingBalance || 0,
            crOrDr: d.crOrDr || 'Dr',
            isDefault: d.isDefault || false
          };
          this.modalTitle = 'Cash & Bank Account';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.ledgerName?.trim()) {
      this.notify.error('Name is required');
      return;
    }

    this.isSaving = true;
    const payload = {
      ledgerCode: this.model.ledgerCode,
      ledgerName: this.model.ledgerName,
      type: this.model.type,
      accountNo: this.model.accountNo,
      bankName: this.model.bankName,
      branchName: this.model.branchName,
      bankIFSCCode: this.model.bankIFSCCode,
      accountName: this.model.accountName,
      openingDate: this.model.openingDate,
      openingBalance: this.model.openingBalance,
      crOrDr: this.model.crOrDr
    };

    const isNew = this.model.ledgerId === 0;
    const req$ = isNew
      ? this.cbService.save(payload)
      : this.cbService.update(this.model.ledgerId, payload);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(res?.message ?? 'Operation failed');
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

  confirmDelete(row: CashBankRow): void {
    if (!this.canDelete) { this.notify.error('You do not have permission to delete'); return; }
    if (row.isDefault) {
      this.notify.error('The default value cannot be deleted');
      return;
    }
    this.deleteTarget = row;
    this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget) return;
    this.isDeleting = true;
    this.cbService.delete(this.deleteTarget.ledgerId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.loadData();
        } else {
          this.notify.error(res?.message ?? 'Failed to delete');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        this.notify.error('An error occurred while deleting');
        this.cdr.detectChanges();
      }
    });
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  private emptyModel(): CashBankForm {
    return {
      ledgerId: 0,
      ledgerCode: '',
      ledgerName: '',
      type: 'Bank',
      accountNo: '',
      bankName: '',
      branchName: '',
      bankIFSCCode: '',
      accountName: '',
      openingDate: new Date().toISOString().substring(0, 10),
      openingBalance: 0,
      crOrDr: 'Dr',
      isDefault: false
    };
  }

  private fmtNum(v: any): string {
    if (v == null) return '0.00';
    return Number(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
