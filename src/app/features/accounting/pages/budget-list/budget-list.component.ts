import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { BudgetDetailsService } from '../../services/budget-details.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { AuthService } from '@core/authentication/auth.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface BudgetMasterView {
  budgetMasterId: number;
  name: string;
  attributeCategoryNameID: number;
  attributeCategoryName: string;
  fromDate: string;
  toDate: string;
  status: string;
}

interface DimensionCategory {
  attributeCategoryNameID: number;
  attributeCategoryName: string;
}

interface MasterFormModel {
  budgetMasterId: number;
  name: string;
  attributeCategoryNameID: number;
  fromDate: string;
  toDate: string;
  status: string;
}

@Component({
  selector: 'app-budget-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './budget-list.component.html',
  styleUrls: ['./budget-list.component.scss']
})
export class BudgetListComponent implements OnInit, OnDestroy {
  budgetList: BudgetMasterView[] = [];
  dimensionCategories: DimensionCategory[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();
  userEmail = '';
  hasBudgetApproval = false;

  // Modal state
  showModal = false;
  isSaving = false;
  masterForm: MasterFormModel = this.getEmptyForm();

  // Delete confirm
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // Edit confirm (has details warning)
  showEditConfirm = false;

  columnDefs: ColDef[] = [
    {
      headerName: 'Name', field: 'name', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 160, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.goToDetails(params.data)
    },
    {
      headerName: 'Dimension', field: 'attributeCategoryName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1.5, minWidth: 140, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'From Date', field: 'fromDate', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 110, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'To Date', field: 'toDate', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 110, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter',
      sortable: true, width: 140, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const s = (params.value ?? 'Open').toLowerCase();
        const cls = s === 'approved' ? 'active' : s === 'open' ? 'draft' : 'inactive';
        return `<span class="status-badge ${cls}">${params.value ?? 'Open'}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'budgetMasterId', filter: false, sortable: false, width: 140, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const div = document.createElement('div');
        div.className = 'action-btns';
        div.innerHTML = `
          <button class="btn-icon view" title="Details"><i class="bi bi-eye"></i></button>
          <button class="btn-icon edit" title="Edit"><i class="bi bi-pencil-square"></i></button>
          <button class="btn-icon delete" title="Delete"><i class="bi bi-trash3"></i></button>`;
        div.querySelector('.view')!.addEventListener('click', (e: Event) => { e.stopPropagation(); this.goToDetails(params.data); });
        div.querySelector('.edit')!.addEventListener('click', (e: Event) => { e.stopPropagation(); this.editMaster(params.data); });
        div.querySelector('.delete')!.addEventListener('click', (e: Event) => { e.stopPropagation(); this.confirmDelete(params.data); });
        return div;
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-bar-chart-line"></i></div><p>No budgets found</p></div>'
  };

  constructor(
    private budgetService: BudgetDetailsService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService,
    private auth: AuthService
  ) {}

  ngOnInit(): void {
    const user = this.auth.getCurrentUser();
    this.userEmail = user?.email ?? '';
    this.loadPermissions();
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
    this.loadData();
  }

  private loadPermissions(): void {
    if (!this.userEmail) return;
    this.budgetService.getUserPermissions(this.userEmail).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.data) this.hasBudgetApproval = res.data.budgetApproval ?? false;
      }
    });
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.budgetService.getAllMasters().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.budgetList = (res as any)?.data ?? [];
        this.isLoading = false;
        if (this.budgetList.length === 0) this.gridApi?.showNoRowsOverlay(); else this.gridApi?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  private loadDimensionCategories(): void {
    this.budgetService.getDimensionCategories().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.dimensionCategories = (res as any)?.data ?? []; this.cdr.detectChanges(); }
    });
  }

  // ─── Add/Edit Modal ───

  openAddModal(): void {
    this.masterForm = this.getEmptyForm();
    this.loadDimensionCategories();
    this.showModal = true;
    this.cdr.detectChanges();
  }

  editMaster(item: BudgetMasterView): void {
    if (item.status !== 'Open') {
      this.notify.warning("Only budgets with 'Open' status can be edited.", 'Not Allowed');
      return;
    }
    this.masterForm = {
      budgetMasterId: item.budgetMasterId,
      name: item.name,
      attributeCategoryNameID: item.attributeCategoryNameID,
      fromDate: item.fromDate ? item.fromDate.substring(0, 10) : this.todayStr(),
      toDate: item.toDate ? item.toDate.substring(0, 10) : this.defaultToDateStr(),
      status: item.status || 'Open'
    };
    this.loadDimensionCategories();
    this.showModal = true;
    this.cdr.detectChanges();
  }

  closeModal(): void {
    this.showModal = false;
    this.showEditConfirm = false;
    this.cdr.detectChanges();
  }

  saveMaster(): void {
    if (!this.masterForm.name?.trim()) { this.notify.error('Name is required.', 'Validation'); return; }
    if (!this.masterForm.attributeCategoryNameID) { this.notify.error('Dimension is required.', 'Validation'); return; }
    if (this.masterForm.toDate < this.masterForm.fromDate) { this.notify.error('To Date cannot be earlier than From Date.', 'Validation'); return; }

    const from = new Date(this.masterForm.fromDate);
    const maxTo = new Date(from.getFullYear() + 1, from.getMonth(), from.getDate());
    if (new Date(this.masterForm.toDate) > maxTo) { this.notify.error('Budget period cannot be more than 1 year.', 'Validation'); return; }

    this.isSaving = true;

    if (this.masterForm.budgetMasterId === 0) {
      this.budgetService.saveMaster(this.masterForm).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          this.isSaving = false;
          if (res.success) { this.notify.success(res.message ?? 'Budget added successfully.'); this.closeModal(); this.loadData(); }
          else { this.notify.error(res.message ?? 'Failed to save budget.'); }
          this.cdr.detectChanges();
        },
        error: () => { this.isSaving = false; this.cdr.detectChanges(); }
      });
    } else {
      // Check if details exist before updating
      this.budgetService.checkHasDetails(this.masterForm.budgetMasterId).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          if (res?.data === true) {
            this.showEditConfirm = true;
            this.isSaving = false;
            this.cdr.detectChanges();
          } else {
            this.performUpdate();
          }
        },
        error: () => { this.isSaving = false; this.cdr.detectChanges(); }
      });
    }
  }

  confirmEditWithDetails(): void {
    this.showEditConfirm = false;
    this.performUpdate();
  }

  private performUpdate(): void {
    this.isSaving = true;
    this.budgetService.updateMaster(this.masterForm).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) { this.notify.success(res.message ?? 'Budget updated successfully.'); this.closeModal(); this.loadData(); }
        else { this.notify.error(res.message ?? 'Failed to update budget.'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  // ─── Delete ───

  confirmDelete(item: BudgetMasterView): void {
    if (item.status !== 'Open') {
      this.notify.warning("Only budgets with 'Open' status can be deleted.", 'Not Allowed');
      return;
    }
    this.deleteId = item.budgetMasterId;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.budgetService.deleteMaster(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false; this.showDeleteConfirm = false;
        if (res.success) { this.notify.success(res.message ?? 'Budget deleted successfully.'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete budget.'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  // ─── Navigate to Details ───

  goToDetails(item: BudgetMasterView): void {
    if (item.status === 'Sent For Approval' && !this.hasBudgetApproval) {
      this.notify.warning('You cannot view or edit a budget once it is sent for approval.', 'Access Denied');
      return;
    }
    this.budgetService.checkDimensionExists(item.attributeCategoryNameID).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.data) {
          this.router.navigate(['/app/budget/details', item.budgetMasterId, item.attributeCategoryNameID]);
        } else {
          this.notify.warning('Attribute Dimension does not exist.', 'Not Found');
        }
      }
    });
  }

  onFromDateChange(): void {
    if (!this.masterForm.fromDate) return;
    const from = new Date(this.masterForm.fromDate);
    const nextYear = new Date(from.getFullYear() + 1, from.getMonth(), 0); // last day of (month-1) next year
    this.masterForm.toDate = nextYear.toISOString().substring(0, 10);
    this.cdr.detectChanges();
  }

  // ─── Helpers ───

  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  private getEmptyForm(): MasterFormModel {
    return {
      budgetMasterId: 0,
      name: '',
      attributeCategoryNameID: 0,
      fromDate: this.todayStr(),
      toDate: this.defaultToDateStr(),
      status: 'Open'
    };
  }

  private todayStr(): string { return new Date().toISOString().substring(0, 10); }

  private defaultToDateStr(): string {
    const d = new Date();
    const end = new Date(d.getFullYear() + 1, d.getMonth(), d.getDate() - 1);
    return end.toISOString().substring(0, 10);
  }

  get isEditMode(): boolean { return this.masterForm.budgetMasterId > 0; }
}
