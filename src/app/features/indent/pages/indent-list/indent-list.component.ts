import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { IndentService } from '../../services/indent.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';

interface IndentRow {
  indentId: number;
  indentNo: string;
  employeeName: string;
  employeeCode: string;
  warehouseName: string;
  indentDate: string;
  status: string;
}

/**
 * Indent List — matches Blazor IndentList.razor
 * Two tabs: Requested + Assigned (matching Blazor RadzenTabs)
 */
@Component({
  selector: 'app-indent-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './indent-list.component.html',
  styleUrls: ['./indent-list.component.scss']
})
export class IndentListComponent implements OnInit, OnDestroy {
  // ── Data ──
  requestedData: IndentRow[] = [];
  assignedData: IndentRow[] = [];
  rowData: IndentRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Tabs — matches Blazor RadzenTabs (Requested / Assigned) ──
  activeTab: 'requested' | 'assigned' = 'requested';

  // ── Filters ──
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterIndentNo = '';
  filterDateRange = 7;

  // ── Delete ──
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // ── Action dropdown ──
  openDropdownId: number | null = null;
  dropdownPosition = { top: 0, left: 0 };

  // ── Permission check ──
  canShow = true;

  // ── Grid columns ──
  columnDefs: ColDef[] = [
    {
      headerName: 'Indent No', field: 'indentNo', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.viewIndent(params.data.indentId)
    },
    {
      headerName: 'Employee Name', field: 'employeeName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 180, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Employee Code', field: 'employeeCode', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 130, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Indent Date', field: 'indentDate', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDate(p.value),
      filterParams: {
        comparator: (filterDate: Date, cellValue: string) => {
          if (!cellValue) return -1;
          const cell = new Date(cellValue);
          const filter = new Date(filterDate.getFullYear(), filterDate.getMonth(), filterDate.getDate());
          return cell.getTime() - filter.getTime();
        }
      }
    },
    {
      headerName: 'Status', field: 'status', filter: 'agTextColumnFilter',
      sortable: true, width: 150, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        // Matches Blazor IndentList.razor status badge mapping exactly
        const s = (params.value ?? '').toLowerCase();
        let cls = 'danger'; // Blazor: everything else → bg-lightred
        if (s === 'complete') cls = 'active';       // bg-lightgreen
        else if (s === 'partial') cls = 'warning';   // bg-lightyellow
        else if (s === 'shortclose') cls = 'purple'; // bg-lightpurple
        else if (s === 'open') cls = 'muted';        // bg-lightgrey
        return `<span class="status-badge ${cls}">${params.value ?? ''}</span>`;
      }
    },
    {
      headerName: 'Action', field: 'indentId', filter: false, sortable: false,
      width: 80, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        this.toggleDropdown(params.data.indentId, params.event);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-receipt"></i></div><p>No indents found</p></div>'
  };

  constructor(
    private indentService: IndentService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
  }

  // ── Lookup loading ──
  private loadLookups(): void {
    this.indentService.getSearchLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.filterDateRange = d.filterDateRange ?? 7;
        this.resetFilterDefaults();
        this.searchIndents();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchIndents();
      }
    });
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    this.filterToDate = this.toISODate(now);
    this.filterFromDate = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterIndentNo = '';
  }

  // ── Search / Filters ──
  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchIndents();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.searchIndents();
  }

  private searchIndents(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterIndentNo) params.indentNo = this.filterIndentNo.trim();

    this.indentService.search(params).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? {};
        this.requestedData = d.requested ?? [];
        this.assignedData = d.assigned ?? [];
        this.applyTab();
        this.isLoading = false;
        if (this.requestedData.length === 0 && this.assignedData.length === 0) {
          this.notify.info('No data found');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.requestedData = [];
        this.assignedData = [];
        this.rowData = [];
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  // ── Tabs ──
  setTab(tab: 'requested' | 'assigned'): void {
    this.activeTab = tab;
    this.applyTab();
  }

  private applyTab(): void {
    if (this.activeTab === 'assigned') {
      this.rowData = [...this.assignedData];
    } else {
      this.rowData = [...this.requestedData];
    }
    if (this.rowData.length === 0) {
      this.gridApi?.showNoRowsOverlay();
    } else {
      this.gridApi?.hideOverlay();
    }
  }

  get tabCounts() {
    return {
      requested: this.requestedData.length,
      assigned: this.assignedData.length
    };
  }

  // ── Actions ──
  viewIndent(id: number): void {
    this.router.navigate(['/app/indent/view', id]);
  }

  // ── Action dropdown ──
  toggleDropdown(id: number, event?: Event): void {
    event?.stopPropagation();
    if (this.openDropdownId === id) {
      this.openDropdownId = null;
      this.cdr.detectChanges();
      return;
    }
    if (event) {
      const me = event as MouseEvent;
      const menuHeight = 200;
      const menuWidth = 220;
      let top = me.clientY;
      let left = me.clientX - menuWidth;
      if (top + menuHeight > window.innerHeight) top = window.innerHeight - menuHeight - 8;
      if (left < 8) left = 8;
      this.dropdownPosition = { top, left };
    }
    this.openDropdownId = id;
    this.cdr.detectChanges();
  }

  getRowById(id: number): IndentRow | undefined {
    const all = [...this.requestedData, ...this.assignedData];
    return all.find(x => x.indentId === id);
  }

  // ── Delete — matches Blazor IndentList.razor Delete() ──
  // Blazor: checks permission, shows confirm dialog, then checks status server-side
  confirmDelete(id: number): void {
    if (!this.permissions.require('Indent', 'delete')) return;
    this.openDropdownId = null;
    this.deleteId = id;
    this.showDeleteConfirm = true;
  }

  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.indentService.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (res.success) {
          this.notify.success('Deleted successfully');
          this.searchIndents();
        } else {
          this.notify.error(res.message ?? 'Cannot delete. Already in use.');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Excel Export ──
  exportExcel(): void {
    if (!this.rowData.length) {
      this.notify.info('No data to export');
      return;
    }

    const headers = ['S.No', 'Indent No', 'Employee Name', 'Employee Code', 'Warehouse', 'Indent Date', 'Status'];
    const rows = this.rowData.map((item, i) => [
      i + 1,
      item.indentNo ?? '',
      item.employeeName ?? '',
      item.employeeCode ?? '',
      item.warehouseName ?? '',
      this.fmtDate(item.indentDate),
      item.status ?? ''
    ]);

    let csv = headers.join(',') + '\n';
    rows.forEach(row => {
      csv += row.map(v => `"${v}"`).join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'IndentList.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // ── Utilities ──
  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  private toISODate(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
