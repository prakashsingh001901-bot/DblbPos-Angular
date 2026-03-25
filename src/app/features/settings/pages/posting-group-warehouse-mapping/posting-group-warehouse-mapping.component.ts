import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { FinancialPostingGroupService } from '../../../settings/services/financial-posting-group.service';
import { SearchableSelectComponent, SelectOption } from '@shared/components/searchable-select/searchable-select.component';

interface MappingRow {
  rowId: number;
  id: number;
  warehouseId: number;
  financialPostingGroupId: number;
  financialPostingGroupName: string;
  active: boolean;
  salesAccountLedgerId: number;
  purchaseAccountLedgerId: number;
  salesReturnAccountLedgerId: number;
  purchaseReturnAccountLedgerId: number;
  directCostAccountLedgerId: number;
  cogsAccountLedgerId: number;
  inventoryAdjustmentAccountLedgerId: number;
}

@Component({
  selector: 'app-posting-group-warehouse-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './posting-group-warehouse-mapping.component.html',
  styleUrls: ['./posting-group-warehouse-mapping.component.scss']
})
export class PostingGroupWarehouseMappingComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // Lookups
  warehouseOptions: SelectOption[] = [];
  postingGroupOptions: SelectOption[] = [];
  salesAccountOptions: SelectOption[] = [];
  purchaseAccountOptions: SelectOption[] = [];
  salesReturnAccountOptions: SelectOption[] = [];
  directCostAccountOptions: SelectOption[] = [];
  cogsAccountOptions: SelectOption[] = [];
  inventoryAdjustmentAccountOptions: SelectOption[] = [];

  selectedWarehouseId = 0;
  rows: MappingRow[] = [];

  isLoading = true;
  isLoadingRows = false;
  isSaving = false;

  // Delete Confirm
  showDeleteConfirm = false;
  deleteTarget: MappingRow | null = null;
  isDeleting = false;

  constructor(
    private fpgService: FinancialPostingGroupService,
    private notify: NotificationService,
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

  private loadLookups(): void {
    this.isLoading = true;
    this.fpgService.getMappingLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const d = res.data;
          this.warehouseOptions = (d.warehouses ?? []).map((w: any) => ({
            value: w.warehouseId, label: w.name
          }));
          this.postingGroupOptions = (d.postingGroups ?? []).map((p: any) => ({
            value: p.financialPostingGroupId, label: p.financialPostingGroupName
          }));
          this.salesAccountOptions = (d.salesAccountLedgers ?? []).map((l: any) => ({
            value: l.ledgerId, label: l.ledgerName
          }));
          this.purchaseAccountOptions = (d.purchaseAccountLedgers ?? []).map((l: any) => ({
            value: l.ledgerId, label: l.ledgerName
          }));
          this.salesReturnAccountOptions = (d.salesReturnAccountLedgers ?? []).map((l: any) => ({
            value: l.ledgerId, label: l.ledgerName
          }));
          this.directCostAccountOptions = (d.directCostAccountLedgers ?? []).map((l: any) => ({
            value: l.ledgerId, label: l.ledgerName
          }));
          this.cogsAccountOptions = (d.cogsAccountLedgers ?? []).map((l: any) => ({
            value: l.ledgerId, label: l.ledgerName
          }));
          this.inventoryAdjustmentAccountOptions = (d.inventoryAdjustmentAccountLedgers ?? []).map((l: any) => ({
            value: l.ledgerId, label: l.ledgerName
          }));
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.notify.error('Failed to load lookup data');
        this.cdr.detectChanges();
      }
    });
  }

  onWarehouseChange(): void {
    this.rows = [];
    if (this.selectedWarehouseId > 0) {
      this.loadMappingRows();
    }
  }

  private loadMappingRows(): void {
    this.isLoadingRows = true;
    this.fpgService.getWarehouseMapping(this.selectedWarehouseId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isLoadingRows = false;
        const data = res.data ?? [];
        this.rows = data.map((item: any, idx: number) => ({
          ...item,
          rowId: idx + 1
        }));
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingRows = false;
        this.cdr.detectChanges();
      }
    });
  }

  addRow(): void {
    const hasIncomplete = this.rows.some(r => !r.financialPostingGroupId || r.financialPostingGroupId === 0);
    if (hasIncomplete) {
      this.notify.warning('Please select a Posting Group for all existing rows before adding a new one.');
      return;
    }

    const newRow: MappingRow = {
      rowId: this.rows.length + 1,
      id: 0,
      warehouseId: this.selectedWarehouseId,
      financialPostingGroupId: 0,
      financialPostingGroupName: '',
      active: true,
      salesAccountLedgerId: 0,
      purchaseAccountLedgerId: 0,
      salesReturnAccountLedgerId: 0,
      purchaseReturnAccountLedgerId: 0,
      directCostAccountLedgerId: 0,
      cogsAccountLedgerId: 0,
      inventoryAdjustmentAccountLedgerId: 0
    };
    this.rows.push(newRow);
    this.cdr.detectChanges();
  }

  toggleActive(row: MappingRow): void {
    row.active = !row.active;
    if (row.id > 0) {
      this.fpgService.toggleActive(row).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res.success) {
            this.notify.success('Updated');
          } else {
            this.notify.error(res.message || 'An error occurred');
            row.active = !row.active;
          }
          this.cdr.detectChanges();
        },
        error: () => {
          row.active = !row.active;
          this.notify.error('An error occurred');
          this.cdr.detectChanges();
        }
      });
    }
  }

  confirmDeleteRow(row: MappingRow): void {
    if (row.id === 0) {
      this.rows = this.rows.filter(r => r !== row);
      this.cdr.detectChanges();
      return;
    }
    this.deleteTarget = row;
    this.showDeleteConfirm = true;
    this.cdr.detectChanges();
  }

  closeDeleteConfirm(): void {
    this.showDeleteConfirm = false;
    this.deleteTarget = null;
  }

  deleteConfirmed(): void {
    if (!this.deleteTarget) return;
    this.isDeleting = true;
    this.fpgService.deleteMapping(this.deleteTarget.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (res.success) {
          this.rows = this.rows.filter(r => r !== this.deleteTarget);
          this.notify.success('Deleted');
        } else {
          this.notify.error(res.message || 'An error occurred');
        }
        this.deleteTarget = null;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        this.deleteTarget = null;
        this.notify.error('An error occurred');
        this.cdr.detectChanges();
      }
    });
  }

  saveAll(): void {
    if (this.selectedWarehouseId <= 0) {
      this.notify.warning('Please select a warehouse');
      return;
    }

    // Check for duplicates
    const grouped = new Map<string, number>();
    for (const row of this.rows) {
      const key = `${row.warehouseId}_${row.financialPostingGroupId}`;
      grouped.set(key, (grouped.get(key) || 0) + 1);
    }
    const hasDuplicate = Array.from(grouped.values()).some(c => c > 1);
    if (hasDuplicate) {
      this.notify.error('Posting Group for Warehouse mentioned more than one time');
      return;
    }

    this.isSaving = true;
    this.fpgService.saveWarehouseMapping(this.selectedWarehouseId, this.rows)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res.success) {
            this.notify.success(res.message || 'Saved successfully');
            this.loadMappingRows();
          } else {
            this.notify.error(res.message || 'Save failed');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isSaving = false;
          this.notify.error('An error occurred while saving');
          this.cdr.detectChanges();
        }
      });
  }
}
