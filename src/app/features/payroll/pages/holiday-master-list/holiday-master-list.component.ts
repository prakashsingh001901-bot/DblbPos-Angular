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

interface HolidayItem {
  holidaysMasterId: number;
  name: string;
  holidayDate: string;
  isRecurring: boolean;
}

@Component({
  selector: 'app-holiday-master-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './holiday-master-list.component.html',
  styleUrls: ['./holiday-master-list.component.scss']
})
export class HolidayMasterListComponent implements OnInit, OnDestroy {
  rowData: HolidayItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Holiday Name',
      field: 'name',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.holidaysMasterId))
    },
    {
      headerName: 'Date',
      field: 'holidayDate',
      filter: 'agDateColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 140,
      valueFormatter: (p: any) => {
        if (!p.value) return '';
        const d = new Date(p.value);
        const dd = String(d.getDate()).padStart(2, '0');
        const mm = String(d.getMonth() + 1).padStart(2, '0');
        const yyyy = d.getFullYear();
        return `${dd}/${mm}/${yyyy}`;
      }
    },
    {
      headerName: 'Recurring',
      field: 'isRecurring',
      filter: false,
      sortable: true,
      width: 130,
      cellRenderer: (p: any) => {
        const checked = p.value ? 'checked' : '';
        return `<div class="toggle-switch" data-action="toggle"><input type="checkbox" ${checked} tabindex="-1" /><span class="toggle-slider"></span></div>`;
      },
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'toggle') {
          this.zone.run(() => this.toggleRecurring(p.data));
        }
      }
    },
    {
      headerName: 'Action',
      field: 'holidaysMasterId',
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
        if (a === 'edit') this.openEdit(p.data.holidaysMasterId);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No holidays found</p></div>'
  };

  // Add/Edit modal
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: HolidayItem = this.emptyModel();

  // Delete modal
  showDeleteConfirm = false;
  deleteTarget: HolidayItem | null = null;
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
    this.api.get<HolidayItem[]>('/EmployeeHoliday/list').pipe(takeUntil(this.destroy$)).subscribe({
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
    this.modalTitle = 'Add Holiday';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<HolidayItem>(`/EmployeeHoliday/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          const d = r.data;
          this.model = {
            holidaysMasterId: d.holidaysMasterId,
            name: d.name,
            holidayDate: d.holidayDate ? new Date(d.holidayDate).toISOString().split('T')[0] : '',
            isRecurring: d.isRecurring
          };
          this.modalTitle = 'Edit Holiday';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.name?.trim()) {
      this.notify.warning('Holiday Name is required');
      return;
    }
    if (!this.model.holidayDate) {
      this.notify.warning('Holiday Date is required');
      return;
    }

    this.isSaving = true;
    const isNew = this.model.holidaysMasterId === 0;
    const payload = {
      holidaysMasterId: this.model.holidaysMasterId,
      name: this.model.name.trim(),
      holidayDate: this.model.holidayDate,
      isRecurring: this.model.isRecurring
    };

    const req$ = isNew
      ? this.api.post<any>('/EmployeeHoliday', payload)
      : this.api.put<any>('/EmployeeHoliday', payload);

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

  toggleRecurring(item: HolidayItem): void {
    this.api.put<any>(`/EmployeeHoliday/toggle-recurring/${item.holidaysMasterId}`, {}).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) {
          this.notify.success('Updated successfully');
          this.loadData();
        } else {
          this.notify.error(r.message);
        }
      }
    });
  }

  confirmDelete(item: HolidayItem): void {
    this.deleteTarget = item;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget) return;
    this.isDeleting = true;
    this.api.delete<any>(`/EmployeeHoliday/${this.deleteTarget.holidaysMasterId}`).pipe(takeUntil(this.destroy$)).subscribe({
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

  private emptyModel(): HolidayItem {
    const today = new Date().toISOString().split('T')[0];
    return { holidaysMasterId: 0, name: '', holidayDate: today, isRecurring: true };
  }
}
