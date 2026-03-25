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

interface ZoneItem {
  zoneId: number; code: string; description: string;
  warehouse: number; warehouseId: number; warehouseName: string;
  qualityStatus: string; invetoryType: string; binType: string;
  salesPutAwayMachineId: string; purchasePutAwayMachineId: string; transferPutAwayMachineId: string;
  floor: number; priority: number; putAwayPriority: number;
  purchasePickMachineId: string; salesPickMachineId: string; transferPickMachineId: string;
  zoneSize: string; warehouseClassCode: string; specialEquipmentCode: string;
  zoneRanking: number; crossDockBinZone: boolean; blocked: boolean;
}
interface WarehouseOption { warehouseId: number; name: string; }
interface BinTypeOption { binTypeId: number; code: string; description: string; }
interface DropdownOption { value: string; text: string; }

@Component({
  selector: 'app-zone-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './zone-list.component.html',
  styleUrls: ['./zone-list.component.scss']
})
export class ZoneListComponent implements OnInit, OnDestroy {
  rowData: ZoneItem[] = [];
  isLoading = true;
  warehouses: WarehouseOption[] = [];
  binTypes: BinTypeOption[] = [];
  private gridApi!: GridApi;

  qualityStatusList: DropdownOption[] = [
    { value: 'Pass', text: 'Pass' },
    { value: 'Fail', text: 'Fail' }
  ];
  inventoryTypeList: DropdownOption[] = [
    { value: 'Normal', text: 'Normal' },
    { value: 'FOC', text: 'FOC' },
    { value: 'Gift', text: 'Gift' },
    { value: 'Tester', text: 'Tester' },
    { value: 'Other', text: 'Other' }
  ];
  zoneSizeList: DropdownOption[] = [
    { value: 'Pallet', text: 'Pallet' },
    { value: 'Large', text: 'Large' },
    { value: 'Small', text: 'Small' }
  ];

