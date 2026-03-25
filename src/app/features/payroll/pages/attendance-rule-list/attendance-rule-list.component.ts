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

interface AttendanceRuleItem {
  attendanceRulesMasterId: number;
  ruleName: string;
  ruleType: string;
  shiftScheduleId: number;
  valueMinutes: number;
  valueHours: number;
  isActive: boolean;
  shiftName?: string;
}

interface LookupItem { value: any; label: string; }

@Component({
  selector: 'app-attendance-rule-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './attendance-rule-list.component.html',
  styleUrls: ['./attendance-rule-list.component.scss']
})
export class AttendanceRuleListComponent implements OnInit, OnDestroy {
  rowData: AttendanceRuleItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  shiftTypes: LookupItem[] = [];
  ruleTypeOptions: LookupItem[] = [
    { value: 'Late Grace', label: 'Late Grace' },
    { value: 'Early Going', label: 'Early Going' },
    { value: 'Overtime', label: 'Overtime' },
    { value: 'Half Day', label: 'Half Day' }
  ];

  columnDefs: ColDef[] = [
    {
      headerName: 'Rule Name',
      field: 'ruleName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 180,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.attendanceRulesMasterId))
    },
    {
      headerName: 'Rule Type',
      field: 'ruleType',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 140
    },
    {
      headerName: 'Shift Name',
      field: 'shiftName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 140
    },
    {
      headerName: 'Minutes',
      field: 'valueMinutes',
      filter: 'agNumberColumnFilter',
      sortable: true,
      width: 120,
      cellClass: 'text-right'
    },
    {
      headerName: 'Hours',
      field: 'valueHours',
      filter: 'agNumberColumnFilter',
      sortable: true,
      width: 120,
      cellClass: 'text-right'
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
      field: 'attendanceRulesMasterId',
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
        if (a === 'edit') this.openEdit(p.data.attendanceRulesMasterId);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No attendance rules found</p></div>'
  };

  // Add/Edit modal
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model = this.emptyModel();

  // Delete modal
  showDeleteConfirm = false;
  deleteTarget: AttendanceRuleItem | null = null;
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
    this.api.get<any[]>('/EmployeeAttendanceRule/shift-types').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.shiftTypes = (r.data ?? []).map((s: any) => ({ value: s.workShiftMasterId, label: s.name }));
        this.cdr.detectChanges();
      }
    });
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<AttendanceRuleItem[]>('/EmployeeAttendanceRule/list').pipe(takeUntil(this.destroy$)).subscribe({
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
    this.modalTitle = 'Add Rule';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<AttendanceRuleItem>(`/EmployeeAttendanceRule/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          const d = r.data;
          this.model = {
            attendanceRulesMasterId: d.attendanceRulesMasterId,
            ruleName: d.ruleName ?? '',
            ruleType: d.ruleType ?? '',
            shiftScheduleId: d.shiftScheduleId,
            valueMinutes: d.valueMinutes,
            valueHours: d.valueHours,
            isActive: d.isActive
          };
          this.modalTitle = 'Edit Rule';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.ruleName?.trim()) {
      this.notify.warning('Rule Name is required');
      return;
    }
    if (!this.model.ruleType) {
      this.notify.warning('Rule Type is required');
      return;
    }
    if (this.model.valueMinutes <= 0 && this.model.valueHours <= 0) {
      this.notify.warning('Please enter either Minutes or Hours value');
      return;
    }
    if (this.model.valueMinutes < 0) {
      this.notify.warning('Minutes cannot be negative');
      return;
    }
    if (this.model.valueHours < 0) {
      this.notify.warning('Hours cannot be negative');
      return;
    }

    this.isSaving = true;
    const isNew = this.model.attendanceRulesMasterId === 0;
    const payload: any = {
      attendanceRulesMasterId: this.model.attendanceRulesMasterId,
      ruleName: this.model.ruleName.trim(),
      ruleType: this.model.ruleType,
      shiftScheduleId: this.model.shiftScheduleId,
      valueMinutes: this.model.valueMinutes,
      valueHours: this.model.valueHours,
      isActive: this.model.isActive
    };

    const req$ = isNew
      ? this.api.post<any>('/EmployeeAttendanceRule', payload)
      : this.api.put<any>('/EmployeeAttendanceRule', payload);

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

  confirmDelete(item: AttendanceRuleItem): void {
    this.deleteTarget = item;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget) return;
    this.isDeleting = true;
    this.api.delete<any>(`/EmployeeAttendanceRule/${this.deleteTarget.attendanceRulesMasterId}`).pipe(takeUntil(this.destroy$)).subscribe({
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

  private emptyModel() {
    return {
      attendanceRulesMasterId: 0,
      ruleName: '',
      ruleType: '',
      shiftScheduleId: 0,
      valueMinutes: 0,
      valueHours: 0,
      isActive: true
    };
  }
}
