import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { StockAdjustmentService } from '../../services/stock-adjustment.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';

interface LineItem {
  id: number;
  productId: number;
  productName: string;
  productCode: string;
  binId: number;
  binCode: string;
  barcodeEntryNo: number;
  batchId: number;
  barcode: string;
  qty: number;
  unitId: number;
  unitName: string;
  rate: number;
  amount: number;
  type: string;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalPlaces: number;
  stock: number;
}

/**
 * Stock Adjustment Add — matches Blazor StockAdjustmentAdd.razor
 *
 * Form: VoucherNo(readonly), WarehouseId, Date
 * Product lines table: Product(searchable), BinCode(if advanced), Barcode(searchable),
 *   Qty, Unit(dropdown), Rate, Total, Type(Addition/Subtraction)
 * Validations: warehouse required, at least 1 product, qty!=0, barcode selected, bin if advanced, unit selected
 */
@Component({
  selector: 'app-stock-adjustment-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './stock-adjustment-add.component.html',
  styleUrls: ['./stock-adjustment-add.component.scss']
})
export class StockAdjustmentAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;

  // ── Master ──
  master: any = {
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
  bins: any[] = [];
  binOptions: SelectOption[] = [];
  noOfDecimalPlaces = 2;

  // ── Line items ──
  lineItems: LineItem[] = [];
  private lineCounter = 0;

  // ── Per-line barcode and unit options ──
  lineBarcodeOptions: Map<number, SelectOption[]> = new Map();
  lineBarcodeColumns: ColumnDef[] = [
    { field: 'label', header: 'Barcode', width: '140px' },
    { field: 'sublabel', header: 'Qty', width: '60px' }
  ];
  lineUnitOptions: Map<number, SelectOption[]> = new Map();
  lineUnitMappings: Map<number, any[]> = new Map();

  constructor(
    private stockAdjustmentService: StockAdjustmentService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Load form lookups ──
  private loadFormLookups(): void {
    this.stockAdjustmentService.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.master.voucherNo = d.voucherNo ?? '';
        this.master.serialNo = d.serialNo ?? '';
        this.master.voucherTypeId = d.voucherTypeId ?? 0;
        this.master.financialYearId = d.financialYearId ?? 0;
        this.noOfDecimalPlaces = d.noOfDecimalPlaces ?? 2;
        this.master.date = d.companyDate ? this.toISODate(new Date(d.companyDate)) : this.toISODate(new Date());

        this.warehouses = d.warehouses ?? [];
        this.warehouseOptions = this.warehouses.map((w: any) => ({ value: w.warehouseId, label: w.name }));

        if (d.defaultWarehouseId > 0) {
          this.master.warehouseId = d.defaultWarehouseId;
          this.onWarehouseChange();
        } else {
          this.addEmptyLine();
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

  // ── Warehouse change ──
  onWarehouseChange(): void {
    if (!this.master.warehouseId) return;
    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
    this.master.isAdvancedWarehouse = wh && wh.warehouseMethod !== 'Basic';

    // Reset line items
    this.lineItems = [];
    this.lineBarcodeOptions.clear();
    this.lineUnitOptions.clear();
    this.lineUnitMappings.clear();
    this.addEmptyLine();

    // Load products
    this.stockAdjustmentService.getProductsByWarehouse(this.master.warehouseId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.products = res.data ?? [];
          } else {
            this.products = [];
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.products = [];
          this.notify.error('Failed to load products.');
        }
      });

    // Load bins if advanced
    if (this.master.isAdvancedWarehouse) {
      this.stockAdjustmentService.getBinsByWarehouse(this.master.warehouseId)
        .pipe(takeUntil(this.destroy$)).subscribe({
          next: (res: any) => {
            this.bins = res?.data ?? [];
            this.binOptions = this.bins.map((b: any) => ({ value: b.binId, label: b.code }));
            this.cdr.detectChanges();
          }
        });
    }
  }

  // ── Date change — regenerate voucher number ──
  onDateChange(): void {
    if (!this.master.date) return;
    this.stockAdjustmentService.getVoucherNumber(this.master.date)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const d = res?.data ?? {};
          this.master.voucherNo = d.voucherNo ?? this.master.voucherNo;
          this.master.serialNo = d.serialNo ?? this.master.serialNo;
          this.master.voucherTypeId = d.voucherTypeId ?? this.master.voucherTypeId;
          this.cdr.detectChanges();
        }
      });
  }

  // ── Line item management ──
  addEmptyLine(): void {
    this.lineCounter++;
    this.lineItems.push({
      id: this.lineCounter,
      productId: 0,
      productName: '',
      productCode: '',
      binId: 0,
      binCode: '',
      barcodeEntryNo: 0,
      batchId: 0,
      barcode: '',
      qty: 0,
      unitId: 0,
      unitName: '',
      rate: 0,
      amount: 0,
      type: 'Addition',
      baseUnitId: 0,
      unitConversion: 1,
      noOfDecimalPlaces: this.noOfDecimalPlaces,
      stock: 0
    });
  }

  removeLine(index: number): void {
    if (this.lineItems.length <= 1) return;
    const item = this.lineItems[index];
    this.lineBarcodeOptions.delete(item.id);
    this.lineUnitOptions.delete(item.id);
    this.lineUnitMappings.delete(item.id);
    this.lineItems.splice(index, 1);
    this.calculateTotal();
  }

  // ── Product change (matches Blazor OnProductChange) ──
  onProductChange(line: LineItem): void {
    if (!line.productId) return;
    const product = this.products.find((p: any) => p.productId === line.productId);
    if (!product) return;

    line.productName = product.productName;
    line.productCode = product.productCode;
    line.unitId = product.unitId ?? 0;
    line.unitName = product.unitName ?? '';
    line.baseUnitId = product.baseUnitId ?? product.unitId ?? 0;
    line.rate = product.purchaseRate ?? 0;
    line.stock = product.stock ?? 0;
    line.noOfDecimalPlaces = product.noOfDecimalPlaces ?? this.noOfDecimalPlaces;
    line.barcodeEntryNo = 0;
    line.batchId = 0;
    line.barcode = '';
    line.unitConversion = 1;

    // Load barcodes and auto-select if single (matches Blazor OnProductChange)
    this.loadBarcodesAndAutoSelect(line);

    // Load units for this product
    this.loadProductUnits(line);

    this.cdr.detectChanges();
  }

  /**
   * Load barcodes for a product+warehouse+bin and auto-select if single barcode.
   * Matches Blazor OnProductChange logic:
   * - If exactly 1 barcode, auto-set barcodeEntryNo
   * - If advanced warehouse: auto-fill only if both barcode and bin selected
   * - If basic warehouse: auto-fill if barcode selected
   */
  private loadBarcodesAndAutoSelect(line: LineItem): void {
    this.stockAdjustmentService.getProductBarcodes(line.productId, this.master.warehouseId, line.binId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const barcodes = res?.data ?? [];
          const opts: SelectOption[] = barcodes.map((b: any) => ({
            value: b.entryNo,
            label: b.barcodeNo,
            sublabel: (b.quantity ?? 0).toString(),
            _raw: b
          }));
          this.lineBarcodeOptions.set(line.id, opts);

          // Auto-select if single barcode (matching Blazor OnProductChange)
          if (barcodes.length === 1) {
            const bc = barcodes[0];
            line.barcodeEntryNo = bc.entryNo;
            if (this.master.isAdvancedWarehouse) {
              if (bc.entryNo > 0 && line.binId > 0) {
                this.applyBarcodeSelection(line, bc);
              }
            } else {
              if (bc.entryNo > 0) {
                this.applyBarcodeSelection(line, bc);
              }
            }
          }
          this.cdr.detectChanges();
        }
      });
  }

  /**
   * Apply barcode selection — matches Blazor AddUpdateProduct.
   * Sets qty=1, rate from barcode.unitPrice or product.purchaseRate,
   * batchId from batch lookup, unit from product.
   */
  private applyBarcodeSelection(line: LineItem, barcode: any): void {
    const product = this.products.find((p: any) => p.productId === line.productId);
    if (!product) return;

    line.qty = 1;
    line.rate = (barcode.unitPrice > 0) ? barcode.unitPrice : (product.purchaseRate ?? 0);
    line.barcode = barcode.barcodeNo;
    line.unitId = product.unitId ?? 0;
    line.unitName = product.unitName ?? '';
    line.batchId = barcode.batchId ?? 0;
    line.barcodeEntryNo = barcode.entryNo;
    line.baseUnitId = product.baseUnitId ?? product.unitId ?? 0;
    line.unitConversion = 1;
    this.calculateLineAmount(line);
  }

  private loadProductUnits(line: LineItem): void {
    this.stockAdjustmentService.getProductUnits(line.productId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const d = res?.data ?? {};
          const units = d.units ?? [];
          const mappings = d.mappings ?? [];

          // Build unit options from mappings (product-specific UOMs)
          const unitOpts: SelectOption[] = [];
          // Always include base unit
          const baseUnit = units.find((u: any) => u.unitId === line.baseUnitId);
          if (baseUnit) {
            unitOpts.push({ value: baseUnit.unitId, label: baseUnit.unitName });
          }
          // Add mapped units
          for (const m of mappings) {
            if (m.unitId !== line.baseUnitId) {
              const u = units.find((u: any) => u.unitId === m.unitId);
              if (u) unitOpts.push({ value: u.unitId, label: u.unitName });
            }
          }
          // If no mappings, show all units
          if (unitOpts.length <= 1) {
            for (const u of units) {
              if (!unitOpts.find(o => o.value === u.unitId)) {
                unitOpts.push({ value: u.unitId, label: u.unitName });
              }
            }
          }

          this.lineUnitOptions.set(line.id, unitOpts);
          this.lineUnitMappings.set(line.id, mappings);
          this.cdr.detectChanges();
        }
      });
  }

  // ── Barcode change (matches Blazor AddUpdateProduct) ──
  onBarcodeChange(line: LineItem): void {
    const opts = this.lineBarcodeOptions.get(line.id) ?? [];
    const selected = opts.find(o => o.value === line.barcodeEntryNo);
    if (selected && selected._raw) {
      this.applyBarcodeSelection(line, selected._raw);
    } else {
      // Barcode cleared — reset row (matches Blazor AddUpdateProduct else branch)
      line.productId = 0;
      line.unitId = 0;
      line.qty = 0;
      line.rate = 0;
      line.unitName = '';
      line.batchId = 0;
      line.barcode = '';
      line.type = 'Addition';
      this.calculateLineAmount(line);
    }
  }

  // ── Bin change — re-trigger barcode load (matches Blazor where bin Change calls OnProductChange) ──
  onBinChange(line: LineItem): void {
    const bin = this.bins.find(b => b.binId === line.binId);
    line.binCode = bin?.code ?? '';
    if (line.productId > 0) {
      this.loadBarcodesAndAutoSelect(line);
    }
  }

  // ── Unit change ──
  onUnitChange(line: LineItem): void {
    const mappings = this.lineUnitMappings.get(line.id) ?? [];
    const mapping = mappings.find((m: any) => m.unitId === line.unitId);
    if (mapping && mapping.baseQty > 0) {
      line.unitConversion = mapping.altQty / mapping.baseQty;
      line.noOfDecimalPlaces = mapping.noOfDecimalPlaces ?? this.noOfDecimalPlaces;
    } else {
      line.unitConversion = 1;
    }
    const opts = this.lineUnitOptions.get(line.id) ?? [];
    const u = opts.find(o => o.value === line.unitId);
    line.unitName = u?.label ?? '';
    this.calculateLineAmount(line);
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
      if (!line.barcodeEntryNo || line.barcodeEntryNo <= 0) {
        this.notify.error(`Row ${i + 1}: Please select a barcode.`);
        return false;
      }
      if (this.master.isAdvancedWarehouse && (!line.binId || line.binId <= 0)) {
        this.notify.error(`Row ${i + 1}: Please select a bin.`);
        return false;
      }
      if (!line.unitId || line.unitId <= 0) {
        this.notify.error(`Row ${i + 1}: Please select a unit.`);
        return false;
      }
      if (line.unitConversion <= 0) {
        this.notify.error(`Row ${i + 1}: Invalid unit conversion.`);
        return false;
      }
    }
    return true;
  }

  // ── Save ──
  save(): void {
    if (!this.validate()) return;

    this.isProcessing = true;
    const validLines = this.lineItems.filter(l => l.productId > 0);

    const payload = {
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
        productId: l.productId,
        unitId: l.unitId,
        batchId: l.batchId,
        qty: l.qty,
        rate: l.rate,
        amount: l.amount,
        type: l.type,
        barcode: l.barcode,
        binId: l.binId || 0,
        baseUnitId: l.baseUnitId,
        unitConversion: l.unitConversion,
        noOfDecimalPlaces: l.noOfDecimalPlaces
      }))
    };

    this.stockAdjustmentService.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isProcessing = false;
        if (res?.success) {
          this.notify.success('Stock Adjustment saved successfully.');
          this.router.navigate(['/app/stock-adjustment/view', res.data]);
        } else {
          this.notify.error(res?.message ?? 'Save failed.');
        }
      },
      error: () => {
        this.isProcessing = false;
        this.notify.error('Failed to save stock adjustment.');
      }
    });
  }

  // ── Helpers ──
  getBarcodeOptions(lineId: number): SelectOption[] {
    return this.lineBarcodeOptions.get(lineId) ?? [];
  }

  getUnitOptions(lineId: number): SelectOption[] {
    return this.lineUnitOptions.get(lineId) ?? [];
  }

  private toISODate(d: Date): string {
    return d.toISOString().slice(0, 10);
  }
}
