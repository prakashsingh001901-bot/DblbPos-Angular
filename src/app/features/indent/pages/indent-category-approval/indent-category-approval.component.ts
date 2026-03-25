import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { IndentService } from '../../services/indent.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { BatchDetailsModalComponent } from '@shared/components/batch-details-modal/batch-details-modal.component';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface MRSRow {
  id: number;
  indentId: number;
  indentLineId: number;
  indentNo: string;
  productId: number;
  productName: string;
  categoryId: number;
  categoryName: string;
  productType: string;
  nonInventory: boolean;
  fromBinCode: string;
  fromBinId: number;
  toBinCode: string;
  toBinId: number;
  totalIndentQuantity: number;
  requiredQuantity: number;
  availableQuantity: number;
  availableQuantityToView: number;
  issuedQuantity: number;
  quantityToIssue: number;
  mrsQuantity: number;
  quantityToMRS: number;
  internalComments: string;
  warehouseId: number;
  unitId: number;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalPlaces: number;
  financialYearId: number;
  fromLocationId: number;
  toLocationId: number;
  isConsumable: boolean;
  indentVoucherTypeId: number;
}

interface BatchDetail {
  batchRowId: number;
  batchId: number;
  batchNo: string;
  productId: number;
  productName: string;
  expiryDate: string | null;
  totalQuantity: number;
  poQuantity: number;
  quantity: number;
  isDefault: boolean;
  rowId: number;
}

interface Warehouse {
  warehouseId: number;
  name: string;
  autoMergeMRS: boolean;
}

/**
 * Indent Category Manager Approval — matches Blazor IndentCategoryManagerApprovalList.razor
 *
 * Editable grid showing MRSDetails with QuantityToIssue / QuantityToMRS / Comments.
 * Actions: Assign Qty, Approve All, Reject All, per-row approve/reject, batch edit.
 * Modals: Indent View, Batch Details.
 */
@Component({
  selector: 'app-indent-category-approval',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, BatchDetailsModalComponent, SearchableSelectComponent],
  templateUrl: './indent-category-approval.component.html',
  styleUrls: ['./indent-category-approval.component.scss']
})
export class IndentCategoryApprovalComponent implements OnInit, OnDestroy {
  // ── Data ──
  listModel: MRSRow[] = [];
  isLoading = true;
  isSaving = false;
  private destroy$ = new Subject<void>();

  // ── Lookups ──
  warehouses: Warehouse[] = [];
  defaultWarehouseId = 0;
  isAdmin = false;
  noOfDecimal = 2;
  filterDateRange = 7;
  financialYearId = 0;
  employeeDepartmentId = 0;

  // ── Filters ──
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterIndentNo = '';
  filterWarehouseId = 0;

  // ── Batch Details ──
  productBatchDetails: { [rowId: number]: BatchDetail[] } = {};
  showBatchModal = false;
  currentBatchDetails: BatchDetail[] = [];
  currentBatchRowId = 0;
  currentBatchProductName = '';
  batchModalQty = 0;

  // ── Indent View Modal ──
  showIndentViewModal = false;
  indentViewId = 0;
  indentViewData: any = null;
  indentViewLoading = false;

  // ── Merge Confirm Modal ──
  showMergeConfirm = false;
  mergeMessage = '';
  pendingApproveResolve: ((value: boolean) => void) | null = null;

  // ── Permissions ──
  canShow = true;

