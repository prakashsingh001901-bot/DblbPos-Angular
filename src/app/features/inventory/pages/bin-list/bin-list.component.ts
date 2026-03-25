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

interface BinItem {
  binId: number;
  warehouse: number;
  warehouseName: string;
  code: string;
  description: string;
  qualityStatus: string;
  invetoryType: string;
  zoneId: number;
  binType: string;
  size: string;
  aisle: string;
  section: string;
  shelf: string;
  bin: string;
  isStage: boolean;
  allowNegativeInventory: boolean;
  fastTrackBin: boolean;
  priority: number;
  colour: string;
  colourCode: string;
  blocked: boolean;
  empty: boolean;
  dedicated: boolean;
}

interface WarehouseOption { warehouseId: number; name: string; separator?: string; }
interface ZoneOption { zoneId: number; code: string; description: string; qualityStatus: string; invetoryType: string; binType: string; zoneSize: string; blocked: boolean; }
interface BinTypeOption { binTypeId: number; code: string; description: string; }
interface DropdownOption { value: string; text: string; }

@Component({
  selector: 'app-bin-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './bin-list.component.html',
  styleUrls: ['./bin-list.component.scss']
})
export class BinListComponent implements OnInit, OnDestroy {
  rowData: BinItem[] = [];
  isLoading = true;
  warehouses: WarehouseOption[] = [];
  zones: ZoneOption[] = [];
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
  sizeList: DropdownOption[] = [
    { value: 'Small', text: 'Small' },
    { value: 'Medium', text: 'Medium' },
    { value: 'Large', text: 'Large' },
    { value: 'Pallet', text: 'Pallet' }
  ];

  // All zones loaded once for grid zone-code resolution
  private allZones: ZoneOption[] = [];

