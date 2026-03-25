import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { IndentService } from '../../services/indent.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface MRSHeaderRow {
  mrsHeaderId: number;
  mrsNo: string;
  prNo: string;
  headerStatus: string;
  source: string;
  type: string;
  addedDate: string;
  addedBy: string;
  prCreated: boolean;
  isClosed: boolean;
  isSendForApproval: boolean;
  isApproved: boolean;
  isRejected: boolean;
  quotationStartDate: string | null;
  quotationEndDate: string | null;
  departmentId: number;
  financialYearId: number;
  voucherTypeId: number;
  serialNo: string;
  isSelected: boolean;
}

interface MRSDetailRow {
  mrsDetailsId: number;
  mrsHeaderId: number;
  productId: number;
  productName: string;
  productType: string;
  categoryId: number;
  categoryName: string;
  requiredQuantity: number;
  unitId: number;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalPlaces: number;
  financialYearId: number;
  fromLocationId: number;
  toLocationId: number;
  fromBinId: number;
  toBinId: number;
  internalComments: string;
  prCreated: boolean;
  isClosed: boolean;
  isSendForApproval: boolean;
  isApproved: boolean;
  isRejected: boolean;
  visibleForAllVendors: boolean;
  proposedVendorId: number | null;
  proposedVendorRate: number | null;
  proposedVendorId2: number | null;
  proposedVendorRate2: number | null;
  proposedVendorId3: number | null;
  proposedVendorRate3: number | null;
  proposedVendorId4: number | null;
  proposedVendorRate4: number | null;
  proposedVendorId5: number | null;
  proposedVendorRate5: number | null;
  receivedVendorRate: number | null;
  receivedVendorRate2: number | null;
  receivedVendorRate3: number | null;
  receivedVendorRate4: number | null;
  receivedVendorRate5: number | null;
  receivedVendorQty: number | null;
  receivedVendorQty2: number | null;
  receivedVendorQty3: number | null;
  receivedVendorQty4: number | null;
  receivedVendorQty5: number | null;
  vendor1QuotationNo: string | null;
  vendor2QuotationNo: string | null;
  vendor3QuotationNo: string | null;
  vendor4QuotationNo: string | null;
  vendor5QuotationNo: string | null;
  proposedVendorIdFinal: number | null;
  proposedVendorRateFinal: number | null;
  finalLedgers: { ledgerId: number; ledgerName: string }[];
  extraVendors: { vendorId: number; rate: number; quantity: number; quotationNo: string }[];
  isSelected: boolean;
}

interface LedgerItem { ledgerId: number; ledgerName: string; }
interface BinItem { binId: number; code: string; }

/**
 * MRS List — matches Blazor IndentMRSList.razor
 * Shows MRS headers in AG Grid with detail modal, vendor management,
 * publish, approve/reject, split, merge functionality.
 */
@Component({
  selector: 'app-indent-mrs-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './indent-mrs-list.component.html',
  styleUrls: ['./indent-mrs-list.component.scss']
})
export class IndentMrsListComponent implements OnInit, OnDestroy {
  // ── Data ──
  rowData: MRSHeaderRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Lookups ──
  ledgers: LedgerItem[] = [];
  bins: BinItem[] = [];
  defaultWarehouseId = 0;
  isAdmin = false;

  // ── Filters ──
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterMrsNo = '';
  filterNotClosedOnly = true;

  // ── MRS Detail Modal ──
  showMrsDetailModal = false;
  selectedHeader: MRSHeaderRow | null = null;
  mrsDetails: MRSDetailRow[] = [];
  expandedRowItem: MRSDetailRow | null = null;
  detailLoading = false;

  // ── Remarks Modal (approve/reject) ──
  showRemarksModal = false;
  remarksInput = '';
  approvedModel: MRSHeaderRow | null = null;

  // ── Publish Modal ──
  showPublishModal = false;
  publishModel: MRSHeaderRow | null = null;
  publishStartDate = '';
  publishEndDate = '';

  // ── Merge ──
  isProcessingMerge = false;

  // ── Saving ──
  isSaving = false;

  // ── Action dropdown ──
  openDropdownId: number | null = null;
  dropdownPosition = { top: 0, left: 0 };

