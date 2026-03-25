import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';

interface WorkWeekItem {
  id: number;
  name: string;
  monday: boolean;
  tuesday: boolean;
  wednesday: boolean;
  thursday: boolean;
  friday: boolean;
  saturday: boolean;
  sunday: boolean;
  totalWorkDays: number;
  isActive: boolean;
}

@Component({
  selector: 'app-work-week-pattern-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './work-week-pattern-list.component.html',
  styleUrls: ['./work-week-pattern-list.component.scss']
})
export class WorkWeekPatternListComponent implements OnInit, OnDestroy {
  rowData: WorkWeekItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Name',
      field: 'name',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 180,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.id))
    },
    {
      headerName: 'Mon',
      field: 'monday',
      filter: false,
      sortable: true,
      width: 80,
      cellRenderer: (p: any) => this.dayBadge(p.value)
    },
    {
      headerName: 'Tue',
      field: 'tuesday',
      filter: false,
      sortable: true,
      width: 80,
      cellRenderer: (p: any) => this.dayBadge(p.value)
    },
    {
      headerName: 'Wed',
      field: 'wednesday',
      filter: false,
      sortable: true,
      width: 80,
      cellRenderer: (p: any) => this.dayBadge(p.value)
    },
    {
      headerName: 'Thu',
      field: 'thursday',
      filter: false,
      sortable: true,
      width: 80,
      cellRenderer: (p: any) => this.dayBadge(p.value)
    },
    {
      headerName: 'Fri',
      field: 'friday',
      filter: false,
      sortable: true,
      width: 80,
      cellRenderer: (p: any) => this.dayBadge(p.value)
    },
    {
      headerName: 'Sat',
      field: 'saturday',
      filter: false,
      sortable: true,
      width: 80,
      cellRenderer: (p: any) => this.dayBadge(p.value)
    },
    {
      headerName: 'Sun',
      field: 'sunday',
      filter: false,
      sortable: true,
      width: 80,
      cellRenderer: (p: any) => this.dayBadge(p.value)
    },
    {
      headerName: 'Total Days',
      field: 'totalWorkDays',
      filter: false,
      sortable: true,
      width: 110,
      type: 'numericColumn',
      cellRenderer: (p: any) => `<span class="total-days-badge">${p.value ?? 0}</span>`
    },
    {
      headerName: 'Active',
      field: 'isActive',
      filter: false,
      sortable: true,
      width: 100,
      cellRenderer: (p: any) => {
        const label = p.value ? 'Active' : 'Inactive';
        const cls = p.value ? 'active' : 'inactive';
        return `<span class="status-badge ${cls}">${label}</span>`;
      }
    },
    {
      headerName: 'Action',
      field: 'id',
      filter: false,
      sortable: false,
      width: 120,
      pinned: 'right',
      cellRenderer: () =>
        `<div class="action-btns">
          <button class="btn-icon edit" data-action="edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button>
        </div>`,
      onCellClicked: (p: any) => this.zone.run(() => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.id);
        if (a === 'delete') this.confirmDelete(p.data.id);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No work week patterns found</p></div>'
  };

  // Add/Edit modal
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: WorkWeekItem = this.emptyModel();

  // Delete modal
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  constructor(
    private api: ApiService,
    private notify: NotificationService,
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
    this.api.get<WorkWeekItem[]>('/EmployeeWorkWeek/list').pipe(takeUntil(this.destroy$)).subscribe({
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

  openAdd(): void {
    this.model = this.emptyModel();
    this.modalTitle = 'Add Work Week Pattern';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<WorkWeekItem>(`/EmployeeWorkWeek/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.modalTitle = 'Edit Work Week Pattern';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.name?.trim()) {
      this.notify.warning('Name is required');
      return;
    }
    if (this.model.totalWorkDays === 0) {
      this.notify.warning('At least one work day must be selected');
      return;
    }

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/EmployeeWorkWeek', this.model)
      : this.api.put<any>('/EmployeeWorkWeek', this.model);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) {
          this.notify.success(r.message);
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(r.message);
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSaving = false;
        const msg = err?.error?.message ?? 'Save failed';
        this.notify.error(msg);
        this.cdr.detectChanges();
      }
    });
  }

  confirmDelete(id: number): void {
    this.deleteId = id;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/EmployeeWorkWeek/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (r.success) {
          this.notify.success('Deleted successfully');
          this.loadData();
        } else {
          this.notify.error(r.message);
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

  /** Recalculate total work days when any day checkbox changes */
  onDayChanged(): void {
    this.model.totalWorkDays = this.calculateTotalDays();
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  // ── Helpers ──

  private calculateTotalDays(): number {
    let count = 0;
    if (this.model.monday) count++;
    if (this.model.tuesday) count++;
    if (this.model.wednesday) count++;
    if (this.model.thursday) count++;
    if (this.model.friday) count++;
    if (this.model.saturday) count++;
    if (this.model.sunday) count++;
    return count;
  }

  private dayBadge(val: boolean): string {
    return val
      ? '<span class="day-badge on">Yes</span>'
      : '<span class="day-badge off">No</span>';
  }

  private emptyModel(): WorkWeekItem {
    return {
      id: 0,
      name: '',
      monday: true,
      tuesday: true,
      wednesday: true,
      thursday: true,
      friday: true,
      saturday: false,
      sunday: false,
      totalWorkDays: 5,
      isActive: true
    };
  }
}