  columnDefs: ColDef[] = [
    { headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter', sortable: true, minWidth: 140 },
    { headerName: 'Code', field: 'code', filter: 'agTextColumnFilter', sortable: true, minWidth: 120,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.zoneId) },
    { headerName: 'Description', field: 'description', filter: 'agTextColumnFilter', sortable: true, minWidth: 180 },
    { headerName: 'Quality Status', field: 'qualityStatus', filter: 'agTextColumnFilter', sortable: true, minWidth: 120 },
    { headerName: 'Inventory Type', field: 'invetoryType', filter: 'agTextColumnFilter', sortable: true, minWidth: 120 },
    { headerName: 'Bin Type', field: 'binType', filter: 'agTextColumnFilter', sortable: true, minWidth: 110 },
    { headerName: 'Sales PutAway Machine', field: 'salesPutAwayMachineId', filter: 'agTextColumnFilter', sortable: true, minWidth: 160 },
    { headerName: 'Purchase PutAway Machine', field: 'purchasePutAwayMachineId', filter: 'agTextColumnFilter', sortable: true, minWidth: 170 },
    { headerName: 'Transfer PutAway Machine', field: 'transferPutAwayMachineId', filter: 'agTextColumnFilter', sortable: true, minWidth: 170 },
    { headerName: 'Floor', field: 'floor', filter: 'agNumberColumnFilter', sortable: true, width: 90 },
    { headerName: 'Priority', field: 'priority', filter: 'agNumberColumnFilter', sortable: true, width: 90 },
    { headerName: 'PutAway Priority', field: 'putAwayPriority', filter: 'agNumberColumnFilter', sortable: true, width: 120 },
    { headerName: 'Purchase Pick Machine', field: 'purchasePickMachineId', filter: 'agTextColumnFilter', sortable: true, minWidth: 160 },
    { headerName: 'Sales Pick Machine', field: 'salesPickMachineId', filter: 'agTextColumnFilter', sortable: true, minWidth: 150 },
    { headerName: 'Transfer Pick Machine', field: 'transferPickMachineId', filter: 'agTextColumnFilter', sortable: true, minWidth: 160 },
    { headerName: 'Zone Size', field: 'zoneSize', filter: 'agTextColumnFilter', sortable: true, width: 110 },
    { headerName: 'Warehouse Class Code', field: 'warehouseClassCode', filter: 'agTextColumnFilter', sortable: true, minWidth: 160 },
    { headerName: 'Special Equipment Code', field: 'specialEquipmentCode', filter: 'agTextColumnFilter', sortable: true, minWidth: 170 },
    { headerName: 'Zone Ranking', field: 'zoneRanking', filter: 'agNumberColumnFilter', sortable: true, width: 110 },
    { headerName: 'Cross Dock Bin Zone', field: 'crossDockBinZone', filter: false, width: 130,
      cellRenderer: (p: any) => p.value ? 'Yes' : 'No' },
    { headerName: 'Blocked', field: 'blocked', filter: false, width: 90,
      cellRenderer: (p: any) => p.value ? '<span class="status-badge inactive">Yes</span>' : '<span class="status-badge active">No</span>' },
    { headerName: 'Action', field: 'zoneId', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.zoneId);
        if (a === 'delete') this.confirmDelete(p.data.zoneId);
      }
    }
  ];
  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No zones found</p></div>'
  };

  showModal = false; modalTitle = ''; isSaving = false;
  model: any = this.emptyModel();
  showDeleteConfirm = false; deleteId = 0; isDeleting = false;
  activeAccordion: string = 'main';
  private destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.loadWarehouses();
    this.loadBinTypes();
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }

  loadData(): void {
    this.gridApi?.showLoadingOverlay();
    this.api.get<ZoneItem[]>('/ZoneMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  private loadWarehouses(): void {
    this.api.get<WarehouseOption[]>('/ZoneMaster/warehouses').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.warehouses = r.data ?? []; this.cdr.detectChanges(); }
    });
  }

  private loadBinTypes(): void {
    this.api.get<BinTypeOption[]>('/BinType/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.binTypes = r.data ?? []; this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.modalTitle = 'Add Zone';
    this.activeAccordion = 'main';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<any>(`/ZoneMaster/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.modalTitle = 'Edit Zone';
          this.activeAccordion = 'main';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.warehouse || this.model.warehouse <= 0) {
      this.notify.warning('Warehouse is required');
      return;
    }
    if (!this.model.code?.trim()) {
      this.notify.warning('Zone Code is required. Please enter a unique code.');
      return;
    }
    if (!this.model.binType?.trim()) {
      this.notify.warning('Bin Type is required. Please select a value.');
      return;
    }
    if (!this.model.description?.trim()) {
      this.notify.warning('Description is required. Please enter a value.');
      return;
    }

    // Null-coalesce optional string fields (matching Blazor Save logic)
    this.model.purchasePickMachineId = this.model.purchasePickMachineId || '';
    this.model.purchasePutAwayMachineId = this.model.purchasePutAwayMachineId || '';
    this.model.salesPickMachineId = this.model.salesPickMachineId || '';
    this.model.salesPutAwayMachineId = this.model.salesPutAwayMachineId || '';
    this.model.transferPickMachineId = this.model.transferPickMachineId || '';
    this.model.transferPutAwayMachineId = this.model.transferPutAwayMachineId || '';
    this.model.specialEquipmentCode = this.model.specialEquipmentCode || '';
    this.model.invetoryType = this.model.invetoryType || '';
    this.model.qualityStatus = this.model.qualityStatus || '';
    this.model.warehouseClassCode = this.model.warehouseClassCode || '';
    this.model.zoneSize = this.model.zoneSize || '';

    this.isSaving = true;
    const isNew = this.model.zoneId === 0;
    const req$ = isNew
      ? this.api.post<any>('/ZoneMaster', this.model)
      : this.api.put<any>('/ZoneMaster', this.model);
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
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Zone', 'delete')) return;
    this.deleteId = id;
    this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/ZoneMaster/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (r.success) { this.notify.success('Deleted'); this.loadData(); } else { this.notify.error(r.message); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  exportExcel(): void {
    if (!this.rowData.length) { this.notify.warning('No data to export'); return; }
    const data = this.rowData.map(item => ({
      'Warehouse': item.warehouseName ?? '',
      'Code': item.code ?? '',
      'Description': item.description ?? '',
      'Quality Status': item.qualityStatus ?? '',
      'Inventory Type': item.invetoryType ?? '',
      'Store Bin Type Code': item.binType ?? '',
      'Sales Put Away Machine ID': item.salesPutAwayMachineId ?? '',
      'Purchase Put Away Machine ID': item.purchasePutAwayMachineId ?? '',
      'Transfer Put Away Machine ID': item.transferPutAwayMachineId ?? '',
      'Floor': item.floor,
      'Priority': item.priority,
      'Put Away Priority': item.putAwayPriority,
      'Purchase Pick Machine ID': item.purchasePickMachineId ?? '',
      'Sales Pick Machine ID': item.salesPickMachineId ?? '',
      'Transfer Pick Machine ID': item.transferPickMachineId ?? '',
      'Zone Size': item.zoneSize ?? '',
      'Warehouse Class Code': item.warehouseClassCode ?? '',
      'Special Equipment Code': item.specialEquipmentCode ?? '',
      'Zone Ranking': item.zoneRanking,
      'Cross Dock Bin Zone': item.crossDockBinZone ? 'Yes' : 'No'
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ZoneMaster');
    XLSX.writeFile(wb, 'ZoneMasterList.xlsx');
  }

  toggleAccordion(section: string): void {
    this.activeAccordion = this.activeAccordion === section ? '' : section;
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  private emptyModel(): any {
    return {
      zoneId: 0, code: '', description: '', warehouse: 0,
      qualityStatus: '', invetoryType: '', binType: '',
      salesPutAwayMachineId: '', purchasePutAwayMachineId: '', transferPutAwayMachineId: '',
      floor: 0, priority: 0, putAwayPriority: 0,
      purchasePickMachineId: '', salesPickMachineId: '', transferPickMachineId: '',
      zoneSize: '', warehouseClassCode: '', specialEquipmentCode: '',
      zoneRanking: 0, crossDockBinZone: false, blocked: false
    };
  }
}
