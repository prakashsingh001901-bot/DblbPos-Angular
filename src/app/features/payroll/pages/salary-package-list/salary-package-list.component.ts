import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { SalaryPackageService, SalaryPackageListItem } from '../../services/salary-package.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

@Component({
  selector: 'app-salary-package-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './salary-package-list.component.html',
  styleUrls: ['./salary-package-list.component.scss']
})
export class SalaryPackageListComponent implements OnInit, OnDestroy {
  rowData: SalaryPackageListItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Package Name', field: 'salaryPackageName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.goEdit(p.data.salaryPackageId))
    },
    {
      headerName: 'Status', field: 'isActive', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => {
        const active = p.value;
        return active
          ? '<span class="status-badge active">Active</span>'
          : '<span class="status-badge inactive">Inactive</span>';
      }
    },
    {
      headerName: 'Narration', field: 'narration', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200
    },
    {
      headerName: 'Action', field: 'salaryPackageId', filter: false, sortable: false,
      width: 110, pinned: 'right',
      cellRenderer: () =>
        `<div class="action-btns">
          <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
        </div>`,
      onCellClicked: (p: any) => this.zone.run(() => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.goEdit(p.data.salaryPackageId);
        if (action === 'delete') this.confirmDelete(p.data);
      })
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No salary packages found</p></div>'
  };

  showDeleteConfirm = false;
  deleteTarget: SalaryPackageListItem | null = null;
  isDeleting = false;

  canAdd = false;
  canEdit = false;
  canDelete = false;

  constructor(
    private service: SalaryPackageService,
    private notify: NotificationService,
    private permission: PermissionService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.canAdd = this.permission.canAdd('Salary Package');
    this.canEdit = this.permission.canEdit('Salary Package');
    this.canDelete = this.permission.canDelete('Salary Package');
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
    this.service.getAll().pipe(takeUntil(this.destroy$)).subscribe({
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

  goEdit(id: number): void {
    if (!this.canEdit) { this.notify.error('You do not have permission to edit'); return; }
    this.router.navigate(['/app/payroll/salary-package/edit', id]);
  }

  confirmDelete(row: SalaryPackageListItem): void {
    if (!this.canDelete) { this.notify.error('You do not have permission to delete'); return; }
    this.deleteTarget = row;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget) return;
    this.isDeleting = true;
    this.service.delete(this.deleteTarget.salaryPackageId).pipe(takeUntil(this.destroy$)).subscribe({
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

  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }
}
