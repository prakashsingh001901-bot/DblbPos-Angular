import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { RoleService, RoleItem } from '../../services/role.service';

@Component({
  selector: 'app-role-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './role-list.component.html',
  styleUrls: ['./role-list.component.scss']
})
export class RoleListComponent implements OnInit, OnDestroy {
  rowData: RoleItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'S.No',
      valueGetter: 'node.rowIndex + 1',
      filter: false,
      sortable: false,
      width: 80,
      minWidth: 70
    },
    {
      headerName: 'Role',
      field: 'name',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.goToPermission(p.data.name))
    },
    {
      headerName: 'Modules',
      field: 'moduleCount',
      filter: 'agNumberColumnFilter',
      sortable: true,
      width: 120,
      minWidth: 100
    },
    {
      headerName: 'Action',
      field: 'id',
      filter: false,
      sortable: false,
      width: 100,
      pinned: 'right',
      cellRenderer: () =>
        `<div class="action-btns">
          <button class="btn-icon info" data-action="permission" title="Permission"><i class="bi bi-shield-lock"></i></button>
          <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
        </div>`,
      onCellClicked: (p: any) => this.zone.run(() => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'permission') this.goToPermission(p.data.name);
        if (action === 'delete') this.confirmDelete(p.data);
      })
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No roles found</p></div>'
  };

  // Add Role Modal
  showModal = false;
  newRoleName = '';
  isSaving = false;

  constructor(
    private roleService: RoleService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone,
    private router: Router
  ) {}

  ngOnInit(): void {}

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
    this.roleService.getRoles().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) {
          this.gridApi?.showNoRowsOverlay();
        } else {
          this.gridApi?.hideOverlay();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  openAddModal(): void {
    this.newRoleName = '';
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
    this.newRoleName = '';
  }

  saveRole(): void {
    if (!this.newRoleName?.trim()) {
      this.notify.error('Enter Role');
      return;
    }
    if (this.newRoleName.trim().toUpperCase() === 'SUPERADMIN') {
      this.notify.error('Role Not Allowed.');
      return;
    }

    this.isSaving = true;
    this.roleService.createRole(this.newRoleName.trim()).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) {
          this.notify.success(r.message || 'Role added successfully');
          this.showModal = false;
          this.newRoleName = '';
          this.loadData();
        } else {
          this.notify.error(r.message || 'Error adding role');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSaving = false;
        this.notify.error(err?.error?.message || 'Error adding role');
        this.cdr.detectChanges();
      }
    });
  }

  goToPermission(roleName: string): void {
    this.router.navigate(['/app/role/permissions', roleName]);
  }

  async confirmDelete(role: RoleItem): Promise<void> {
    const confirmed = await this.notify.confirm(
      `Are you sure you want to delete role "${role.name}"?`,
      { type: 'danger', confirmText: 'Yes, Delete' }
    );
    if (confirmed) {
      this.deleteRole(role.id);
    }
  }

  private deleteRole(id: string): void {
    this.roleService.deleteRole(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) {
          this.notify.success(r.message || 'Deleted successfully');
          this.loadData();
        } else {
          this.notify.error(r.message || 'Error deleting role');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.notify.error(err?.error?.message || 'Error deleting role');
        this.cdr.detectChanges();
      }
    });
  }
}
