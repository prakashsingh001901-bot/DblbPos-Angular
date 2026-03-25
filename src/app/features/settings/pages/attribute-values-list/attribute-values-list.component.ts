import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { AttributeValuesService, AttributeValueItem, ActiveMasterItem } from '../../services/attribute-values.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-attribute-values-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './attribute-values-list.component.html',
  styleUrls: ['./attribute-values-list.component.scss']
})
export class AttributeValuesListComponent implements OnInit, OnDestroy {
  rowData: AttributeValueItem[] = [];
  activeMasters: ActiveMasterItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    { headerName: 'Attribute ID', field: 'attributeID', filter: 'agNumberColumnFilter', sortable: true, width: 130 },
    { headerName: 'Attribute Name', field: 'attributeName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    {
      headerName: 'Value', field: 'value', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.attributeValueID))
    },
    {
      headerName: 'Is Default', field: 'isDefault', filter: false, sortable: true, width: 110,
      cellRenderer: (p: any) => `<span class="badge ${p.value ? 'badge-yes' : 'badge-no'}">${p.value ? 'Yes' : 'No'}</span>`
    },
    {
      headerName: 'Action', field: 'attributeValueID', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => this.zone.run(() => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.attributeValueID);
        if (a === 'delete') this.confirmDelete(p.data.attributeValueID);
      })
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No attribute values found</p></div>'
  };

  // Modal state
  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: AttributeValueItem = this.emptyModel();

  // Delete confirm
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // Upload
  isUploading = false;

  constructor(
    private service: AttributeValuesService,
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
    // Load active masters for dropdown
    this.service.getActiveMasters().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.activeMasters = r.data ?? []; this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.modalTitle = 'Add Attribute Value';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.service.getById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.modalTitle = 'Edit Attribute Value';
          this.showModal = true;
          this.cdr.detectChanges();
          // Second cycle ensures SearchableSelectComponent (OnPush) picks up ngModel value
          setTimeout(() => this.cdr.detectChanges());
        }
      }
    });
  }

  save(): void {
    if (!this.model.attributeID) {
      this.notify.warning('Please select an Attribute Name');
      return;
    }
    if (!this.model.value?.trim()) {
      this.notify.warning('Please enter a Value');
      return;
    }

    this.isSaving = true;
    const isNew = this.model.attributeValueID === 0;
    const req$ = isNew ? this.service.save(this.model) : this.service.update(this.model);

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

  exportMasterList(): void {
    this.service.exportMasterList().pipe(takeUntil(this.destroy$)).subscribe({
      next: blob => this.downloadBlob(blob, 'AttributeMaster.xlsx'),
      error: () => this.notify.error('Failed to export')
    });
  }

  exportFormat(): void {
    this.service.exportFormat().pipe(takeUntil(this.destroy$)).subscribe({
      next: blob => this.downloadBlob(blob, 'AttributeValueMapping.xlsx'),
      error: () => this.notify.error('Failed to export')
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];
    input.value = ''; // reset so same file can be re-selected

    this.isUploading = true;
    this.service.upload(file).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isUploading = false;
        if (r.success) {
          this.notify.success(r.message);
          this.loadData();
        } else {
          this.notify.error(r.message);
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isUploading = false;
        const msg = err?.error?.message || 'Upload failed';
        this.notify.error(msg);
        this.cdr.detectChanges();
      }
    });
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    window.URL.revokeObjectURL(url);
  }

  private emptyModel(): AttributeValueItem {
    return {
      attributeValueID: 0,
      attributeID: 0,
      attributeName: '',
      value: '',
      isDefault: false,
      inUse: false
    };
  }
}
