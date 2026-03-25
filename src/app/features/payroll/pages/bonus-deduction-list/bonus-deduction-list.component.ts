import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { BonusDeductionService, BonusDeductionListItem } from '../../services/bonus-deduction.service';
import { NotificationService } from '@core/services/notification.service';

@Component({
  selector: 'app-bonus-deduction-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './bonus-deduction-list.component.html',
  styleUrls: ['./bonus-deduction-list.component.scss']
})
export class BonusDeductionListComponent implements OnInit, OnDestroy {
  rowData: BonusDeductionListItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Employee Code', field: 'employeeCode', filter: 'agTextColumnFilter',
      sortable: true, width: 160
    },
    {
      headerName: 'Employee Name', field: 'employeeName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.goEdit(p.data.bonusDeductionId))
    },
    {
      headerName: 'Date', field: 'date', filter: 'agTextColumnFilter',
      sortable: true, width: 140,
      valueFormatter: (p: any) => {
        if (!p.value) return '';
        const d = new Date(p.value);
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
      }
    },
    {
      headerName: 'Bonus Amount', field: 'bonusAmount', filter: 'agNumberColumnFilter',
      sortable: true, width: 150,
      valueFormatter: (p: any) => p.value != null
        ? p.value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : '0.00',
      cellStyle: { textAlign: 'right' }
    },
    {
      headerName: 'Deduction Amount', field: 'deductionAmount', filter: 'agNumberColumnFilter',
      sortable: true, width: 170,
      valueFormatter: (p: any) => p.value != null
        ? p.value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : '0.00',
      cellStyle: { textAlign: 'right' }
    },
    {
      headerName: 'Action', field: 'bonusDeductionId', filter: false, sortable: false,
      width: 110, pinned: 'right',
      cellRenderer: () =>
        `<div class="action-btns">
          <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
        </div>`,
      onCellClicked: (p: any) => this.zone.run(() => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.goEdit(p.data.bonusDeductionId);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No bonus deductions found</p></div>'
  };

  showDeleteConfirm = false;
  deleteTarget: BonusDeductionListItem | null = null;
  isDeleting = false;

  constructor(
    private service: BonusDeductionService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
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
    this.router.navigate(['/app/payroll/bonus-deduction/edit', id]);
  }

  confirmDelete(row: BonusDeductionListItem): void {
    this.deleteTarget = row;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget) return;
    this.isDeleting = true;
    this.service.delete(this.deleteTarget.bonusDeductionId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.loadData();
        } else {
          this.notify.error(res?.message || 'Delete failed');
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

  closeDeleteConfirm(): void {
    this.showDeleteConfirm = false;
  }
}