  constructor(
    private indentService: IndentService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ══════════════════════════════════════════════
  // LOOKUPS — matches Blazor OnInitializedAsync
  // ══════════════════════════════════════════════

  private loadLookups(): void {
    this.indentService.getCategoryApprovalLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.warehouses = d.warehouses ?? [];
          this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
          this.isAdmin = d.isAdmin ?? false;
          this.filterDateRange = d.company?.filterDateRange ?? 7;
          this.noOfDecimal = d.company?.noofDecimal ?? 2;
          this.financialYearId = d.company?.financialYearId ?? 0;
          this.employeeDepartmentId = d.employee?.departmentId ?? 0;
          this.resetFilterDefaults();
          this.onSearch();
        },
        error: () => {
          this.resetFilterDefaults();
          this.onSearch();
        }
      });
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    this.filterToDate = this.toISODate(now);
    this.filterFromDate = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterIndentNo = '';
    this.filterWarehouseId = this.defaultWarehouseId;
  }

  // ══════════════════════════════════════════════
  // SEARCH / FILTERS — matches Blazor OnSearchBtn
  // ══════════════════════════════════════════════

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchData();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.onSearch();
  }

  private searchData(): void {
    this.isLoading = true;
    this.productBatchDetails = {};

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterWarehouseId > 0) params.warehouseId = this.filterWarehouseId;
    if (this.filterIndentNo) params.indentNo = this.filterIndentNo.trim();

    this.indentService.categoryApprovalSearch(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.listModel = (res?.data ?? []).map((item: any) => ({
            ...item,
            quantityToIssue: item.quantityToIssue ?? 0,
            quantityToMRS: item.quantityToMRS ?? 0,
            internalComments: item.internalComments ?? ''
          }));
          this.isLoading = false;
          if (this.listModel.length === 0) {
            this.notify.info('No data found');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.listModel = [];
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  // ══════════════════════════════════════════════
  // ASSIGN QTY — matches Blazor OnAssignQtyAll
  // ══════════════════════════════════════════════

  onAssignQtyAll(): void {
    const grouped = this.groupBy(this.listModel, x => `${x.productId}_${x.fromBinId}`);

    for (const key of Object.keys(grouped)) {
      const group = grouped[key];
      const originalAvailable = group[0].availableQuantity;
      let remainingAvailable = originalAvailable;

      const lines = [...group].sort((a, b) => b.requiredQuantity - a.requiredQuantity);

      for (const line of lines) {
        const required = line.requiredQuantity;

        if (line.productType === 'Service' || line.nonInventory) {
          line.quantityToIssue = required;
          line.quantityToMRS = 0;
          continue;
        }

        if (remainingAvailable <= 0) {
          line.quantityToIssue = 0;
          line.quantityToMRS = required;
        } else if (required <= remainingAvailable) {
          line.quantityToIssue = required;
          line.quantityToMRS = 0;
          remainingAvailable -= required;
        } else {
          line.quantityToIssue = remainingAvailable;
          line.quantityToMRS = required - remainingAvailable;
          remainingAvailable = 0;
        }
      }

      // Update available to view
      const usedStock = group
        .filter(x => x.productType !== 'Service' && !x.nonInventory)
        .reduce((sum, x) => sum + x.quantityToIssue, 0);

      let availableToView = originalAvailable - usedStock;
      if (availableToView < 0) availableToView = 0;

      for (const line of group) {
        line.availableQuantityToView = availableToView;
      }
    }

    // Reset all batch details since quantities changed
    this.productBatchDetails = {};
    this.cdr.detectChanges();
  }

  // ══════════════════════════════════════════════
  // ISSUED / MRS CHANGED — matches Blazor OnIssuedChanged / OnMRSChanged
  // ══════════════════════════════════════════════

  onIssuedChanged(changedLine: MRSRow): void {
    changedLine.quantityToIssue = this.roundVal(changedLine.quantityToIssue);

    const group = this.listModel.filter(
      x => x.productId === changedLine.productId && x.fromBinId === changedLine.fromBinId
    );
    const originalAvailable = group[0].availableQuantity;
    const usedExcluding = group
      .filter(x => x.productType !== 'Service' && !x.nonInventory && x !== changedLine)
      .reduce((sum, x) => sum + x.quantityToIssue, 0);
    const availableForThis = originalAvailable - usedExcluding;

    if (changedLine.quantityToIssue > changedLine.requiredQuantity) {
      changedLine.quantityToIssue = 0;
      this.notify.error(`Issued quantity cannot exceed Required quantity (${changedLine.requiredQuantity}).`);
    } else if (
      changedLine.productType !== 'Service' && !changedLine.nonInventory &&
      changedLine.quantityToIssue > availableForThis
    ) {
      changedLine.quantityToIssue = 0;
      this.notify.error(`Issued quantity cannot exceed available stock (${availableForThis}).`);
    }

    // Recalculate available to view
    const totalUsed = group
      .filter(x => x.productType !== 'Service' && !x.nonInventory)
      .reduce((sum, x) => sum + x.quantityToIssue, 0);
    let availableToView = originalAvailable - totalUsed;
    if (availableToView < 0) availableToView = 0;
    for (const line of group) {
      line.availableQuantityToView = availableToView;
    }

    // Reset batch for this row
    this.resetBatchDetails(changedLine.id);
    this.cdr.detectChanges();
  }

  onMRSChanged(changedLine: MRSRow): void {
    changedLine.quantityToMRS = this.roundVal(changedLine.quantityToMRS);
    if (changedLine.quantityToMRS > changedLine.requiredQuantity) {
      changedLine.quantityToMRS = changedLine.requiredQuantity;
    }
  }

  // ══════════════════════════════════════════════
  // BATCH DETAILS — matches Blazor EditBatchDetails / SaveBatchDetails
  // ══════════════════════════════════════════════

  editBatchDetails(row: MRSRow): void {
    if (row.quantityToIssue <= 0) {
      this.notify.error('Please enter Issued Quantity first.');
      return;
    }

    if (!this.productBatchDetails[row.id]) {
      // Fetch from API
      this.indentService.getCategoryApprovalBatchDetails(row.productId, row.warehouseId, row.fromBinId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            const barcodes: any[] = res?.data ?? [];
            const batchList: BatchDetail[] = [];
            let remainingQty = row.quantityToIssue;

            for (let i = 0; i < barcodes.length; i++) {
              const b = barcodes[i];
              const availableQty = b.quantity ?? 0;
              const allocateQty = Math.min(availableQty, remainingQty);

              batchList.push({
                batchRowId: i + 1,
                batchId: b.batchId,
                batchNo: b.batchNo ?? '',
                productId: b.productId ?? row.productId,
                productName: row.productName,
                expiryDate: b.expiryDate,
                totalQuantity: this.roundVal(availableQty * row.unitConversion),
                poQuantity: row.quantityToIssue,
                quantity: allocateQty,
                isDefault: b.isDefault,
                rowId: row.id
              });
              remainingQty -= allocateQty;
            }

            this.productBatchDetails[row.id] = batchList;
            this.showBatchModalForRow(row);
          },
          error: () => {
            this.notify.error('Failed to load batch details.');
          }
        });
    } else {
      this.showBatchModalForRow(row);
    }
  }

  private showBatchModalForRow(row: MRSRow): void {
    const batches = this.productBatchDetails[row.id];
    if (!batches || batches.length === 0) {
      this.notify.error('Batch Details not found.');
      return;
    }
    this.currentBatchDetails = batches;
    this.currentBatchRowId = row.id;
    this.currentBatchProductName = row.productName;
    this.batchModalQty = row.quantityToIssue;
    this.showBatchModal = true;
  }

  onBatchSave(batchDetails: any[]): void {
    const row = this.listModel.find(r => r.id === this.currentBatchRowId);
    if (!row) return;

    for (const b of batchDetails) {
      if (b.quantity > b.totalQuantity) {
        this.notify.error(`Input Quantity cannot exceed Available Quantity for batch: ${b.batchNo}`);
        return;
      }
    }

    const totalBatchQty = batchDetails.reduce((sum: number, b: any) => sum + b.quantity, 0);
    if (totalBatchQty !== row.quantityToIssue) {
      this.notify.error('Total batch quantities do not match the Issued Qty.');
      return;
    }

    this.productBatchDetails[this.currentBatchRowId] = batchDetails;
    this.closeBatchModal();
  }

  onBatchClose(_reset: boolean): void {
    this.closeBatchModal();
  }

  closeBatchModal(): void {
    this.showBatchModal = false;
    this.currentBatchDetails = [];
    this.currentBatchRowId = 0;
    this.currentBatchProductName = '';
    this.batchModalQty = 0;
  }

  private resetBatchDetails(rowId: number): void {
    delete this.productBatchDetails[rowId];
  }

  // ══════════════════════════════════════════════
  // APPROVE / REJECT — matches Blazor OnApproveAll / OnRejectAll
  // ══════════════════════════════════════════════

  updateLineStatus(item: MRSRow, approve: boolean): void {
    const details = [item];
    if (approve) {
      this.onApproveAll(details);
    } else {
      this.onRejectAll(details);
    }
  }

  async onApproveAll(details?: MRSRow[]): Promise<void> {
    const items = details ?? this.listModel;
    const approvedList = items.filter(x => x.quantityToIssue > 0 || x.quantityToMRS > 0);

    if (approvedList.length === 0) {
      this.notify.error('No rows with Issued or MRS quantity to approve.');
      return;
    }

    // Validate each item
    for (const item of approvedList) {
      if (item.quantityToIssue > item.requiredQuantity) {
        this.notify.error(`Issued quantity cannot exceed Required for product ${item.productName}.`);
        return;
      }

      if (item.productType !== 'Service' && !item.nonInventory &&
          item.quantityToIssue > item.availableQuantityToView) {
        this.notify.error(`Issued quantity cannot exceed Available for product ${item.productName}.`);
        return;
      }

      if (item.quantityToIssue > 0) {
        if (!this.productBatchDetails[item.id]) {
          this.notify.error(`Choose Batch for Product: ${item.productName}`);
          return;
        }

        const batchDetails = this.productBatchDetails[item.id];
        for (const b of batchDetails) {
          if (b.quantity > b.totalQuantity) {
            this.notify.error(`Input Quantity cannot exceed Available Quantity for batch: ${b.batchNo}`);
            return;
          }
        }

        const sumQty = batchDetails.reduce((s, b) => s + b.quantity, 0);
        if (item.quantityToIssue !== sumQty) {
          this.notify.error(`Total Issued Qty in Batch is not correct for Product: ${item.productName}`);
          return;
        }
      }
    }

    // Check for existing MRS (merge confirmation)
    const mrsItems = approvedList.filter(x => x.quantityToMRS > 0);
    let manualMerge = false;

    if (mrsItems.length > 0) {
      try {
        const checkRes: any = await this.indentService.checkExistingMRS(
          mrsItems.map(x => ({
            productId: x.productId,
            unitId: x.unitId,
            baseUnitId: x.baseUnitId,
            categoryId: x.categoryId,
            financialYearId: this.financialYearId || x.financialYearId,
            warehouseId: x.warehouseId,
            quantityToMRS: x.quantityToMRS
          }))
        ).toPromise();

        const checkData = checkRes?.data;
        if (checkData?.exists && !checkData?.autoMerge) {
          manualMerge = await this.showMergeConfirmDialog(
            `For the combination of Product, Category, Unit, the following MRS No already exist:\n${checkData.mrsNumbers}\n\nAuto Merge MRS based on warehouse settings is Disabled.\nDo you want to merge manually?`
          );
        }
      } catch {
        // Continue without merge check
      }
    }

    // Build request
    const request = {
      items: approvedList.map(item => ({
        id: item.id,
        indentLineId: item.indentLineId,
        indentId: item.indentId,
        productId: item.productId,
        productName: item.productName,
        categoryId: item.categoryId,
        unitId: item.unitId,
        baseUnitId: item.baseUnitId,
        financialYearId: this.financialYearId || item.financialYearId,
        warehouseId: item.warehouseId,
        quantityToIssue: item.quantityToIssue,
        quantityToMRS: item.quantityToMRS,
        internalComments: item.internalComments,
        batchDetails: (this.productBatchDetails[item.id] ?? [])
          .filter((b: BatchDetail) => b.quantity > 0)
          .map((b: BatchDetail) => ({
            batchRowId: b.batchRowId,
            productId: b.productId,
            productName: b.productName,
            batchId: b.batchId,
            batchNo: b.batchNo,
            expiryDate: b.expiryDate,
            poQuantity: b.poQuantity,
            quantity: b.quantity,
            totalQuantity: b.totalQuantity,
            isDefault: b.isDefault,
            rowId: b.rowId
          }))
      })),
      warehouseId: this.filterWarehouseId,
      fromDate: this.filterFromDate || null,
      toDate: this.filterToDate || null,
      manualMerge
    };

    this.isSaving = true;
    this.indentService.categoryApprove(request)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notify.success(res.message || `${approvedList.length} row(s) approved successfully.`);
            this.searchData();
          } else {
            this.notify.error(res?.message || 'Failed to save approved items.');
          }
        },
        error: () => {
          this.isSaving = false;
        }
      });
  }

  onRejectAll(details?: MRSRow[]): void {
    const items = details ?? this.listModel;
    if (!items || items.length === 0) {
      this.notify.error('No items to reject.');
      return;
    }

    this.isSaving = true;
    const payload = items.map(item => ({
      indentLineId: item.indentLineId,
      internalComments: item.internalComments || ''
    }));

    this.indentService.categoryReject(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notify.success(res.message || `${items.length} row(s) rejected successfully.`);
            this.searchData();
          } else {
            this.notify.error(res?.message || 'Failed to reject items.');
          }
        },
        error: () => {
          this.isSaving = false;
        }
      });
  }

  // ══════════════════════════════════════════════
  // INDENT VIEW MODAL
  // ══════════════════════════════════════════════

  openIndentView(item: MRSRow): void {
    this.indentViewId = item.indentId;
    this.indentViewLoading = true;
    this.showIndentViewModal = true;

    this.indentService.getViewData(item.indentId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.indentViewData = res?.data ?? null;
          this.indentViewLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.indentViewLoading = false;
          this.notify.error('Failed to load indent details.');
        }
      });
  }

  closeIndentView(): void {
    this.showIndentViewModal = false;
    this.indentViewId = 0;
    this.indentViewData = null;
  }

  // ══════════════════════════════════════════════
  // MERGE CONFIRM DIALOG
  // ══════════════════════════════════════════════

  private showMergeConfirmDialog(message: string): Promise<boolean> {
    return new Promise(resolve => {
      this.mergeMessage = message;
      this.pendingApproveResolve = resolve;
      this.showMergeConfirm = true;
      this.cdr.detectChanges();
    });
  }

  onMergeConfirm(confirmed: boolean): void {
    this.showMergeConfirm = false;
    if (this.pendingApproveResolve) {
      this.pendingApproveResolve(confirmed);
      this.pendingApproveResolve = null;
    }
  }

  // ══════════════════════════════════════════════
  // HELPERS
  // ══════════════════════════════════════════════

  private toISODate(d: Date): string {
    return d.toISOString().split('T')[0];
  }

  private roundVal(val: number): number {
    return parseFloat(val.toFixed(this.noOfDecimal));
  }

  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  private groupBy<T>(array: T[], keyFn: (item: T) => string): { [key: string]: T[] } {
    const result: { [key: string]: T[] } = {};
    for (const item of array) {
      const key = keyFn(item);
      if (!result[key]) result[key] = [];
      result[key].push(item);
    }
    return result;
  }

  trackById(_index: number, item: MRSRow): number {
    return item.id;
  }

  trackByBatchId(_index: number, item: BatchDetail): number {
    return item.batchId;
  }
}