  // ── AG Grid ──
  columnDefs: ColDef[] = [];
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-receipt"></i></div><p>No MRS records found</p></div>'
  };

  constructor(
    private indentService: IndentService,
    private notify: NotificationService,
    private gridResp: GridResponsiveService,
    private permission: PermissionService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.setupColumns();
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Grid Setup ──
  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResp.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
  }

  private setupColumns(): void {
    this.columnDefs = [
      {
        headerName: '',
        field: 'isSelected',
        width: 50,
        maxWidth: 50,
        filter: false,
        sortable: false,
        cellRendererParams: { priority: 1 },
        cellRenderer: (params: any) => {
          const row = params.data as MRSHeaderRow;
          const disabled = row.prCreated || row.isClosed;
          const checked = row.isSelected ? 'checked' : '';
          return `<input type="checkbox" ${checked} ${disabled ? 'disabled' : ''} class="mrs-checkbox" />`;
        },
        onCellClicked: (params: any) => {
          const row = params.data as MRSHeaderRow;
          if (!row.prCreated && !row.isClosed) {
            row.isSelected = !row.isSelected;
            params.api.refreshCells({ rowNodes: [params.node], force: true });
          }
        }
      },
      {
        headerName: 'MRS No', field: 'mrsNo', filter: 'agTextColumnFilter',
        sortable: true, flex: 1, minWidth: 130, cellRendererParams: { priority: 1 },
        cellRenderer: (params: any) => `<a class="cell-link">${params.value || ''}</a>`,
        onCellClicked: (params: any) => this.openMrsModal(params.data)
      },
      {
        headerName: 'PR No', field: 'prNo', filter: 'agTextColumnFilter',
        sortable: true, flex: 1, minWidth: 100, cellRendererParams: { priority: 2 }
      },
      {
        headerName: 'Status', field: 'headerStatus', filter: 'agTextColumnFilter',
        sortable: true, width: 160, cellRendererParams: { priority: 1 },
        cellRenderer: (params: any) => {
          const s = (params.value || '').toLowerCase();
          let cls = 'muted';
          if (s === 'approved') cls = 'active';
          else if (s === 'pending') cls = 'pending';
          else if (s === 'send for approval' || s === 'sent for approval') cls = 'draft';
          else if (s === 'rejected') cls = 'inactive';
          else if (s === 'closed' || s === 'published') cls = 'active';
          return `<span class="status-badge ${cls}">${params.value || ''}</span>`;
        }
      },
      {
        headerName: 'Source', field: 'source', filter: 'agTextColumnFilter',
        sortable: true, flex: 1, minWidth: 100, cellRendererParams: { priority: 3 }
      },
      {
        headerName: 'Type', field: 'type', filter: 'agTextColumnFilter',
        sortable: true, flex: 1, minWidth: 100, cellRendererParams: { priority: 2 }
      },
      {
        headerName: 'Added Date', field: 'addedDate', filter: 'agDateColumnFilter',
        sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 2 },
        valueFormatter: (params: any) => this.fmtDate(params.value),
        filterParams: {
          comparator: (filterDate: Date, cellValue: string) => {
            if (!cellValue) return -1;
            const cell = new Date(cellValue);
            const filter = new Date(filterDate.getFullYear(), filterDate.getMonth(), filterDate.getDate());
            return cell.getTime() - filter.getTime();
          }
        }
      },
      {
        headerName: 'Added By', field: 'addedBy', filter: 'agTextColumnFilter',
        sortable: true, flex: 1, minWidth: 150, cellRendererParams: { priority: 3 }
      },
      {
        headerName: 'Action', field: 'mrsHeaderId', filter: false, sortable: false,
        width: 80, pinned: 'right', cellRendererParams: { priority: 1 },
        cellRenderer: () => `<div class="action-btns">
          <button class="btn-icon edit" title="Actions"><i class="bi bi-three-dots-vertical"></i></button>
        </div>`,
        onCellClicked: (params: any) => {
          this.toggleDropdown(params.data.mrsHeaderId, params.event);
        }
      }
    ];
  }

  // ── Action dropdown ──
  toggleDropdown(id: number, event?: Event): void {
    event?.stopPropagation();
    if (this.openDropdownId === id) {
      this.openDropdownId = null;
      this.cdr.detectChanges();
      return;
    }
    if (event) {
      const me = event as MouseEvent;
      const menuHeight = 160;
      const menuWidth = 220;
      let top = me.clientY;
      let left = me.clientX - menuWidth;
      if (top + menuHeight > window.innerHeight) top = window.innerHeight - menuHeight - 8;
      if (left < 8) left = 8;
      this.dropdownPosition = { top, left };
    }
    this.openDropdownId = id;
    this.cdr.detectChanges();
  }

  getRowById(id: number): MRSHeaderRow | undefined {
    return this.rowData.find(x => x.mrsHeaderId === id);
  }

  // ── Load Lookups & Data ──
  private loadLookups(): void {
    this.indentService.getMrsLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.ledgers = res.data.ledgers || [];
            this.bins = res.data.bins || [];
            this.defaultWarehouseId = res.data.defaultWarehouseId || 0;
            this.isAdmin = res.data.isAdmin || false;

            const range = res.data.company?.filterDateRange || 7;
            const now = new Date();
            const from = new Date(now);
            from.setDate(from.getDate() - range);
            this.filterFromDate = this.toDateStr(from);
            this.filterToDate = this.toDateStr(now);
          }
          this.searchMRS();
        },
        error: () => {
          this.notify.error('Failed to load page data');
          this.isLoading = false;
        }
      });
  }

  searchMRS(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterMrsNo) params.indentNo = this.filterMrsNo;
    params.showOnlyNotClosed = this.filterNotClosedOnly;

    this.indentService.mrsSearch(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.rowData = (res.data || []).map((h: any) => ({ ...h, isSelected: false }));
          }
          this.isLoading = false;
          if (this.rowData.length === 0) {
            this.gridApi?.showNoRowsOverlay();
          } else {
            this.gridApi?.hideOverlay();
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load MRS list');
          this.rowData = [];
          this.isLoading = false;
          this.gridApi?.showNoRowsOverlay();
          this.cdr.detectChanges();
        }
      });
  }

  // ── Filters ──
  toggleFilters(): void { this.showFilters = !this.showFilters; }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchMRS();
  }

  onReset(): void {
    const now = new Date();
    const from = new Date(now);
    from.setDate(from.getDate() - 7);
    this.filterFromDate = this.toDateStr(from);
    this.filterToDate = this.toDateStr(now);
    this.filterMrsNo = '';
    this.filterNotClosedOnly = true;
    this.searchMRS();
  }

  // ── MRS Detail Modal ──
  openMrsModal(header: MRSHeaderRow): void {
    this.selectedHeader = header;
    this.expandedRowItem = null;
    this.loadMrsDetails(header.mrsHeaderId);
  }

  private loadMrsDetails(headerId: number): void {
    this.detailLoading = true;
    this.showMrsDetailModal = true;
    this.indentService.getMrsDetails(headerId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.mrsDetails = (res.data || []).map((d: any) => ({ ...d, isSelected: false }));
          }
          this.detailLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load MRS details');
          this.detailLoading = false;
        }
      });
  }

  closeMrsDetailModal(): void {
    this.showMrsDetailModal = false;
    this.selectedHeader = null;
    this.mrsDetails = [];
    this.expandedRowItem = null;
  }

  toggleDetailRow(item: MRSDetailRow): void {
    this.expandedRowItem = this.expandedRowItem === item ? null : item;
  }

  // ── Vendor Helpers (slots 1–5) ──
  getVendorId(item: MRSDetailRow, idx: number): number | null {
    const map: Record<number, number | null> = {
      1: item.proposedVendorId, 2: item.proposedVendorId2,
      3: item.proposedVendorId3, 4: item.proposedVendorId4, 5: item.proposedVendorId5
    };
    return map[idx] ?? null;
  }

  setVendorId(item: MRSDetailRow, idx: number, value: number | null): void {
    const keys: Record<number, keyof MRSDetailRow> = {
      1: 'proposedVendorId', 2: 'proposedVendorId2',
      3: 'proposedVendorId3', 4: 'proposedVendorId4', 5: 'proposedVendorId5'
    };
    (item as any)[keys[idx]] = value;
  }

  getVendorRate(item: MRSDetailRow, idx: number): number | null {
    const map: Record<number, number | null> = {
      1: item.proposedVendorRate, 2: item.proposedVendorRate2,
      3: item.proposedVendorRate3, 4: item.proposedVendorRate4, 5: item.proposedVendorRate5
    };
    return map[idx] ?? null;
  }

  setVendorRate(item: MRSDetailRow, idx: number, value: number | null): void {
    const keys: Record<number, keyof MRSDetailRow> = {
      1: 'proposedVendorRate', 2: 'proposedVendorRate2',
      3: 'proposedVendorRate3', 4: 'proposedVendorRate4', 5: 'proposedVendorRate5'
    };
    (item as any)[keys[idx]] = value;
  }

  getVendorQuotationNo(item: MRSDetailRow, idx: number): string | null {
    const map: Record<number, string | null> = {
      1: item.vendor1QuotationNo, 2: item.vendor2QuotationNo,
      3: item.vendor3QuotationNo, 4: item.vendor4QuotationNo, 5: item.vendor5QuotationNo
    };
    return map[idx] ?? null;
  }

  getReceivedRate(item: MRSDetailRow, idx: number): number | null {
    const map: Record<number, number | null> = {
      1: item.receivedVendorRate, 2: item.receivedVendorRate2,
      3: item.receivedVendorRate3, 4: item.receivedVendorRate4, 5: item.receivedVendorRate5
    };
    return map[idx] ?? null;
  }

  getReceivedQty(item: MRSDetailRow, idx: number): number | null {
    const map: Record<number, number | null> = {
      1: item.receivedVendorQty, 2: item.receivedVendorQty2,
      3: item.receivedVendorQty3, 4: item.receivedVendorQty4, 5: item.receivedVendorQty5
    };
    return map[idx] ?? null;
  }

  setFinalVendorRate(item: MRSDetailRow): void {
    item.proposedVendorRateFinal = null;
    if (!item.proposedVendorIdFinal) return;

    const vendorIds = [item.proposedVendorId, item.proposedVendorId2, item.proposedVendorId3, item.proposedVendorId4, item.proposedVendorId5];
    const vendorRates = [item.proposedVendorRate, item.proposedVendorRate2, item.proposedVendorRate3, item.proposedVendorRate4, item.proposedVendorRate5];

    for (let i = 0; i < vendorIds.length; i++) {
      if (vendorIds[i] && vendorIds[i] === item.proposedVendorIdFinal) {
        item.proposedVendorRateFinal = vendorRates[i];
        return;
      }
    }

    if (item.extraVendors) {
      for (const ev of item.extraVendors) {
        if (ev.vendorId > 0 && ev.vendorId === item.proposedVendorIdFinal) {
          item.proposedVendorRateFinal = ev.rate;
          return;
        }
      }
    }
  }

  // ── Save Proposed Vendors ──
  async saveProposedVendors(): Promise<void> {
    if (!this.selectedHeader || !this.mrsDetails.length) {
      this.notify.error('Nothing to save.');
      return;
    }
    const ok = await this.notify.confirm('Are you sure you want to update all selected MRS details?', { title: 'Save Proposed Vendors' });
    if (!ok) return;

    this.isSaving = true;
    const request = {
      mrsHeaderId: this.selectedHeader.mrsHeaderId,
      details: this.mrsDetails.map(d => ({
        mrsDetailsId: d.mrsDetailsId,
        mrsHeaderId: d.mrsHeaderId,
        productName: d.productName,
        proposedVendorId: d.proposedVendorId,
        proposedVendorRate: d.proposedVendorRate,
        proposedVendorId2: d.proposedVendorId2,
        proposedVendorRate2: d.proposedVendorRate2,
        proposedVendorId3: d.proposedVendorId3,
        proposedVendorRate3: d.proposedVendorRate3,
        proposedVendorId4: d.proposedVendorId4,
        proposedVendorRate4: d.proposedVendorRate4,
        proposedVendorId5: d.proposedVendorId5,
        proposedVendorRate5: d.proposedVendorRate5
      }))
    };

    this.indentService.mrsSaveProposedVendors(request)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notify.success('Updated.');
            this.loadMrsDetails(this.selectedHeader!.mrsHeaderId);
          } else {
            this.notify.error(res?.message || 'Unable to save.');
          }
        },
        error: () => { this.isSaving = false; this.notify.error('Failed to save.'); }
      });
  }

  // ── Visible for Line / All ──
  async setVisibleForLine(item: MRSDetailRow): Promise<void> {
    const ok = await this.notify.confirm('Are you sure you want to update visibility for this item?', { title: 'Update Visibility' });
    if (!ok) return;
    this.indentService.mrsSetVisibleForLine({
      mrsDetailsId: item.mrsDetailsId,
      mrsHeaderId: item.mrsHeaderId,
      visibleForAllVendors: item.visibleForAllVendors
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.notify.success('Updated.');
            this.loadMrsDetails(this.selectedHeader!.mrsHeaderId);
          } else { this.notify.error(res?.message || 'Unable to save.'); }
        },
        error: () => this.notify.error('Failed to update.')
      });
  }

  async setVisibleForAll(): Promise<void> {
    if (!this.selectedHeader || !this.mrsDetails.length) {
      this.notify.error('Nothing to save.');
      return;
    }
    const ok = await this.notify.confirm('Are you sure you want to make all items visible for all vendors?', { title: 'Visible for All' });
    if (!ok) return;

    this.indentService.mrsSetVisibleForAll(
      this.mrsDetails.map(d => ({ mrsDetailsId: d.mrsDetailsId, mrsHeaderId: d.mrsHeaderId }))
    ).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.notify.success('Updated.');
            this.loadMrsDetails(this.selectedHeader!.mrsHeaderId);
          } else { this.notify.error(res?.message || 'Unable to save.'); }
        },
        error: () => this.notify.error('Failed to update.')
      });
  }

  // ── Publish Modal ──
  openPublishModal(header: MRSHeaderRow): void {
    this.publishModel = header;
    this.publishStartDate = '';
    this.publishEndDate = '';
    this.showPublishModal = true;
  }

  closePublishModal(): void {
    this.showPublishModal = false;
    this.publishModel = null;
  }

  onPublish(): void {
    if (!this.publishModel) return;
    const h = this.publishModel;

    if (h.isClosed) { this.notify.error('MRS is already closed.'); return; }

    if (h.type === 'Purchase') {
      if (!this.publishStartDate) { this.notify.error('Enter Quotation Start Date.'); return; }
      if (!this.publishEndDate) { this.notify.error('Enter Quotation End Date.'); return; }
      if (this.publishEndDate < this.publishStartDate) { this.notify.error('Quotation End Date cannot be earlier than Start Date.'); return; }
      if (this.publishStartDate < this.toDateStr(new Date())) { this.notify.error('Quotation Start Date cannot be in the past.'); return; }
    }

    this.isSaving = true;
    this.indentService.mrsPublish({
      mrsHeaderId: h.mrsHeaderId,
      type: h.type,
      quotationStartDate: this.publishStartDate || null,
      quotationEndDate: this.publishEndDate || null
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notify.success(res.message || 'Published successfully.');
            this.closePublishModal();
            this.closeMrsDetailModal();
            this.searchMRS();
          } else { this.notify.error(res?.message || 'Failed to publish.'); }
        },
        error: () => { this.isSaving = false; this.notify.error('Failed to publish.'); }
      });
  }

  // ── Publish from Detail Modal (non-Purchase types auto-publish) ──
  publishFromDetail(): void {
    if (!this.selectedHeader) return;
    if (this.selectedHeader.type === 'Purchase') {
      this.openPublishModal(this.selectedHeader);
    } else {
      // Transfer/Production types publish directly
      this.isSaving = true;
      this.indentService.mrsPublish({
        mrsHeaderId: this.selectedHeader.mrsHeaderId,
        type: this.selectedHeader.type
      }).pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            this.isSaving = false;
            if (res?.success) {
              this.notify.success(res.message || 'Published successfully.');
              this.closeMrsDetailModal();
              this.searchMRS();
            } else { this.notify.error(res?.message || 'Failed to publish.'); }
          },
          error: () => { this.isSaving = false; this.notify.error('Failed to publish.'); }
        });
    }
  }

  // ── Send for Approval ──
  sendForApproval(): void {
    if (!this.selectedHeader || !this.mrsDetails.length) {
      this.notify.error('Nothing to save.');
      return;
    }
    if (this.selectedHeader.isClosed) { this.notify.error('MRS is already closed.'); return; }

    this.isSaving = true;
    this.indentService.mrsSendForApproval({
      details: this.mrsDetails.map(d => ({
        mrsDetailsId: d.mrsDetailsId,
        mrsHeaderId: d.mrsHeaderId,
        proposedVendorIdFinal: d.proposedVendorIdFinal,
        proposedVendorRateFinal: d.proposedVendorRateFinal,
        productName: d.productName
      }))
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notify.success(res.message || 'Saved successfully.');
            this.closeMrsDetailModal();
            this.searchMRS();
          } else { this.notify.error(res?.message || 'Failed to save.'); }
        },
        error: () => {
          this.isSaving = false;
        }
      });
  }

  // ── Split ──
  splitSelected(): void {
    if (!this.selectedHeader) return;
    const selectedIds = this.mrsDetails.filter(d => d.isSelected).map(d => d.mrsDetailsId);
    if (!selectedIds.length) { this.notify.error('Please select some items.'); return; }

    this.isSaving = true;
    this.indentService.mrsSplit({
      mrsHeaderId: this.selectedHeader.mrsHeaderId,
      mrsDetailIds: selectedIds,
      source: this.selectedHeader.source,
      type: this.selectedHeader.type,
      departmentId: this.selectedHeader.departmentId
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notify.success(res.message || 'Split successfully.');
            this.closeMrsDetailModal();
            this.searchMRS();
          } else { this.notify.error(res?.message || 'Failed to split.'); }
        },
        error: (err: any) => {
          this.isSaving = false;
          this.notify.error(err?.error?.message || 'Failed to split.');
        }
      });
  }

  // ── Remarks Modal (Approve/Reject) ──
  openRemarksModal(header: MRSHeaderRow): void {
    this.approvedModel = header;
    this.remarksInput = '';
    this.showRemarksModal = true;
  }

  closeRemarksModal(): void {
    this.showRemarksModal = false;
    this.approvedModel = null;
    this.remarksInput = '';
  }

  confirmAction(status: string): void {
    if (!this.approvedModel) return;
    this.isSaving = true;
    this.indentService.mrsApproveReject({
      mrsHeaderId: this.approvedModel.mrsHeaderId,
      status,
      remarks: this.remarksInput
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notify.success(res.message || 'Updated successfully.');
            this.closeRemarksModal();
            this.searchMRS();
          } else { this.notify.error(res?.message || 'An error occurred.'); }
        },
        error: (err: any) => {
          this.isSaving = false;
          // ApiService.handleError() already shows error notification
        }
      });
  }

  // ── Merge Selected ──
  onMergeSelected(): void {
    if (this.isProcessingMerge) return;
    const selected = this.rowData.filter(r => r.isSelected);
    if (!selected.length) { this.notify.error('Nothing selected.'); return; }
    if (selected.length <= 1) { this.notify.error('Cannot merge only 1 row.'); return; }
    if (!selected.every(r => r.source === 'Indent')) {
      this.notify.error('Cannot merge. Only Indent rows can be merged.');
      return;
    }

    this.isProcessingMerge = true;
    this.indentService.mrsMerge({
      mrsHeaderIds: selected.map(s => s.mrsHeaderId),
      fromDate: this.filterFromDate || null,
      toDate: this.filterToDate || null
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isProcessingMerge = false;
          if (res?.success) {
            this.notify.success(res.message || 'Merged successfully.');
            this.searchMRS();
          } else { this.notify.error(res?.message || 'An error occurred.'); }
        },
        error: (err: any) => {
          this.isProcessingMerge = false;
          this.notify.error(err?.error?.message || 'An error occurred.');
          this.searchMRS();
        }
      });
  }

  // ── Helpers ──
  vendorSlots = [1, 2, 3, 4, 5];

  fmtDate(d: string | null | undefined): string {
    if (!d) return '';
    const dt = new Date(d);
    return isNaN(dt.getTime()) ? '' : dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private toDateStr(d: Date): string {
    return d.toISOString().split('T')[0];
  }

  getBinName(binId: number | null): string {
    if (!binId) return '';
    return this.bins.find(b => b.binId === binId)?.code || '';
  }

  getLedgerName(ledgerId: number | null): string {
    if (!ledgerId) return '';
    return this.ledgers.find(l => l.ledgerId === ledgerId)?.ledgerName || '';
  }

  trackByDetailId(index: number, item: MRSDetailRow): number {
    return item.mrsDetailsId;
  }

  /** Whether detail modal footer should show action buttons */
  get canShowDetailActions(): boolean {
    return !!this.selectedHeader && !this.selectedHeader.isClosed;
  }

  get canPublish(): boolean {
    return !!this.selectedHeader && !this.selectedHeader.prCreated;
  }

  get canSendForApproval(): boolean {
    if (!this.selectedHeader) return false;
    return (this.selectedHeader.prCreated && !this.selectedHeader.isSendForApproval) || this.selectedHeader.isRejected;
  }

  get canSplit(): boolean {
    if (!this.selectedHeader) return false;
    return !this.selectedHeader.isSendForApproval || this.selectedHeader.isRejected;
  }

  get isPurchaseType(): boolean {
    return this.selectedHeader?.type === 'Purchase';
  }

  get isTransferType(): boolean {
    return this.selectedHeader?.type === 'Transfer';
  }
}
