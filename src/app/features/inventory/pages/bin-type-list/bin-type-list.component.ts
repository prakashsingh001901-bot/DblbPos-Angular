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

interface BinTypeItem {
  binTypeId: number;
  code: string;
  description: string;
  receive: boolean;
  ship: boolean;
  putAway: boolean;
  pick: boolean;
  assembly: boolean;
  stage: boolean;
  stockUpdate: boolean;
}

@Component({
  selector: 'app-bin-type-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './bin-type-list.component.html',
  styleUrls: ['./bin-type-list.component.scss']
})
export class BinTypeListComponent implements OnInit, OnDestroy {
  rowData: BinTypeItem[] = [];
  isLoading = true;
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: BinTypeItem = this.emptyModel();
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Code', field: 'code', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 140,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.binTypeId)
    },
    { headerName: 'Description', field: 'description', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 200 },
    {
      headerName: 'Receive', field: 'receive', filter: false, width: 90,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'receive')
    },
    {
      headerName: 'Ship', field: 'ship', filter: false, width: 80,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'ship')
    },
    {
      headerName: 'Put Away', field: 'putAway', filter: false, width: 90,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'putAway')
    },
    {
      headerName: 'Pick', field: 'pick', filter: false, width: 80,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'pick')
    },
    {
      headerName: 'Stock Update', field: 'stockUpdate', filter: false, width: 110,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'stockUpdate')
    },
    {
      headerName: 'Assembly', field: 'assembly', filter: false, width: 90,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'assembly')
    },
    {
      headerName: 'Stage', field: 'stage', filter: false, width: 80,
      cellRenderer: (p: any) => `<input type="checkbox" ${p.value ? 'checked' : ''} style="pointer-events:none;" />`,
      onCellClicked: (p: any) => this.toggleCheckbox(p.data, 'stage')
    },
    {
      headerName: 'Action', field: 'binTypeId', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.binTypeId);
        if (a === 'delete') this.confirmDelete(p.data.binTypeId);
      }
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No bin types found</p></div>'
  };

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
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
    this.api.get<BinTypeItem[]>('/BinType/list').pipe(takeUntil(this.destroy$)).subscribe({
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
    this.modalTitle = 'Add Bin Type';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<BinTypeItem>(`/BinType/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.modalTitle = 'Edit Bin Type';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.code?.trim()) { this.notify.warning('Code is required'); return; }
    if (!this.model.description?.trim()) { this.notify.warning('Description is required'); return; }
    this.isSaving = true;
    const isNew = this.model.binTypeId === 0;
    const req$ = isNew
      ? this.api.post<any>('/BinType', this.model)
      : this.api.put<any>('/BinType', this.model);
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
    if (!this.permissions.require('BinType', 'delete')) return;
    this.deleteId = id;
    this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/BinType/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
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

  toggleCheckbox(item: BinTypeItem, field: string): void {
    const updated = { ...item, [field]: !(item as any)[field] };
    this.api.put<any>('/BinType', updated).pipe(takeUntil(this.destroy$)).subscribe({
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
      'Code': item.code ?? '',
      'Description': item.description ?? '',
      'Receive': item.receive ? 'Yes' : 'No',
      'Ship': item.ship ? 'Yes' : 'No',
      'Put Away': item.putAway ? 'Yes' : 'No',
      'Pick': item.pick ? 'Yes' : 'No',
      'Stock Update': item.stockUpdate ? 'Yes' : 'No'
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'BinType');
    XLSX.writeFile(wb, 'BinTypeList.xlsx');
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  private emptyModel(): BinTypeItem {
    return {
      binTypeId: 0, code: '', description: '',
      receive: false, ship: false, putAway: false,
      pick: false, assembly: false, stage: false, stockUpdate: false
    };
  }
}
