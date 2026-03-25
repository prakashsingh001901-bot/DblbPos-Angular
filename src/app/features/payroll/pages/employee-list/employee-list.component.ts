import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { EmployeeService, EmployeeListItem } from '../../services/employee.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

@Component({
  selector: 'app-employee-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './employee-list.component.html',
  styleUrls: ['./employee-list.component.scss']
})
export class EmployeeListComponent implements OnInit, OnDestroy {
  rowData: EmployeeListItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Employee Code', field: 'employeeCode', filter: 'agTextColumnFilter',
      sortable: true, width: 140
    },
    {
      headerName: 'Employee Name', field: 'employeeName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.employeeId))
    },
    {
      headerName: 'Designation', field: 'designationName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140
    },
    {
      headerName: 'Address', field: 'address', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 160
    },
    {
      headerName: 'Phone', field: 'phoneNumber', filter: 'agTextColumnFilter',
      sortable: true, width: 130
    },
    {
      headerName: 'Email', field: 'email', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 180
    },
    {
      headerName: 'Action', field: 'employeeId', filter: false, sortable: false,
      width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        this.zone.run(() => {
          const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
          if (a === 'edit') this.openEdit(p.data.employeeId);
          if (a === 'delete') this.confirmDelete(p.data.employeeId);
        });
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No employees found</p></div>'
  };

  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  constructor(
    private employeeService: EmployeeService,
    private notify: NotificationService,
    public permissions: PermissionService,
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
    this.employeeService.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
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

  openEdit(id: number): void {
    if (!this.permissions.require('Employee', 'edit')) return;
    this.router.navigate(['/app/payroll/employee/edit', id]);
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Employee', 'delete')) return;
    this.deleteId = id;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.employeeService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (r.success) { this.notify.success('Deleted'); this.loadData(); }
        else { this.notify.error(r.message); }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        this.cdr.detectChanges();
      }
    });
  }

  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }
}
