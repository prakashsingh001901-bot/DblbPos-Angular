import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface PuomView {
  id: number;
  productId: number;
  productName: string;
  fromUnitId: number;
  fromUnitName: string;
  fromUnitQuantity: number;
  toUnitId: number;
  toUnitName: string;
  toUnitQuantity: number;
  conversion: number;
  packaging: number;
  baseUnitId: number;
  unitId: number;
}

interface PuomForm {
  id: number;
  productId: number;
  fromUnitId: number;
  fromUnitQuantity: number;
  toUnitId: number;
  toUnitQuantity: number;
  conversion: number;
  packaging: number;
  baseUnitId: number;
  unitId: number;
}

interface ProductOption { productId: number; productName: string; unitId: number; }
interface UnitOption { unitId: number; unitName: string; }

@Component({
  selector: 'app-product-uom-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './product-uom-list.component.html',
  styleUrls: ['./product-uom-list.component.scss']
})
export class ProductUomListComponent implements OnInit, OnDestroy {
  rowData: PuomView[] = [];
  isLoading = true;
  productOptions: ProductOption[] = [];
  unitOptions: UnitOption[] = [];

  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Product Name', field: 'productName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 180,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openEdit(params.data.id)
    },
    { headerName: 'From Unit', field: 'fromUnitName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    {
      headerName: 'From Qty', field: 'fromUnitQuantity', filter: 'agNumberColumnFilter', sortable: true, flex: 1, minWidth: 100,
      type: 'numericColumn'
    },
    { headerName: 'To Unit', field: 'toUnitName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    {
      headerName: 'To Qty', field: 'toUnitQuantity', filter: 'agNumberColumnFilter', sortable: true, flex: 1, minWidth: 100,
      type: 'numericColumn'
    },
    {
      headerName: 'Conversion', field: 'conversion', filter: 'agNumberColumnFilter', sortable: true, flex: 1, minWidth: 100,
      type: 'numericColumn'
    },
    {
      headerName: 'Packaging', field: 'packaging', filter: 'agNumberColumnFilter', sortable: true, flex: 1, minWidth: 100,
      type: 'numericColumn'
    },
    {
      headerName: 'Action', field: 'id', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(params.data.id);
        if (action === 'delete') this.confirmDelete(params.data.id);
      }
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No mappings found</p></div>'
  };

  showModal = false;
  modalTitle = 'Product UnitOfMeasure';
  isSaving = false;
  model: PuomForm = this.emptyModel();

  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, public permissions: PermissionService) {}

  ngOnInit(): void {
    this.loadProducts();
    this.loadUnits();
  }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<PuomView[]>('/Unit/puom/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  private loadProducts(): void {
    this.api.get<any[]>('/Product/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const data = res.data ?? [];
        this.productOptions = data.map((p: any) => ({ productId: p.productId, productName: p.productName, unitId: p.unitId }));
        this.cdr.detectChanges();
      }
    });
  }

  private loadUnits(): void {
    this.api.get<UnitOption[]>('/Unit/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.unitOptions = res.data ?? []; this.cdr.detectChanges(); }
    });
  }

  openAdd(): void {
    if (!this.permissions.require('ProductUnitOfMeasure', 'add')) return;
    this.model = this.emptyModel();
    this.modalTitle = 'Add Product UnitOfMeasure';
    this.showModal = true;
  }

  openEdit(id: number): void {
    if (!this.permissions.require('ProductUnitOfMeasure', 'edit')) return;
    this.api.get<PuomView>(`/Unit/puom/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const d = res.data;
          this.model = {
            id: d.id,
            productId: d.productId,
            fromUnitId: d.fromUnitId,
            fromUnitQuantity: d.fromUnitQuantity,
            toUnitId: d.toUnitId,
            toUnitQuantity: d.toUnitQuantity,
            conversion: d.conversion,
            packaging: d.packaging,
            baseUnitId: d.baseUnitId,
            unitId: d.unitId
          };
          this.modalTitle = 'Edit Product UnitOfMeasure';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  /** Blazor OnChangeProduct — sets baseUnitId from product's unit, then recalculates conversion */
  onProductChange(): void {
    if (this.model.productId > 0) {
      const product = this.productOptions.find(p => p.productId === +this.model.productId);
      this.model.baseUnitId = product?.unitId ?? 0;
    } else {
      this.model.baseUnitId = 0;
    }
    this.recalcConversion();
  }

  /** Blazor OnChangeUnitQuantity — core conversion logic */
  recalcConversion(): void {
    if (this.model.fromUnitQuantity <= 0) this.model.fromUnitQuantity = 1;
    if (this.model.toUnitQuantity <= 0) this.model.toUnitQuantity = 1;

    const product = this.productOptions.find(p => p.productId === +this.model.productId);
    if (!product || this.model.productId <= 0) { this.model.conversion = 1; return; }
    if (this.model.fromUnitId <= 0 || this.model.toUnitId <= 0) { this.model.conversion = 1; return; }

    const fromId = +this.model.fromUnitId;
    const toId = +this.model.toUnitId;

    if (fromId === toId) {
      this.model.conversion = 1;
      this.model.fromUnitQuantity = 1;
      this.model.toUnitQuantity = 1;
      this.model.baseUnitId = fromId;
      this.model.unitId = toId;
      return;
    }

    if (fromId === product.unitId) {
      this.model.conversion = +(this.model.toUnitQuantity / this.model.fromUnitQuantity).toFixed(6);
      this.model.baseUnitId = fromId;
      this.model.unitId = toId;
    } else if (toId === product.unitId) {
      this.model.conversion = +(this.model.fromUnitQuantity / this.model.toUnitQuantity).toFixed(6);
      this.model.baseUnitId = toId;
      this.model.unitId = fromId;
    } else {
      this.model.conversion = 1;
    }
  }

  /** Blazor Checkvalidation — all business rules preserved */
  private validate(): boolean {
    const product = this.productOptions.find(p => p.productId === +this.model.productId);
    if (this.model.productId <= 0 || !product) {
      this.notify.warning('Select Product'); return false;
    }
    if (+this.model.fromUnitId <= 0) {
      this.notify.warning('Select From Unit'); return false;
    }
    if (+this.model.toUnitId <= 0) {
      this.notify.warning('Select To Unit'); return false;
    }
    if (this.model.fromUnitQuantity !== 1 && this.model.toUnitQuantity !== 1) {
      this.notify.warning('One of the unit quantities must be 1'); return false;
    }
    if (+this.model.fromUnitId !== product.unitId && +this.model.toUnitId !== product.unitId) {
      this.notify.warning('Either From or To Unit must be the Product base unit'); return false;
    }
    if (this.model.conversion <= 0) {
      this.notify.warning('Conversion cannot be less than 0'); return false;
    }
    if (this.model.packaging <= 0) {
      this.notify.warning('Packaging cannot be less than 0'); return false;
    }

    // Same unit → force conversion 1
    if (+this.model.fromUnitId === +this.model.toUnitId) {
      this.model.conversion = 1;
    }

    return true;
  }

  save(): void {
    if (!this.validate()) return;
    this.recalcConversion();

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/Unit/puom', this.model)
      : this.api.put<any>('/Unit/puom', this.model);
    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) {
          this.notify.success(res.message ?? (isNew ? 'Saved successfully' : 'Updated successfully'));
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(res.message ?? 'Operation failed');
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
    if (!this.permissions.require('ProductUnitOfMeasure', 'delete')) return;
    this.deleteId = id; this.showDeleteConfirm = true;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/Unit/puom/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false; this.showDeleteConfirm = false;
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }
  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  private emptyModel(): PuomForm {
    return { id: 0, productId: 0, fromUnitId: 0, fromUnitQuantity: 1, toUnitId: 0, toUnitQuantity: 1, conversion: 1, packaging: 1, baseUnitId: 0, unitId: 0 };
  }
}
