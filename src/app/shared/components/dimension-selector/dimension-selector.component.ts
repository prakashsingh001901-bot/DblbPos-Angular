import {
  Component, Input, Output, EventEmitter, OnChanges, OnDestroy,
  SimpleChanges, ChangeDetectorRef
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { DimensionService } from '@core/services/dimension.service';
import { DimensionCategoryLookup, DimensionRowView } from '@core/models/purchase.models';

/**
 * Shared Dimension Selector — replaces duplicated dimension UI + logic
 * across all Purchase and Sales Add/Edit components.
 *
 * Matches Blazor DimensionSetSelectorComponent.razor parameters and behaviour:
 *   - Accordion body content (Select Dimension Id button + selected dimension card)
 *   - Dimension selection modal
 *   - Auto-loads categories if not provided
 *   - Auto-loads dimension rows when category changes
 *   - Restores saved dimension for Edit mode
 *
 * Usage in parent template:
 *   <app-dimension-selector
 *     [dimensionCategoryNameId]="master.dimensionCategoryNameId"
 *     [dimensionCategoryList]="dimensionList"
 *     [orderMasterId]="master.purchaseOrderId"
 *     [applicableFor]="'Purchase Order'"
 *     (dimensionChanged)="onDimensionChanged($event)"
 *     (categoriesLoaded)="onDimensionCategoriesLoaded($event)">
 *   </app-dimension-selector>
 */
@Component({
  selector: 'app-dimension-selector',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dimension-selector.component.html',
  styleUrls: ['./dimension-selector.component.scss']
})
export class DimensionSelectorComponent implements OnChanges, OnDestroy {
  private destroy$ = new Subject<void>();

  // ── Inputs — matches Blazor [Parameter] ──
  @Input() dimensionCategoryNameId = 0;
  @Input() dimensionCategoryList: DimensionCategoryLookup[] = [];
  @Input() orderMasterId = 0;
  @Input() applicableFor = '';          // e.g. 'Purchase Order', 'Purchase Invoice', 'Sales Invoice'
  @Input() isCopy = false;
  @Input() copyOrderMasterId = 0;
  @Input() copyApplicableFor = '';

  // ── Outputs ──
  @Output() dimensionChanged = new EventEmitter<DimensionRowView[]>();
  @Output() categoriesLoaded = new EventEmitter<DimensionCategoryLookup[]>();

  // ── Internal state ──
  dimensionRows: DimensionRowView[] = [];
  selectedDimensionRow: DimensionRowView | null = null;
  showModal = false;
  private previousCategoryId = 0;
  private hasLoadedSetData = false;

  constructor(
    private dimensionService: DimensionService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnChanges(changes: SimpleChanges): void {
    // React to dimensionCategoryNameId changes — matches Blazor LoadChanges()
    if (changes['dimensionCategoryNameId']) {
      const newCategoryId = this.dimensionCategoryNameId ?? 0;
      if (newCategoryId !== this.previousCategoryId) {
        this.previousCategoryId = newCategoryId;
        this.dimensionRows = [];
        this.selectedDimensionRow = null;
        this.hasLoadedSetData = false;

        if (newCategoryId > 0) {
          // Load categories if not provided by parent
          if (!this.dimensionCategoryList || this.dimensionCategoryList.length === 0) {
            this.loadCategories();
          }
          this.loadDimensionRows();
        }
      }
    }

    // React to orderMasterId changes (e.g., when edit data is populated after rows loaded)
    if (changes['orderMasterId'] && !changes['orderMasterId'].firstChange) {
      if (this.orderMasterId > 0 && this.dimensionRows.length > 0 && !this.hasLoadedSetData) {
        this.restoreSavedDimension();
      }
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Load fresh categories if not provided by parent — matches Blazor GetAllCategory */
  private loadCategories(): void {
    this.dimensionService.getCategories().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success) {
          this.dimensionCategoryList = res.data ?? [];
          this.categoriesLoaded.emit(this.dimensionCategoryList);
        }
        this.cdr.detectChanges();
      }
    });
  }

  /** Load dimension rows for current category — matches Blazor OnSelectDimensionCategory */
  private loadDimensionRows(): void {
    this.dimensionService.getRows(this.dimensionCategoryNameId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.dimensionRows = res.success ? (res.data ?? []) : [];
          // Auto-restore saved dimension for Edit mode
          const masterId = this.isCopy ? this.copyOrderMasterId : this.orderMasterId;
          if (masterId > 0 && !this.hasLoadedSetData) {
            this.restoreSavedDimension();
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.dimensionRows = [];
        }
      });
  }

  /** Restore saved dimension selection — matches Blazor LoadData() in DimensionSetSelectorComponent */
  private restoreSavedDimension(): void {
    const masterId = this.isCopy ? this.copyOrderMasterId : this.orderMasterId;
    const applicable = this.isCopy ? this.copyApplicableFor : this.applicableFor;
    if (masterId <= 0 || !applicable || this.dimensionCategoryNameId <= 0) return;

    this.hasLoadedSetData = true;
    this.dimensionService.getDimensionSetData(this.dimensionCategoryNameId, masterId, applicable)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            const savedRow = res.data;
            const savedDimensionId = savedRow.dimensionId;
            if (savedDimensionId) {
              const matchingRow = this.dimensionRows.find(r => r.dimensionId === savedDimensionId);
              if (matchingRow) {
                this.selectedDimensionRow = {
                  dimensionId: matchingRow.dimensionId,
                  dimensionDetails: savedRow.dimensionDetails ?? matchingRow.dimensionDetails
                };
              } else {
                this.selectedDimensionRow = {
                  dimensionId: savedDimensionId,
                  dimensionDetails: savedRow.dimensionDetails ?? []
                };
              }
              this.dimensionChanged.emit([this.selectedDimensionRow]);
            }
          }
          this.cdr.detectChanges();
        }
      });
  }

  openModal(): void {
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
  }

  selectDimension(dimensionId: number): void {
    const row = this.dimensionRows.find(r => r.dimensionId === dimensionId);
    if (row) {
      this.selectedDimensionRow = row;
      this.dimensionChanged.emit([this.selectedDimensionRow]);
    }
    this.closeModal();
  }
}
