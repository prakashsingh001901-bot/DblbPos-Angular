import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import {
  AttributeCategoryService,
  AttributeCategoryItem,
  AttributeMasterOption,
  CategorySavePayload
} from '../../services/attribute-category.service';

@Component({
  selector: 'app-attribute-category-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './attribute-category-list.component.html',
  styleUrls: ['./attribute-category-list.component.scss']
})
export class AttributeCategoryListComponent implements OnInit, OnDestroy {
  rowData: AttributeCategoryItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // All attribute masters (for dual-list)
  allMasters: AttributeMasterOption[] = [];

  // Dual-list state
  leftList: AttributeMasterOption[] = [];
  rightList: AttributeMasterOption[] = [];
  filteredLeftList: AttributeMasterOption[] = [];
  filteredRightList: AttributeMasterOption[] = [];
  selectedLeftIds = new Set<number>();
  selectedRightIds = new Set<number>();
  leftSearch = '';
  rightSearch = '';

  // Modal state
  showModal = false;
  modalTitle = 'Add Attribute Category';
  isSaving = false;
  isEdit = false;

  model = {
    attributeCategoryNameID: 0,
    attributeCategoryName: '',
    isActive: true,
    isDimension: false
  };

  // Delete confirm
  showDeleteConfirm = false;
  isDeleting = false;
  private deleteId = 0;

