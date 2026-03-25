import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { StockAdjustmentService } from '../../services/stock-adjustment.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';

interface LineItem {
  id: number;
  stockAdjustmentDetailsId: number;
  productId: number;
  productName: string;
  productCode: string;
  batchId: number;
  qty: number;
  unitId: number;
  unitName: string;
  rate: number;
  amount: number;
  type: string;
  barcode: string;
  bincode: string;
}

interface DeleteItem {
  stockAdjustmentDetailsId: number;
}

/**
 * Stock Adjustment Edit — matches Blazor StockAdjustmentEdit.razor
 *
 * Loads existing stock adjustment, allows editing line items,
 * tracks deletions, and calls update API.
 */
@Component({
  selector: 'app-stock-adjustment-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './stock-adjustment-edit.component.html',
  styleUrls: ['./stock-adjustment-edit.component.scss']
})
export class StockAdjustmentEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;
  adjustmentId = 0;

  // ── Master ──
  master: any = {
    stockAdjustmentId: 0,
    voucherNo: '',
    serialNo: '',
    voucherTypeId: 0,
    financialYearId: 0,
    date: '',
    warehouseId: 0,
    narration: '',
    total: 0,
    isAdvancedWarehouse: false
  };

  // ── Lookups ──
  warehouses: any[] = [];
  warehouseOptions: SelectOption[] = [];
  products: any[] = [];
  productColumns: ColumnDef[] = [
    { field: 'productName', header: 'Product', width: '150px' },
    { field: 'productCode', header: 'Code', width: '80px' },
    { field: 'stock', header: 'Stock', width: '60px' }
  ];
  noOfDecimalPlaces = 2;

  // ── Line items ──
  lineItems: LineItem[] = [];
  private lineCounter = 0;
  deleteList: DeleteItem[] = [];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private stockAdjustmentService: StockAdjustmentService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.adjustmentId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (this.adjustmentId > 0) {
      this.loadData();
    } else {
      this.notify.error('Invalid stock adjustment ID.');
      this.router.navigate(['/app/stock-adjustment']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Load existing data ──
  private loadData(): void {
    this.stockAdjustmentService.getById(this.adjustmentId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (!res?.success) {
          this.notify.error(res?.message ?? 'Stock adjustment not found.');
          this.router.navigate(['/app/stock-adjustment']);
          return;
        }

        const d = res.data;
        const m = d.master;
        this.master.stockAdjustmentId = m.stockAdjustmentId;
        this.master.voucherNo = m.voucherNo ?? '';
        this.master.serialNo = m.serialNo ?? '';
        this.master.voucherTypeId = m.voucherTypeId ?? 0;
        this.master.financialYearId = m.financialYearId ?? 0;
        this.master.date = m.date ? this.toISODate(new Date(m.date)) : '';
        this.master.warehouseId = m.warehouseId ?? 0;
        this.master.narration = m.narration ?? '';
        this.master.total = m.total ?? 0;
        this.master.isAdvancedWarehouse = m.isAdvancedWarehouse ?? false;

        // Map existing details to line items
        const details = d.details ?? [];
        this.lineItems = details.map((det: any) => {
          this.lineCounter++;
          return {
            id: this.lineCounter,
            stockAdjustmentDetailsId: det.stockAdjustmentDetailsId ?? 0,
            productId: det.productId ?? 0,
            productName: det.productName ?? '',
            productCode: det.productCode ?? '',
            batchId: det.batchId ?? 0,
            qty: det.qty ?? 0,
            unitId: det.unitId ?? 0,
            unitName: det.unitName ?? '',
            rate: det.purchaseRate ?? 0,
            amount: det.amount ?? 0,
            type: det.type ?? 'Addition',
            barcode: det.barcode ?? '',
            bincode: det.bincode ?? ''
          } as LineItem;
        });

        if (this.lineItems.length === 0) {
          this.addEmptyLine();
        }

        // Load lookups
        this.loadLookups();
      },
      error: () => {
        this.isLoadingPage = false;
        this.notify.error('Failed to load stock adjustment.');
        this.router.navigate(['/app/stock-adjustment']);
      }
    });
  }

  private loadLookups(): void {
    this.stockAdjustmentService.getFormLookups(this.master.date || undefined)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.noOfDecimalPlaces = d.noOfDecimalPlaces ?? 2;
          this.warehouses = d.warehouses ?? [];
          this.warehouseOptions = this.warehouses.map((w: any) => ({ value: w.warehouseId, label: w.name }));

          // Load products for the selected warehouse
          if (this.master.warehouseId > 0) {
            this.loadProducts();
          }

          this.isLoadingPage = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoadingPage = false;
          this.notify.error('Failed to load form data.');
        }
      });
  }

  private loadProducts(): void {
    this.stockAdjustmentService.getProductsByWarehouse(this.master.warehouseId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.products = res?.success ? (res.data ?? []) : [];
          this.cdr.detectChanges();
        },
        error: () => {
          this.products = [];
        }
      });
  }

  // ── Line item management ──
  addEmptyLine(): void {
    this.lineCounter++;
    this.lineItems.push({
      id: this.lineCounter,
      stockAdjustmentDetailsId: 0,
      productId: 0,
      productName: '',
      productCode: '',
      batchId: 0,
      qty: 0,
      unitId: 0,
      unitName: '',
      rate: 0,
      amount: 0,
      type: 'Addition',
      barcode: '',
      bincode: ''
    });
  }

  removeLine(index: number): void {
    if (this.lineItems.length <= 1) return;
    const item = this.lineItems[index];
    // Track deleted items that exist in DB (matching Blazor DeleteItem logic)
    if (item.stockAdjustmentDetailsId > 0) {
      this.deleteList.push({ stockAdjustmentDetailsId: item.stockAdjustmentDetailsId });
    }
    this.lineItems.splice(index, 1);
    this.calculateTotal();
  }

  // ── Product change (matches Blazor AddUpdateProduct) ──
  onProductChange(line: LineItem): void {
    const product = this.products.find((p: any) => p.productId === line.productId);
    if (product) {
      line.productName = product.productName;
      line.productCode = product.productCode;
      line.qty = 1;
      line.rate = product.purchaseRate ?? 0;
      line.unitId = product.unitId ?? 0;
      line.unitName = product.unitName ?? '';
      this.calculateLineAmount(line);
    } else {
      line.productId = 0;
      line.unitId = 0;
      line.qty = 1;
      line.rate = 0;
      line.unitName = '';
      line.batchId = 0;
      line.type = 'Addition';
      this.calculateLineAmount(line);
    }
  }

  // ── Calculations ──
  calculateLineAmount(line: LineItem): void {
    line.amount = +(line.qty * line.rate).toFixed(this.noOfDecimalPlaces);
    this.calculateTotal();
  }

  onQtyChange(line: LineItem): void {
    this.calculateLineAmount(line);
  }

  onRateChange(line: LineItem): void {
    this.calculateLineAmount(line);
  }

  onTypeChange(line: LineItem): void {
    this.calculateLineAmount(line);
  }

  calculateTotal(): void {
    this.master.total = this.lineItems
      .filter(l => l.productId > 0)
      .reduce((sum, l) => sum + l.amount, 0);
    this.master.total = +this.master.total.toFixed(this.noOfDecimalPlaces);
  }

  // ── Validation ──
  private validate(): boolean {
    if (!this.master.warehouseId || this.master.warehouseId <= 0) {
      this.notify.error('Please select a warehouse.');
      return false;
    }

    const validLines = this.lineItems.filter(l => l.productId > 0);
    if (validLines.length === 0) {
      this.notify.error('Please add at least one product.');
      return false;
    }

    for (let i = 0; i < validLines.length; i++) {
      const line = validLines[i];
      if (line.qty <= 0) {
        this.notify.error(`Row ${i + 1}: Quantity must be greater than zero.`);
        return false;
      }
    }
    return true;
  }

  // ── Save (Update) — matches Blazor Save() ──
  save(): void {
    if (!this.validate()) return;

    this.isProcessing = true;
    const validLines = this.lineItems.filter(l => l.productId > 0);

    const payload: any = {
      stockAdjustmentId: this.master.stockAdjustmentId,
      voucherNo: this.master.voucherNo,
      serialNo: this.master.serialNo,
      date: this.master.date,
      warehouseId: this.master.warehouseId,
      voucherTypeId: this.master.voucherTypeId,
      financialYearId: this.master.financialYearId,
      narration: this.master.narration || '',
      total: this.master.total,
      isAdvancedWarehouse: this.master.isAdvancedWarehouse,
      listOrder: validLines.map(l => ({
        stockAdjustmentDetailsId: l.stockAdjustmentDetailsId || 0,
        productId: l.productId,
        unitId: l.unitId,
        batchId: l.batchId,
        qty: l.qty,
        rate: l.rate,
        amount: l.amount,
        type: l.type,
        barcode: l.barcode || '',
        binId: 0
      })),
      listDelete: this.deleteList.map(d => ({
        stockAdjustmentDetailsId: d.stockAdjustmentDetailsId
      }))
    };

    this.stockAdjustmentService.update(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isProcessing = false;
        if (res?.success) {
          this.notify.success('Stock Adjustment updated successfully.');
          this.router.navigate(['/app/stock-adjustment/view', this.master.stockAdjustmentId]);
        } else {
          this.notify.error(res?.message ?? 'Update failed.');
        }
      },
      error: () => {
        this.isProcessing = false;
        this.notify.error('Failed to update stock adjustment.');
      }
    });
  }

  // ── Helpers ──
  private toISODate(d: Date): string {
    return d.toISOString().slice(0, 10);
  }
}
