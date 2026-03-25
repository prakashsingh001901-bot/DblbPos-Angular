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
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface ShiftScheduleItem {
  shiftScheduleMasterrId: number;
  employeeId: number;
  shiftId: number;
  effectiveDateFrom: string;
  effectiveDateTo: string | null;
  isActive: boolean;
  reason: string;
  employeeName?: string;
  shiftTypeName?: string;
}

interface LookupItem { value: number; label: string; }

@Component({
  selector: 'app-shift-schedule-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './shift-schedule-list.component.html',
  styleUrls: ['./shift-schedule-list.component.scss']
})
export class ShiftScheduleListComponent implements OnInit, OnDestroy {
  rowData: ShiftScheduleItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  employees: LookupItem[] = [];
  shiftTypes: LookupItem[] = [];

  columnDefs: ColDef[] = [
    {
      headerName: 'Employee',
      field: 'employeeName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 180,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.shiftScheduleMasterrId))
    },
    {
      headerName: 'Shift Type',
      field: 'shiftTypeName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 150
    },
    {
      headerName: 'Reason',
      field: 'reason',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 150
    },
    {
      headerName: 'From Date',
      field: 'effectiveDateFrom',
      filter: 'agDateColumnFilter',
      sortable: true,
      width: 140,
      valueFormatter: (p: any) => this.formatDate(p.value)
    },
    {
      headerName: 'To Date',
      field: 'effectiveDateTo',
      filter: 'agDateColumnFilter',
      sortable: true,
      width: 140,
      valueFormatter: (p: any) => this.formatDate(p.value)
    },
    {
      headerName: 'Active',
      field: 'isActive',
      filter: false,
      sortable: true,
      width: 110,
      cellRenderer: (p: any) => {
        const label = p.value ? 'Active' : 'Inactive';
        const cls = p.value ? 'active' : 'inactive';
        return `<span class="status-badge ${cls}">${label}</span>`;
      }
    },
    {
      headerName: 'Action',
      field: 'shiftScheduleMasterrId',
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
        if (a === 'edit') this.openEdit(p.data.shiftScheduleMasterrId);
        if (a === 'delete') this.confirmDelete(p.data);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No shift schedules found</p></div>'
  };

  // Add/Edit modal
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model = this.emptyModel();

  // Delete modal
  showDeleteConfirm = false;
  deleteTarget: ShiftScheduleItem | null = null;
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
    this.loadLookups();
    this.loadData();
  }

  private loadLookups(): void {
    this.api.get<any[]>('/EmployeeShiftSchedule/employees').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.employees = (r.data ?? []).map((e: any) => ({ value: e.employeeId, label: e.employeeName }));
        this.cdr.detectChanges();
      }
    });
    this.api.get<any[]>('/EmployeeShiftSchedule/shift-types').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.shiftTypes = (r.data ?? []).map((s: any) => ({ value: s.workShiftMasterId, label: s.name }));
        this.cdr.detectChanges();
      }
    });
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<ShiftScheduleItem[]>('/EmployeeShiftSchedule/list').pipe(takeUntil(this.destroy$)).subscribe({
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
    this.modalTitle = 'Add Schedule';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<ShiftScheduleItem>(`/EmployeeShiftSchedule/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          const d = r.data;
          this.model = {
            shiftScheduleMasterrId: d.shiftScheduleMasterrId,
            employeeId: d.employeeId,
            shiftId: d.shiftId,
            effectiveDateFrom: d.effectiveDateFrom ? new Date(d.effectiveDateFrom).toISOString().split('T')[0] : '',
            effectiveDateTo: d.effectiveDateTo ? new Date(d.effectiveDateTo).toISOString().split('T')[0] : '',
            isActive: d.isActive,
            reason: d.reason ?? ''
          };
          this.modalTitle = 'Edit Schedule';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.employeeId) {
      this.notify.warning('Employee is required');
      return;
    }
    if (!this.model.shiftId) {
      this.notify.warning('Shift Type is required');
      return;
    }
    if (!this.model.reason?.trim()) {
      this.notify.warning('Reason is required');
      return;
    }
    if (!this.model.effectiveDateFrom) {
      this.notify.warning('Effective From date is required');
      return;
    }
    if (this.model.effectiveDateTo && this.model.effectiveDateTo < this.model.effectiveDateFrom) {
      this.notify.warning('Effective To date cannot be before From date');
      return;
    }

    this.isSaving = true;
    const isNew = this.model.shiftScheduleMasterrId === 0;
    const payload: any = {
      shiftScheduleMasterrId: this.model.shiftScheduleMasterrId,
      employeeId: this.model.employeeId,
      shiftId: this.model.shiftId,
      effectiveDateFrom: this.model.effectiveDateFrom,
      effectiveDateTo: this.model.effectiveDateTo || null,
      isActive: this.model.isActive,
      reason: this.model.reason.trim()
    };

    const req$ = isNew
      ? this.api.post<any>('/EmployeeShiftSchedule', payload)
      : this.api.put<any>('/EmployeeShiftSchedule', payload);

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

  confirmDelete(item: ShiftScheduleItem): void {
    this.deleteTarget = item;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget) return;
    this.isDeleting = true;
    this.api.delete<any>(`/EmployeeShiftSchedule/${this.deleteTarget.shiftScheduleMasterrId}`).pipe(takeUntil(this.destroy$)).subscribe({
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

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  private formatDate(val: any): string {
    if (!val) return '';
    const d = new Date(val);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }

  private emptyModel() {
    const today = new Date().toISOString().split('T')[0];
    return {
      shiftScheduleMasterrId: 0,
      employeeId: 0,
      shiftId: 0,
      effectiveDateFrom: today,
      effectiveDateTo: '' as string,
      isActive: true,
      reason: ''
    };
  }
}
