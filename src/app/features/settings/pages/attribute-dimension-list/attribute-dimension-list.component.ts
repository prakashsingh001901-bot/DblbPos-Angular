import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { AttributeDimensionService, DimensionDetail, DimensionRow } from '../../services/attribute-dimension.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-attribute-dimension-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './attribute-dimension-list.component.html',
  styleUrls: ['./attribute-dimension-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AttributeDimensionListComponent implements OnInit, OnDestroy {
  rowData: any[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // Modal state
  showModal = false;
  modalTitle = 'Attribute Dimension';
  saving = false;

  // Category details (from edit click)
  modelCategory: any = null;

  // Dimension rows for the modal table
  dimensionRows: DimensionRow[] = [];

  columnDefs: ColDef[] = [
    {
      headerName: 'Attribute Category',
      field: 'attributeCategoryName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 3,
      minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openEdit(p.data))
    },
    {
      headerName: 'Action',
      field: 'attributeCategoryName',
      filter: false,
      sortable: false,
      width: 100,
      pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="view" title="View"><i class="bi bi-eye"></i></button></div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'view') this.zone.run(() => this.openEdit(p.data));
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No attribute dimensions found</p></div>'
  };

  constructor(
    private svc: AttributeDimensionService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {}

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.loadData();
  }

  private loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.svc.getCategories().pipe(takeUntil(this.destroy$)).subscribe({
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

  // ── Edit Modal ──

  openEdit(row: any): void {
    const categoryName = row.attributeCategoryName;
    if (!categoryName) return;

    // Fetch category with master details
    this.svc.getCategoryDetailsByName(categoryName).pipe(takeUntil(this.destroy$)).subscribe({
      next: (catRes) => {
        if (!catRes.success) {
          this.notify.error('Failed to load category details');
          return;
        }
        this.modelCategory = catRes.data;
        this.dimensionRows = [];

        // Fetch existing dimension rows
        this.svc.getByCategoryNameId(this.modelCategory.attributeCategoryNameID).pipe(takeUntil(this.destroy$)).subscribe({
          next: (dimRes) => {
            const dimensionList: DimensionDetail[] = dimRes.success ? (dimRes.data ?? []) : [];

            if (dimensionList.length > 0) {
              this.buildRowsFromExisting(dimensionList);
            } else {
              this.addRow();
            }

            this.showModal = true;
            this.cdr.detectChanges();
          },
          error: () => {
            this.addRow();
            this.showModal = true;
            this.cdr.detectChanges();
          }
        });
      },
      error: () => {
        this.notify.error('Failed to load category details');
      }
    });
  }

  private buildRowsFromExisting(dimensionList: DimensionDetail[]): void {
    // Group by attribute master
    const grouped = new Map<string, DimensionDetail[]>();
    for (const d of dimensionList) {
      const key = `${d.attributeCategoryNameId}_${d.attributeMasterId}_${d.attributeName}`;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(d);
    }

    const groups = Array.from(grouped.values());
    const totalRows = Math.max(...groups.map(g => g.length));

    for (let i = 0; i < totalRows; i++) {
      const rowDetails: DimensionDetail[] = groups
        .map(g => g[i])
        .filter(x => x != null)
        .map(d => ({
          ...d,
          dateValue: d.attributeType === 'Date' && d.defaultValue ? d.defaultValue : null
        }));

      this.populateFinalData(rowDetails);
    }
  }

  private populateFinalData(details: DimensionDetail[]): void {
    let dimensionId: number;
    const withId = details.find(d => d.dimensionId > 0);
    if (withId) {
      dimensionId = withId.dimensionId;
    } else {
      dimensionId = this.dimensionRows.length > 0
        ? Math.max(...this.dimensionRows.map(r => r.dimensionId)) + 1
        : 1;
    }

    const newRow: DimensionRow = {
      rowNo: this.dimensionRows.length + 1,
      dimensionId,
      dimensionDetails: details.map(d => ({ ...d }))
    };

    this.dimensionRows.push(newRow);
    this.normalizeRows();
  }

  private normalizeRows(): void {
    if (!this.modelCategory?.listAttributeDetails) return;
    const masterAttrs: any[] = this.modelCategory.listAttributeDetails;

    for (const row of this.dimensionRows) {
      // Remove details that no longer exist in master
      row.dimensionDetails = row.dimensionDetails.filter(
        d => masterAttrs.some(m => m.attributeID === d.attributeMasterId)
      );

      // Add missing attributes
      for (const masterAttr of masterAttrs) {
        if (!row.dimensionDetails.some(d => d.attributeMasterId === masterAttr.attributeID)) {
          const newDetail: DimensionDetail = {
            id: 0,
            dimensionId: row.dimensionId,
            attributeCategoryNameId: this.modelCategory.attributeCategoryNameID,
            attributeMasterId: masterAttr.attributeID,
            attributeName: masterAttr.attributeName,
            attributeType: masterAttr.attributeType,
            defaultValue: masterAttr.defaultValue || '',
            dimensionName: '',
            dateValue: masterAttr.attributeType === 'Date' && masterAttr.defaultValue ? masterAttr.defaultValue : null,
            attributeValuesList: masterAttr.attributeValuesList || []
          };
          row.dimensionDetails.push(newDetail);
        }
      }

      // Order to match master order
      row.dimensionDetails.sort((a, b) => {
        const ai = masterAttrs.findIndex(m => m.attributeID === a.attributeMasterId);
        const bi = masterAttrs.findIndex(m => m.attributeID === b.attributeMasterId);
        return ai - bi;
      });
    }
  }

  // ── Row Operations ──

  addRow(): void {
    // Check if any existing row has all blanks
    for (const row of this.dimensionRows) {
      const hasBlank = row.dimensionDetails.some(d => !d.defaultValue);
      if (hasBlank) {
        this.notify.error(`Cannot add new row because some values are blank at Sr No. ${row.rowNo}`);
        return;
      }
    }

    if (this.modelCategory?.listAttributeDetails) {
      const masterAttrs: any[] = this.modelCategory.listAttributeDetails;
      const newDetails: DimensionDetail[] = masterAttrs.map(m => ({
        id: 0,
        dimensionId: 0,
        attributeCategoryNameId: this.modelCategory.attributeCategoryNameID,
        attributeMasterId: m.attributeID,
        attributeName: m.attributeName,
        attributeType: m.attributeType,
        defaultValue: '',
        dimensionName: '',
        dateValue: null,
        attributeValuesList: m.attributeValuesList || []
      }));

      this.populateFinalData(newDetails);
      this.cdr.detectChanges();
    }
  }

  deleteRow(rowNo: number): void {
    this.dimensionRows = this.dimensionRows.filter(r => r.rowNo !== rowNo);
    let idx = 1;
    for (const r of this.dimensionRows) r.rowNo = idx++;
    this.cdr.detectChanges();
  }

  onValueChange(): void {
    // Auto-add row if all current rows are filled
    const hasBlank = this.dimensionRows.some(r => r.dimensionDetails.some(d => !d.defaultValue));
    if (!hasBlank) {
      this.addRow();
    }
    this.cdr.detectChanges();
  }

  onDateChange(detail: DimensionDetail): void {
    if (detail.dateValue) {
      detail.defaultValue = detail.dateValue;
    }
    this.onValueChange();
  }

  onBooleanChange(detail: DimensionDetail, value: string): void {
    detail.defaultValue = value;
    this.onValueChange();
  }

  getDropdownOptions(detail: DimensionDetail): { value: string; label: string }[] {
    return (detail.attributeValuesList || []).map(v => ({ value: v.value, label: v.value }));
  }

  // ── Save ──

  save(): void {
    if (!this.dimensionRows.length) {
      this.notify.error('Nothing to save');
      return;
    }

    // Duplicate check: serialize each row's values
    const serialized = this.dimensionRows.map(r =>
      r.dimensionDetails.map(d =>
        d.attributeType === 'Date' ? (d.dateValue || '') : (d.defaultValue || '')
      ).join('||')
    );
    const dupes = serialized.filter((s, i) => serialized.indexOf(s) !== i);
    if (dupes.length > 0) {
      this.notify.error('Same value combination already exists, duplicate row is not allowed');
      return;
    }

    // Validation: check blanks
    for (const row of this.dimensionRows) {
      const allBlank = row.dimensionDetails.every(d => !d.defaultValue);
      if (allBlank) continue;

      for (const detail of row.dimensionDetails) {
        if (detail.attributeType === 'Date' && detail.dateValue) {
          detail.defaultValue = detail.dateValue;
        }
        if (!detail.defaultValue) {
          this.notify.error(`Field cannot be blank for ${detail.attributeName} at Sr No. ${row.rowNo}, Please select a value.`);
          return;
        }
        detail.dimensionName = '';
        detail.dimensionId = row.dimensionId;
      }
    }

    this.saving = true;
    this.cdr.detectChanges();

    // Filter out completely blank rows
    const validRows = this.dimensionRows.filter(r =>
      r.dimensionDetails.some(d => !!d.defaultValue)
    );

    this.svc.save(validRows).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.saving = false;
        if (res.success) {
          this.notify.success('Saved successfully');
          this.closeModal();
          this.loadData();
        } else {
          this.notify.error(res.message || 'Failed to save');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.saving = false;
        this.notify.error(err?.error?.message || 'An error occurred');
        this.cdr.detectChanges();
      }
    });
  }

  closeModal(): void {
    this.showModal = false;
    this.modelCategory = null;
    this.dimensionRows = [];
    this.cdr.detectChanges();
  }
}
