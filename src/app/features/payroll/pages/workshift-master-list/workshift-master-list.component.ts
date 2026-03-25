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

interface WorkShiftItem {
  workShiftMasterId: number;
  name: string;
  startTime: string | null;
  endTime: string | null;
  isNightShift: boolean;
  isActive: boolean;
  workHours: number;
  minimumWorkHours: number;
  minimumHalfDayWorkHours: number;
  enableUserActiveNotification: boolean;
}

@Component({
  selector: 'app-workshift-master-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './workshift-master-list.component.html',
  styleUrls: ['./workshift-master-list.component.scss']
})
export class WorkshiftMasterListComponent implements OnInit, OnDestroy {
  rowData: WorkShiftItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Shift Name',
      field: 'name',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 180,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.workShiftMasterId))
    },
    {
      headerName: 'Start Time',
      field: 'startTime',
      filter: false,
      sortable: true,
      width: 120,
      valueFormatter: (p: any) => this.formatTime(p.value)
    },
    {
      headerName: 'End Time',
      field: 'endTime',
      filter: false,
      sortable: true,
      width: 120,
      valueFormatter: (p: any) => this.formatTime(p.value)
    },
    {
      headerName: 'Work Hours',
      field: 'workHours',
      filter: false,
      sortable: true,
      width: 120,
      type: 'numericColumn'
    },
    {
      headerName: 'Min Work Hours',
      field: 'minimumWorkHours',
      filter: false,
      sortable: true,
      width: 140,
      type: 'numericColumn'
    },
    {
      headerName: 'Min HalfDay Hours',
      field: 'minimumHalfDayWorkHours',
      filter: false,
      sortable: true,
      width: 160,
      type: 'numericColumn'
    },
    {
      headerName: 'Night Shift',
      field: 'isNightShift',
      filter: false,
      sortable: true,
      width: 120,
      cellRenderer: (p: any) => {
        const label = p.value ? 'Yes' : 'No';
        const cls = p.value ? 'active' : 'inactive';
        return `<span class="status-badge ${cls}">${label}</span>`;
      }
    },
    {
      headerName: 'Active',
      field: 'isActive',
      filter: false,
      sortable: true,
      width: 100,
      cellRenderer: (p: any) => {
        const checked = p.value ? 'checked' : '';
        return `<div class="toggle-wrapper"><input type="checkbox" class="toggle-checkbox" ${checked} data-action="toggle" /></div>`;
      },
      onCellClicked: (p: any) => {
        const target = p.event?.target as HTMLElement;
        if (target?.closest('[data-action="toggle"]')) {
          this.zone.run(() => this.toggleActive(p.data));
        }
      }
    },
    {
      headerName: 'Action',
      field: 'workShiftMasterId',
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
        if (a === 'edit') this.openEdit(p.data.workShiftMasterId);
        if (a === 'delete') this.confirmDelete(p.data.workShiftMasterId);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No work shifts found</p></div>'
  };

  // Add/Edit modal
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: WorkShiftItem = this.emptyModel();
  modalStartTime = '';
  modalEndTime = '';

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
    this.api.get<WorkShiftItem[]>('/EmployeeWorkShift/list').pipe(takeUntil(this.destroy$)).subscribe({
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
    this.model.isActive = true;
    this.modalStartTime = '';
    this.modalEndTime = '';
    this.modalTitle = 'Add Work Shift';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<WorkShiftItem>(`/EmployeeWorkShift/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.modalStartTime = this.toTimeInput(r.data.startTime);
          this.modalEndTime = this.toTimeInput(r.data.endTime);
          this.modalTitle = 'Edit Work Shift';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.name?.trim()) {
      this.notify.warning('Shift Name is required');
      return;
    }
    if (this.model.workHours < 0 || this.model.workHours > 12) {
      this.notify.warning('Work Hours must be between 0 and 12');
      return;
    }
    if (this.model.minimumWorkHours < 0 || this.model.minimumWorkHours > 12) {
      this.notify.warning('Minimum Work Hours must be between 0 and 12');
      return;
    }
    if (this.model.minimumHalfDayWorkHours < 0 || this.model.minimumHalfDayWorkHours > 12) {
      this.notify.warning('Minimum HalfDay Work Hours must be between 0 and 12');
      return;
    }
    if (this.model.minimumWorkHours > this.model.workHours) {
      this.notify.warning('Minimum Work Hours cannot exceed Work Hours');
      return;
    }
    if (this.model.minimumHalfDayWorkHours > this.model.minimumWorkHours) {
      this.notify.warning('Minimum HalfDay Work Hours cannot exceed Minimum Work Hours');
      return;
    }

    // Build start/end time from time inputs
    this.model.startTime = this.modalStartTime ? this.toISOFromTime(this.modalStartTime) : null;
    this.model.endTime = this.modalEndTime ? this.toISOFromTime(this.modalEndTime) : null;

    this.isSaving = true;
    const isNew = this.model.workShiftMasterId === 0;
    const req$ = isNew
      ? this.api.post<any>('/EmployeeWorkShift', this.model)
      : this.api.put<any>('/EmployeeWorkShift', this.model);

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

  toggleActive(item: WorkShiftItem): void {
    this.api.put<any>(`/EmployeeWorkShift/toggle-active/${item.workShiftMasterId}`, {}).pipe(takeUntil(this.destroy$)).subscribe({
      next: (r: any) => {
        if (r.success) {
          item.isActive = r.isActive ?? !item.isActive;
          this.notify.success('Updated successfully');
          this.gridApi?.refreshCells({ force: true });
        } else {
          this.notify.error(r.message);
        }
        this.cdr.detectChanges();
      },
      error: () => {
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
    this.api.delete<any>(`/EmployeeWorkShift/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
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

  /** When Work Hours changes, cap at 0-12 and auto-calculate End Time */
  onWorkHoursChange(): void {
    if (this.model.workHours > 12) {
      this.model.workHours = 12;
      this.notify.warning('Work hours cannot exceed 12');
    } else if (this.model.workHours < 0) {
      this.model.workHours = 0;
      this.notify.warning('Work hours cannot be negative');
    }
    this.calculateEndTime();
  }

  /** When Start Time changes, auto-calculate End Time */
  onStartTimeChange(): void {
    this.calculateEndTime();
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  // ── Helpers ──

  private calculateEndTime(): void {
    if (this.modalStartTime && this.model.workHours > 0) {
      const [h, m] = this.modalStartTime.split(':').map(Number);
      const totalMinutes = h * 60 + m + this.model.workHours * 60;
      const endH = Math.floor(totalMinutes / 60) % 24;
      const endM = Math.round(totalMinutes % 60);
      this.modalEndTime = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`;
    }
  }

  private formatTime(val: string | null): string {
    if (!val) return '';
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return '';
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } catch {
      return '';
    }
  }

  private toTimeInput(val: string | null): string {
    if (!val) return '';
    try {
      const d = new Date(val);
      if (isNaN(d.getTime())) return '';
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    } catch {
      return '';
    }
  }

  private toISOFromTime(time: string): string {
    const [h, m] = time.split(':').map(Number);
    const d = new Date(2000, 0, 1, h, m, 0);
    return d.toISOString();
  }

  private emptyModel(): WorkShiftItem {
    return {
      workShiftMasterId: 0,
      name: '',
      startTime: null,
      endTime: null,
      isNightShift: false,
      isActive: true,
      workHours: 0,
      minimumWorkHours: 0,
      minimumHalfDayWorkHours: 0,
      enableUserActiveNotification: false
    };
  }
}
