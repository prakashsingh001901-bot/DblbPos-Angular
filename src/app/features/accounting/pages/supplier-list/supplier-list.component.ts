import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SupplierService } from '../../services/supplier.service';
import { SupplierListItem } from '@core/models/supplier.models';

/**
 * Supplier List — matches Blazor SupplierList.razor
 * Uses LedgerById(22) via SupplierController.
 * Columns: S.No, Code, Supplier Name (link to edit), Email, Phone, Address, Balance, Action.
 */
@Component({
  selector: 'app-supplier-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './supplier-list.component.html',
  styleUrls: ['./supplier-list.component.scss']
})
export class SupplierListComponent implements OnInit, OnDestroy {
  rowData: SupplierListItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1', filter: false,
      sortable: false, width: 70, pinned: 'left',
      cellRendererParams: { priority: 3 }
    },
    { headerName: 'Code', field: 'ledgerCode', filter: 'agTextColumnFilter', sortable: true, width: 120, cellRendererParams: { priority: 3 } },
    {
      headerName: 'Supplier Name', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.router.navigate(['/app/supplier/edit', params.data.ledgerId]),
      cellRendererParams: { priority: 1 }
    },
    { headerName: 'Email', field: 'email', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 160, cellRendererParams: { priority: 3 } },
    { headerName: 'Phone', field: 'phone', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 2 } },
    { headerName: 'Address', field: 'address', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 200, cellRendererParams: { priority: 4 } },
    { headerName: 'Balance', field: 'balance', filter: 'agTextColumnFilter', sortable: true, width: 120, cellRendererParams: { priority: 2 } },
    {
      headerName: 'Action', field: 'ledgerId', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.router.navigate(['/app/supplier/edit', params.data.ledgerId]);
        if (action === 'delete') this.confirmDelete(params.data.ledgerId);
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
    paginationPageSize: 10,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-truck"></i></div><p>No suppliers found</p></div>'
  };

  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  constructor(
    private supplierService: SupplierService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.supplierService.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.rowData = res?.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Supplier', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true;
  }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.supplierService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isDeleting = false; this.showDeleteConfirm = false;
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }
}