  columnDefs: ColDef[] = [
    {
      headerName: 'Attribute Category', field: 'attributeCategoryName',
      filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data.attributeCategoryNameID))
    },
    {
      headerName: 'Is Active', field: 'isActive',
      filter: false, sortable: true, width: 120,
      cellRenderer: (p: any) => `<span class="badge ${p.value ? 'badge-yes' : 'badge-no'}">${p.value ? 'Yes' : 'No'}</span>`
    },
    {
      headerName: 'Is Dimension', field: 'isDimension',
      filter: false, sortable: true, width: 130,
      cellRenderer: (p: any) => `<span class="badge ${p.value ? 'badge-yes' : 'badge-no'}">${p.value ? 'Yes' : 'No'}</span>`
    },
    {
      headerName: 'Action', field: 'attributeCategoryNameID',
      filter: false, sortable: false, width: 90, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon delete" data-action="delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement)?.closest('[data-action]')?.getAttribute('data-action');
        if (action === 'delete') this.zone.run(() => this.confirmDelete(p.data.attributeCategoryNameID));
      }
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };

  gridOptions: GridOptions = {
    theme: 'legacy',
    animateRows: true,
    pagination: true,
    paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No attribute categories found</p></div>'
  };

  constructor(
    private svc: AttributeCategoryService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.loadMasters();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.loadData();
  }

  // ── Data Loading ──

  private loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.svc.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res.success ? res.data : [];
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

  private loadMasters(): void {
    this.svc.getAllMasters().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) {
          this.allMasters = res.data.map((m: any) => ({
            attributeID: m.attributeID,
            attributeName: m.attributeName,
            attributeCode: m.attributeCode,
            attributeType: m.attributeType,
            isActive: m.isActive
          }));
        }
      }
    });
  }

  // ── Add/Edit Modal ──

  openAdd(): void {
    if (!this.permissions.require('Attribute Category', 'add')) return;
    this.isEdit = false;
    this.modalTitle = 'Add Attribute Category';
    this.model = { attributeCategoryNameID: 0, attributeCategoryName: '', isActive: true, isDimension: false };
    this.leftList = [...this.allMasters];
    this.rightList = [];
    this.selectedLeftIds.clear();
    this.selectedRightIds.clear();
    this.leftSearch = '';
    this.rightSearch = '';
    this.applyFilters();
    this.showModal = true;
  }

  openEdit(nameId: number): void {
    if (!this.permissions.require('Attribute Category', 'edit')) return;
    this.isEdit = true;
    this.modalTitle = 'Edit Attribute Category';
    this.svc.getByNameId(nameId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) {
          const data = res.data;
          this.model = {
            attributeCategoryNameID: data.attributeCategoryNameID,
            attributeCategoryName: data.attributeCategoryName,
            isActive: data.isActive,
            isDimension: data.isDimension
          };
          const selectedIds = new Set(data.selectedAttributes.map((a: any) => a.attributeID));
          this.rightList = data.selectedAttributes.map((a: any) => ({
            attributeID: a.attributeID,
            attributeName: a.attributeName,
            sequenceNo: a.sequenceNo
          } as AttributeMasterOption));
          this.leftList = this.allMasters.filter(m => !selectedIds.has(m.attributeID));
          this.selectedLeftIds.clear();
          this.selectedRightIds.clear();
          this.leftSearch = '';
          this.rightSearch = '';
          this.applyFilters();
          this.showModal = true;
          this.cdr.detectChanges();
        }
      },
      error: () => this.notify.error('Failed to load category details')
    });
  }

  closeModal(): void {
    this.showModal = false;
    this.isSaving = false;
  }

  // ── Dual-List Logic ──

  toggleLeft(item: AttributeMasterOption): void {
    if (this.selectedLeftIds.has(item.attributeID)) {
      this.selectedLeftIds.delete(item.attributeID);
    } else {
      this.selectedLeftIds.add(item.attributeID);
    }
  }

  toggleRight(item: AttributeMasterOption): void {
    if (this.selectedRightIds.has(item.attributeID)) {
      this.selectedRightIds.delete(item.attributeID);
    } else {
      this.selectedRightIds.add(item.attributeID);
    }
  }

  moveToRight(): void {
    const toMove = this.leftList.filter(i => this.selectedLeftIds.has(i.attributeID));
    this.leftList = this.leftList.filter(i => !this.selectedLeftIds.has(i.attributeID));
    this.rightList = [...this.rightList, ...toMove];
    this.selectedLeftIds.clear();
    this.applyFilters();
  }

  moveToLeft(): void {
    const toMove = this.rightList.filter(i => this.selectedRightIds.has(i.attributeID));
    this.rightList = this.rightList.filter(i => !this.selectedRightIds.has(i.attributeID));
    this.leftList = [...this.leftList, ...toMove];
    this.selectedRightIds.clear();
    this.applyFilters();
  }

  moveUp(): void {
    const ids = Array.from(this.selectedRightIds);
    for (let i = 1; i < this.filteredRightList.length; i++) {
      const cur = this.filteredRightList[i];
      if (ids.includes(cur.attributeID) && !ids.includes(this.filteredRightList[i - 1].attributeID)) {
        [this.filteredRightList[i - 1], this.filteredRightList[i]] = [this.filteredRightList[i], this.filteredRightList[i - 1]];
      }
    }
    this.rightList = [...this.filteredRightList];
  }

  moveDown(): void {
    const ids = Array.from(this.selectedRightIds);
    for (let i = this.filteredRightList.length - 2; i >= 0; i--) {
      const cur = this.filteredRightList[i];
      if (ids.includes(cur.attributeID) && !ids.includes(this.filteredRightList[i + 1].attributeID)) {
        [this.filteredRightList[i], this.filteredRightList[i + 1]] = [this.filteredRightList[i + 1], this.filteredRightList[i]];
      }
    }
    this.rightList = [...this.filteredRightList];
  }

  onLeftSearch(): void {
    this.applyFilters();
  }

  onRightSearch(): void {
    this.applyFilters();
  }

  private applyFilters(): void {
    const lt = this.leftSearch.toLowerCase();
    const rt = this.rightSearch.toLowerCase();
    this.filteredLeftList = lt
      ? this.leftList.filter(i => i.attributeName.toLowerCase().includes(lt))
      : [...this.leftList];
    this.filteredRightList = rt
      ? this.rightList.filter(i => i.attributeName.toLowerCase().includes(rt))
      : [...this.rightList];
  }

  // ── Save ──

  save(): void {
    if (!this.model.attributeCategoryName.trim()) {
      this.notify.warning('Please enter Category Name');
      return;
    }
    if (this.rightList.length === 0) {
      this.notify.warning('Please select at least one attribute');
      return;
    }
    this.isSaving = true;

    const payload: CategorySavePayload = {
      attributeCategoryNameID: this.model.attributeCategoryNameID,
      attributeCategoryName: this.model.attributeCategoryName.trim(),
      isActive: this.model.isActive,
      isDimension: this.model.isDimension,
      selectedAttributeIds: this.rightList.map(a => ({
        attributeID: a.attributeID,
        attributeName: a.attributeName
      }))
    };

    const obs = this.isEdit ? this.svc.update(payload) : this.svc.save(payload);
    obs.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) {
          this.notify.success(res.message || (this.isEdit ? 'Updated successfully' : 'Saved successfully'));
          this.closeModal();
          this.loadData();
        } else {
          this.notify.error(res.message || 'Operation failed');
        }
      },
      error: (err) => {
        this.isSaving = false;
        this.notify.error(err?.error?.message || 'Operation failed');
      }
    });
  }

  // ── Delete ──

  confirmDelete(nameId: number): void {
    if (!this.permissions.require('Attribute Category', 'delete')) return;
    this.deleteId = nameId;
    this.showDeleteConfirm = true;
  }

  closeDeleteConfirm(): void {
    this.showDeleteConfirm = false;
    this.isDeleting = false;
  }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.svc.delete(this.deleteId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false;
        if (res.success) {
          this.notify.success(res.message || 'Deleted successfully');
          this.closeDeleteConfirm();
          this.loadData();
        } else {
          this.notify.error(res.message || 'Delete failed');
        }
      },
      error: (err) => {
        this.isDeleting = false;
        this.notify.error(err?.error?.message || 'Delete failed');
      }
    });
  }
}
