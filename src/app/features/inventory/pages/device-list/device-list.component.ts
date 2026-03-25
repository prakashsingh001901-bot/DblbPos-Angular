import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import * as XLSX from 'xlsx';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface DeviceItem {
  deviceId: number;
  type: string;
  deviceCode: string;
  deviceName: string;
  warehouse: number;
  warehouseName: string;
  thresholdLimit: number;
  priority: number;
  wmsSynced: boolean;
  inactive: boolean;
  blocked: boolean;
}

interface WarehouseOption { warehouseId: number; name: string; }
interface DropdownOption { value: string; text: string; }

@Component({
  selector: 'app-device-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './device-list.component.html',
  styleUrls: ['./device-list.component.scss']
})
export class DeviceListComponent implements OnInit, OnDestroy {
  rowData: DeviceItem[] = [];
  isLoading = true;
  warehouses: WarehouseOption[] = [];

  deviceTypeList: DropdownOption[] = [
    { value: 'Pick', text: 'Pick' },
    { value: 'PutAway', text: 'PutAway' },
    { value: 'Cycle Count', text: 'Cycle Count' },
    { value: 'Other', text: 'Other' }
  ];

  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 150
    },
    {
      headerName: 'Device Code', field: 'deviceCode', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.deviceId)
    },
    { headerName: 'Device Name', field: 'deviceName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 150 },
    { headerName: 'Type', field: 'type', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 100 },
    { headerName: 'Threshold Limit', field: 'thresholdLimit', filter: 'agNumberColumnFilter', sortable: true, width: 130 },
    { headerName: 'Priority', field: 'priority', filter: 'agNumberColumnFilter', sortable: true, width: 90 },
    {
      headerName: 'Inactive', field: 'inactive', filter: false, width: 90,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'inactive')
    },
    {
      headerName: 'Blocked', field: 'blocked', filter: false, width: 90,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'blocked')
    },
    {
      headerName: 'WMS Synced', field: 'wmsSynced', filter: false, width: 110,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'wmsSynced')
    },
    {
      headerName: 'Action', field: 'deviceId', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.deviceId);
        if (a === 'delete') this.confirmDelete(p.data.deviceId);
      }
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No devices found</p></div>'
  };

  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: DeviceItem = this.emptyModel();
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;
  private destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.loadWarehouses();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  loadWarehouses(): void {
    this.api.get<any[]>('/Warehouse/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.warehouses = (r.data ?? []).map((w: any) => ({ warehouseId: w.warehouseId, name: w.name }));
        this.cdr.detectChanges();
      }
    });
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<DeviceItem[]>('/DeviceMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); }
        else { this.gridApi?.hideOverlay(); }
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
    this.modalTitle = 'Add Device';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<DeviceItem>(`/DeviceMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.modalTitle = 'Edit Device';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.warehouse || this.model.warehouse <= 0) {
      this.notify.warning('Please select Warehouse');
      return;
    }
    if (!this.model.type?.trim()) {
      this.notify.warning('Please select Type');
      return;
    }
    if (!this.model.deviceCode?.trim()) {
      this.notify.warning('Device Code is required');
      return;
    }
    if (!this.model.deviceName?.trim()) {
      this.notify.warning('Device Name is required');
      return;
    }
    this.isSaving = true;
    const isNew = this.model.deviceId === 0;
    const req$ = isNew
      ? this.api.post<any>('/DeviceMaster', this.model)
      : this.api.put<any>('/DeviceMaster', this.model);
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
      error: () => {
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('DeviceMaster', 'delete')) return;
    this.deleteId = id;
    this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/DeviceMaster/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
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

  toggleCheckbox(item: DeviceItem, field: string): void {
    const updated = { ...item, [field]: !(item as any)[field] };
    this.api.put<any>('/DeviceMaster', updated).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) { this.notify.success('Updated successfully'); this.loadData(); }
        else { this.notify.error(r.message); }
        this.cdr.detectChanges();
      },
      error: () => { this.notify.error('Failed to update'); }
    });
  }

  exportExcel(): void {
    if (!this.rowData.length) { this.notify.warning('No data to export'); return; }
    const data = this.rowData.map(item => ({
      'Warehouse': item.warehouseName ?? '',
      'Device Code': item.deviceCode ?? '',
      'Device Name': item.deviceName ?? '',
      'Type': item.type ?? '',
      'Threshold Limit': item.thresholdLimit ?? 0,
      'Priority': item.priority ?? 0,
      'WMS Synced': item.wmsSynced ? 'Yes' : 'No',
      'Inactive': item.inactive ? 'Yes' : 'No'
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Device');
    XLSX.writeFile(wb, 'DeviceList.xlsx');
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  private emptyModel(): DeviceItem {
    return {
      deviceId: 0, type: '', deviceCode: '', deviceName: '',
      warehouse: 0, warehouseName: '', thresholdLimit: 0, priority: 0,
      wmsSynced: false, inactive: false, blocked: false
    };
  }
}
