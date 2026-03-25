import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { AttributeMasterService, AttributeMasterItem, AttributeValueItem } from '../../services/attribute-master.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-attribute-master-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './attribute-master-list.component.html',
  styleUrls: ['./attribute-master-list.component.scss']
})
export class AttributeMasterListComponent implements OnInit, OnDestroy {
  rowData: AttributeMasterItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'Attribute Code', field: 'attributeCode', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 150,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.attributeID))
    },
    { headerName: 'Attribute Name', field: 'attributeName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Type', field: 'attributeType', filter: 'agTextColumnFilter', sortable: true, width: 120 },
    { headerName: 'Default Value', field: 'defaultValue', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 140 },
    {
      headerName: 'Mandatory', field: 'isMandatory', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => `<span class="badge ${p.value ? 'badge-yes' : 'badge-no'}">${p.value ? 'Yes' : 'No'}</span>`
    },
    {
      headerName: 'Active', field: 'isActive', filter: false, sortable: true, width: 100,
      cellRenderer: (p: any) => `<span class="badge ${p.value ? 'badge-yes' : 'badge-no'}">${p.value ? 'Yes' : 'No'}</span>`
    },
    {
      headerName: 'Fixed Value', field: 'isFixedValue', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => `<span class="badge ${p.value ? 'badge-yes' : 'badge-no'}">${p.value ? 'Yes' : 'No'}</span>`
    },
    { headerName: 'Print Area', field: 'printArea', filter: 'agTextColumnFilter', sortable: true, width: 120 },
    {
      headerName: 'Action', field: 'attributeID', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => this.zone.run(() => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.attributeID);
        if (a === 'delete') this.confirmDelete(p.data.attributeID);
      })
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No attributes found</p></div>'
  };

  // Modal state
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: AttributeMasterItem = this.emptyModel();
  dateValue = '';
  currentBoolChoice: 'Yes' | 'No' = 'Yes';

  // Delete confirm
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  constructor(
    private service: AttributeMasterService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.service.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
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
    this.dateValue = '';
    this.currentBoolChoice = 'Yes';
    this.modalTitle = 'Add Attribute Master';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.service.getById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data, attributeValuesList: r.data.attributeValuesList ?? [] };
          this.modalTitle = 'Edit Attribute Master';
          if (this.model.attributeType === 'Date' && this.model.defaultValue) {
            const parsed = new Date(this.model.defaultValue);
            this.dateValue = !isNaN(parsed.getTime()) ? this.model.defaultValue.substring(0, 10) : '';
          } else {
            this.dateValue = '';
          }
          if (this.model.attributeType === 'Boolean') {
            this.currentBoolChoice = this.model.defaultValue === 'Yes' ? 'Yes' : 'No';
          }
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.attributeName?.trim()) {
      this.notify.warning('Please enter Attribute Name');
      return;
    }
    if (!this.model.attributeCode?.trim()) {
      this.notify.warning('Please enter Attribute Code');
      return;
    }
    if (!this.model.attributeType) {
      this.notify.warning('Please select Attribute Type');
      return;
    }

    // Sync dynamic default value
    if (this.model.attributeType === 'Date') {
      this.model.defaultValue = this.dateValue || '';
    }
    if (this.model.attributeType === 'Boolean') {
      this.model.defaultValue = this.currentBoolChoice;
    }
    if (!this.model.printArea) {
      this.model.printArea = '';
    }

    // Strip server-computed defaultDateValue to prevent its setter from overwriting defaultValue on deserialization
    const { defaultDateValue, ...payload } = this.model as any;

    this.isSaving = true;
    const isNew = this.model.attributeID === 0;
    const req$ = isNew ? this.service.save(payload) : this.service.update(payload);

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
        const msg = err?.error?.message || 'An error occurred';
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
    this.service.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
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
      error: (err) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        const msg = err?.error?.message || 'Cannot delete';
        this.notify.error(msg);
        this.cdr.detectChanges();
      }
    });
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  onAttributeTypeChange(): void {
    // Reset default value when type changes
    this.model.defaultValue = '';
    this.dateValue = '';
    this.currentBoolChoice = 'Yes';
  }

  private emptyModel(): AttributeMasterItem {
    return {
      attributeID: 0,
      attributeName: '',
      attributeCode: '',
      attributeType: '',
      defaultValue: '',
      isMandatory: false,
      isFixedValue: false,
      printArea: '',
      isActive: true,
      enableForAPI: false,
      isDocumentUpload: false,
      defaultBoolValue: false,
      inUse: false,
      attributeValuesList: []
    };
  }
}