  columnDefs: ColDef[] = [
    { headerName: 'Bin Id', field: 'binId', filter: 'agNumberColumnFilter', sortable: true, width: 90 },
    { headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter', sortable: true, minWidth: 140 },
    { headerName: 'Code', field: 'code', filter: 'agTextColumnFilter', sortable: true, minWidth: 120,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.binId) },
    { headerName: 'Description', field: 'description', filter: 'agTextColumnFilter', sortable: true, minWidth: 180 },
    { headerName: 'Quality Status', field: 'qualityStatus', filter: 'agTextColumnFilter', sortable: true, minWidth: 120 },
    { headerName: 'Inventory Type', field: 'invetoryType', filter: 'agTextColumnFilter', sortable: true, minWidth: 120 },
    { headerName: 'Zone', field: 'zoneId', filter: 'agTextColumnFilter', sortable: true, minWidth: 110,
      valueGetter: (p: any) => {
        const zone = this.allZones.find(z => z.zoneId === p.data?.zoneId);
        return zone?.code ?? '';
      }
    },
    { headerName: 'Bin Type', field: 'binType', filter: 'agTextColumnFilter', sortable: true, minWidth: 110 },
    { headerName: 'Size', field: 'size', filter: 'agTextColumnFilter', sortable: true, width: 90 },
    { headerName: 'Aisle', field: 'aisle', filter: 'agTextColumnFilter', sortable: true, width: 90 },
    { headerName: 'Section', field: 'section', filter: 'agTextColumnFilter', sortable: true, width: 100 },
    { headerName: 'Bin', field: 'bin', filter: 'agTextColumnFilter', sortable: true, width: 90 },
    { headerName: 'Shelf', field: 'shelf', filter: 'agTextColumnFilter', sortable: true, width: 90 },
    { headerName: 'Priority', field: 'priority', filter: 'agNumberColumnFilter', sortable: true, width: 90 },
    { headerName: 'Colour', field: 'colour', filter: 'agTextColumnFilter', sortable: true, width: 100 },
    { headerName: 'Colour Code', field: 'colourCode', filter: 'agTextColumnFilter', sortable: true, width: 110 },
    { headerName: 'Fast Track', field: 'fastTrackBin', filter: false, width: 100,
      cellRenderer: (p: any) => p.value ? 'Yes' : 'No' },
    { headerName: 'Is Stage', field: 'isStage', filter: false, width: 90,
      cellRenderer: (p: any) => p.value ? 'Yes' : 'No' },
    { headerName: 'Allow Negative', field: 'allowNegativeInventory', filter: false, width: 120,
      cellRenderer: (p: any) => p.value ? 'Yes' : 'No' },
    { headerName: 'Empty', field: 'empty', filter: false, width: 80,
      cellRenderer: (p: any) => p.value ? 'Yes' : 'No' },
    { headerName: 'Dedicated', field: 'dedicated', filter: false, width: 100,
      cellRenderer: (p: any) => p.value ? 'Yes' : 'No' },
    { headerName: 'Blocked', field: 'blocked', filter: false, width: 90,
      cellRenderer: (p: any) => p.value ? '<span class="status-badge inactive">Yes</span>' : '<span class="status-badge active">No</span>' },
    { headerName: 'Action', field: 'binId', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.binId);
        if (a === 'delete') this.confirmDelete(p.data.binId);
      }
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No bins found</p></div>'
  };

  showModal = false; modalTitle = ''; isSaving = false;
  model: any = this.emptyModel();
  showDeleteConfirm = false; deleteId = 0; isDeleting = false;
  activeAccordion: string = 'general';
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
    this.loadAllZones();
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }

  loadData(): void {
    this.gridApi?.showLoadingOverlay();
    this.api.get<BinItem[]>('/Bin/list').pipe(takeUntil(this.destroy$)).subscribe({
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
    this.api.get<WarehouseOption[]>('/Bin/warehouses').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.warehouses = r.data ?? []; this.cdr.detectChanges(); }
    });
  }

  private loadBinTypes(): void {
    this.api.get<BinTypeOption[]>('/Bin/bintypes').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.binTypes = r.data ?? []; this.cdr.detectChanges(); }
    });
  }

  private loadAllZones(): void {
    this.api.get<ZoneOption[]>('/ZoneMaster/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.allZones = r.data ?? []; this.cdr.detectChanges(); }
    });
  }

  onWarehouseChanged(): void {
    if (this.model.warehouse > 0) {
      this.api.get<ZoneOption[]>(`/Bin/zones-by-warehouse/${this.model.warehouse}`).pipe(takeUntil(this.destroy$)).subscribe({
        next: r => {
          this.zones = r.data ?? [];
          this.model.zoneId = 0;
          this.generateCode();
          this.cdr.detectChanges();
        }
      });
    } else {
      this.zones = [];
      this.model.zoneId = 0;
      this.generateCode();
    }
  }

  onZoneChanged(): void {
    const selectedZone = this.zones.find(z => z.zoneId === this.model.zoneId);
    if (selectedZone) {
      this.model.qualityStatus = selectedZone.qualityStatus || '';
      this.model.invetoryType = selectedZone.invetoryType || '';
      this.model.binType = selectedZone.binType || '';
      this.model.size = selectedZone.zoneSize || '';
    } else {
      this.model.qualityStatus = '';
      this.model.invetoryType = '';
      this.model.binType = '';
      this.model.size = '';
    }
    this.generateCode();
  }

  generateCode(): void {
    const warehouse = this.warehouses.find(w => w.warehouseId === this.model.warehouse);
    const separator = warehouse?.separator?.trim() ? warehouse.separator : ' ';

    const parts: string[] = [];
    if (this.model.aisle?.trim()) parts.push(this.model.aisle.trim());
    if (this.model.section?.trim()) parts.push(this.model.section.trim());
    if (this.model.shelf?.trim()) parts.push(this.model.shelf.trim());

    const zoneCode = this.zones.find(z => z.zoneId === this.model.zoneId)?.code;
    if (zoneCode?.trim()) parts.push(zoneCode.trim());

    if (this.model.bin?.trim()) parts.push(this.model.bin.trim());

    this.model.code = parts.join(separator);
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.zones = [];
    this.modalTitle = 'Add Bin';
    this.activeAccordion = 'general';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<any>(`/Bin/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.modalTitle = 'Edit Bin';
          this.activeAccordion = 'general';
          // Load zones for the bin's warehouse
          if (this.model.warehouse > 0) {
            this.api.get<ZoneOption[]>(`/Bin/zones-by-warehouse/${this.model.warehouse}`).pipe(takeUntil(this.destroy$)).subscribe({
              next: zr => {
                this.zones = zr.data ?? [];
                this.cdr.detectChanges();
              }
            });
          }
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.warehouse || this.model.warehouse <= 0) {
      this.notify.warning('Please select a Warehouse.');
      return;
    }
    if (!this.model.zoneId || this.model.zoneId === 0) {
      this.notify.warning('Please select a Zone.');
      return;
    }
    if (!this.model.code?.trim()) {
      this.notify.warning('Bin Code is required. Please enter a value.');
      return;
    }
    if (!this.model.description?.trim()) {
      this.notify.warning('Bin Description is required.');
      return;
    }

    // Null-coalesce optional string fields (matching Blazor Save logic)
    this.model.colour = this.model.colour || '';
    this.model.colourCode = this.model.colourCode || '';
    this.model.qualityStatus = this.model.qualityStatus || '';
    this.model.invetoryType = this.model.invetoryType || '';
    this.model.binType = this.model.binType || '';
    this.model.size = this.model.size || '';
    this.model.aisle = this.model.aisle || '';
    this.model.section = this.model.section || '';
    this.model.shelf = this.model.shelf || '';
    this.model.bin = this.model.bin || '';

    // Check if zone is blocked — bin cannot be unblocked if zone is blocked
    this.api.get<boolean>(`/Bin/is-zone-blocked/${this.model.zoneId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.data === true && this.model.blocked === false) {
          this.notify.error('Zone is Blocked, Bin Cannot be Set as Un-Blocked');
          return;
        }
        this.performSave();
      },
      error: () => {
        // If zone check fails, proceed with save anyway
        this.performSave();
      }
    });
  }

  private performSave(): void {
    this.isSaving = true;
    const isNew = this.model.binId === 0;
    const req$ = isNew
      ? this.api.post<any>('/Bin', this.model)
      : this.api.put<any>('/Bin', this.model);
    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) {
          this.notify.success(r.message);
          this.showModal = false;
          this.loadData();
          this.loadAllZones();
        } else {
          this.notify.error(r.message);
        }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Bin', 'delete')) return;
    this.deleteId = id;
    this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/Bin/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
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
    const data = this.rowData.map(item => {
      const zone = this.allZones.find(z => z.zoneId === item.zoneId);
      return {
        'Warehouse': item.warehouseName ?? '',
        'Code': item.code ?? '',
        'Description': item.description ?? '',
        'Quality Status': item.qualityStatus ?? '',
        'Inventory Type': item.invetoryType ?? '',
        'Zone': zone?.code ?? '',
        'Store Bin Type Code': item.binType ?? '',
        'Size': item.size ?? '',
        'Aisle': item.aisle ?? '',
        'Section': item.section ?? '',
        'Shelf': item.shelf ?? '',
        'Bin': item.bin ?? '',
        'Is Stage': item.isStage ? 'Yes' : 'No',
        'Allow Negative Inventory': item.allowNegativeInventory ? 'Yes' : 'No',
        'Fast Track Bin': item.fastTrackBin ? 'Yes' : 'No',
        'Priority': item.priority,
        'Colour': item.colour ?? '',
        'Colour Code': item.colourCode ?? '',
        'Blocked': item.blocked ? 'Yes' : 'No',
        'Empty': item.empty ? 'Yes' : 'No',
        'Dedicated': item.dedicated ? 'Yes' : 'No'
      };
    });
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BinList');
    XLSX.writeFile(wb, 'BinList.xlsx');
  }

  toggleAccordion(section: string): void {
    this.activeAccordion = this.activeAccordion === section ? '' : section;
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  private emptyModel(): any {
    return {
      binId: 0, warehouse: 0, code: '', description: '',
      qualityStatus: '', invetoryType: '', zoneId: 0,
      binType: '', size: '', aisle: '', section: '',
      shelf: '', bin: '', isStage: false,
      allowNegativeInventory: false, fastTrackBin: false,
      priority: 0, colour: '', colourCode: '',
      blocked: false, empty: false, dedicated: false
    };
  }
}
