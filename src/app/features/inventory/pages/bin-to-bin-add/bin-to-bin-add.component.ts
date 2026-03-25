import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { BinToBinService } from '../../services/bin-to-bin.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';

interface LineItem {
  id: number;
  productId: number;
  productName: string;
  skuNo: string;
  batchId: number;
  barcode: string;
  totalQty: number;
  qty: number;
  unitId: number;
  unitName: string;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalPlaces: number;
  productBarcodes: { batchId: number; barcodeNo: string; quantity: number }[];
}

/**
 * Bin To Bin Add — matches Blazor BinToBinAdd.razor
 *
 * Form: VoucherNo(readonly), Date, Narration, Warehouse, FromBin, ToBin
 * Product lines: Product(searchable), Barcode(dropdown), Total Qty, Qty, Unit, Remove
 * Validations: warehouse required (non-Basic method), from/to bin required and different,
 *   at least 1 product with qty, barcode selected, qty <= totalQty, unit selected, zone mapping check
 */
@Component({
  selector: 'app-bin-to-bin-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './bin-to-bin-add.component.html',
  styleUrls: ['./bin-to-bin-add.component.scss']
})
export class BinToBinAddComponent implements OnInit, OnDestroy {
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
    warehouseMethod: '',
    fromBinId: 0,
    fromBin: '',
    toBinId: 0,
    toBin: '',
    narration: ''
  };

  // ── Lookups ──
  warehouses: any[] = [];
  warehouseOptions: SelectOption[] = [];
  units: any[] = [];
  unitOptions: SelectOption[] = [];
  noOfDecimalPlaces = 2;

  // ── Bins ──
  fromBinOptions: SelectOption[] = [];
  toBinOptions: SelectOption[] = [];

  // ── Products (loaded when FromBin changes) ──
  allProducts: any[] = [];
  productOptions: SelectOption[] = [];
  productColumns: ColumnDef[] = [
    { field: 'skuNo', header: 'SKU', width: '80px' },
    { field: 'label', header: 'Product', width: '150px' }
  ];

  // ── Per-line barcode options ──
  lineBarcodeOptions: Map<number, SelectOption[]> = new Map();
  lineBarcodeColumns: ColumnDef[] = [
    { field: 'label', header: 'Barcode', width: '140px' },
    { field: 'sublabel', header: 'Qty', width: '60px' }
  ];

  // ── Line items ──
  lineItems: LineItem[] = [];
  private lineCounter = 0;

  constructor(
    private svc: BinToBinService,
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
    this.svc.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          const d = res.data;
          this.master.voucherNo = d.voucherNo ?? '';
          this.master.serialNo = d.serialNo ?? '';
          this.master.voucherTypeId = d.voucherTypeId ?? 0;
          this.master.financialYearId = d.financialYearId ?? 0;
          this.noOfDecimalPlaces = d.noOfDecimalPlaces ?? 2;

          this.warehouses = d.warehouses ?? [];
          this.warehouseOptions = this.warehouses.map((w: any) => ({
            value: w.warehouseId,
            label: w.name
          }));

          this.units = d.units ?? [];
          this.unitOptions = this.units.map((u: any) => ({
            value: u.unitId,
            label: u.unitName
          }));

          // Default warehouse
          const defaultWhId = d.defaultWarehouseId ?? 0;
          if (defaultWhId > 0) {
            this.master.warehouseId = defaultWhId;
            this.setWarehouseMethod();
            this.onWarehouseChange();
          }

          // Default date
          this.master.date = new Date().toISOString().substring(0, 10);
        } else {
          this.notify.error(res?.message ?? 'Failed to load form data.');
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
    this.master.fromBinId = 0;
    this.master.fromBin = '';
    this.master.toBinId = 0;
    this.master.toBin = '';
    this.fromBinOptions = [];
    this.toBinOptions = [];
    this.allProducts = [];
    this.productOptions = [];
    this.lineItems = [];
    this.lineCounter = 0;
    this.lineBarcodeOptions.clear();

    this.setWarehouseMethod();

    if (!this.master.warehouseMethod || this.master.warehouseMethod === 'Basic') {
      this.notify.error("Warehouse Method Cannot be 'Basic or Empty'");
      this.cdr.detectChanges();
      return;
    }

    if (this.master.warehouseId > 0) {
      // Load from bins (bins with stock)
      this.svc.getBinsFromWarehouseEntry(this.master.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res?.success) {
            const bins = res.data ?? [];
            this.fromBinOptions = bins.map((b: any) => ({ value: b.binId, label: b.code }));
          }
          this.cdr.detectChanges();
        }
      });

      // Load to bins (all bins)
      this.svc.getBinsByWarehouse(this.master.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res?.success) {
            const bins = res.data ?? [];
            this.toBinOptions = bins.map((b: any) => ({ value: b.binId, label: b.code }));
          }
          this.cdr.detectChanges();
        }
      });
    }
  }

  private setWarehouseMethod(): void {
    const wh = this.warehouses.find(w => w.warehouseId === this.master.warehouseId);
    this.master.warehouseMethod = wh?.warehouseMethod ?? '';
  }

  // ── From Bin change ──
  onFromBinChange(): void {
    this.lineItems = [];
    this.lineCounter = 0;
    this.allProducts = [];
    this.productOptions = [];
    this.lineBarcodeOptions.clear();

    if (this.master.fromBinId <= 0) return;

    // Set fromBin label
    const bin = this.fromBinOptions.find(b => b.value === this.master.fromBinId);
    this.master.fromBin = bin?.label ?? '';

    // Load products by bin
    this.svc.getProductsByBin(this.master.fromBinId, this.master.warehouseId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res?.success) {
            const rawProducts = res.data ?? [];

            // Group by productId+unitId like Blazor
            const grouped = new Map<string, any>();
            for (const p of rawProducts) {
              const key = `${p.productId}_${p.unitId}`;
              if (!grouped.has(key)) {
                grouped.set(key, {
                  productId: p.productId,
                  productName: p.productName,
                  skuNo: p.skuNo ?? '',
                  unitName: p.unitName ?? '',
                  unitId: p.unitId ?? 0,
                  barcodes: []
                });
              }
              grouped.get(key).barcodes.push({
                batchId: p.batchId ?? 0,
                barcodeNo: p.barcode ?? '',
                quantity: p.qty ?? 0
              });
            }

            this.allProducts = Array.from(grouped.values());
            this.productOptions = this.allProducts.map((p: any) => ({
              value: p.productId,
              label: p.productName,
              sublabel: p.skuNo
            }));

            // Auto-add first row if empty
            if (this.lineItems.length === 0) {
              this.addItem();
            }
          }
          this.cdr.detectChanges();
        }
      });

    // Check zone mapping
    this.checkZoneMapping();
  }

  // ── To Bin change ──
  onToBinChange(): void {
    const bin = this.toBinOptions.find(b => b.value === this.master.toBinId);
    this.master.toBin = bin?.label ?? '';
    this.checkZoneMapping();
  }

  private checkZoneMapping(): void {
    if (this.master.fromBinId > 0 && this.master.toBinId > 0) {
      this.svc.checkZoneMapping(this.master.fromBinId, this.master.toBinId, this.master.warehouseId)
        .pipe(takeUntil(this.destroy$)).subscribe({
          next: (res: any) => {
            if (res?.success && res.data) {
              if (!res.data.isMapped) {
                this.notify.error(res.data.message || 'Zone mapping check failed.');
              }
            }
          }
        });
    }
  }

  // ── Date change ──
  onDateChange(): void {
    if (!this.master.date) return;
    this.svc.getVoucherNumber(this.master.date).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          const d = res.data;
          this.master.voucherNo = d.voucherNo ?? this.master.voucherNo;
          this.master.serialNo = d.serialNo ?? this.master.serialNo;
          this.master.voucherTypeId = d.voucherTypeId ?? this.master.voucherTypeId;
          this.cdr.detectChanges();
        }
      }
    });
  }

  // ── Line items ──
  addItem(): void {
    // Validate last row has product selected
    if (this.lineItems.length > 0) {
      const hasEmpty = this.lineItems.some(l => l.productId <= 0);
      if (hasEmpty) {
        this.notify.error('Product not selected in some rows, cannot add new row.');
        return;
      }
    }

    this.lineCounter++;
    this.lineItems.push({
      id: this.lineCounter,
      productId: 0,
      productName: '',
      skuNo: '',
      batchId: 0,
      barcode: '',
      totalQty: 0,
      qty: 0,
      unitId: 0,
      unitName: '',
      baseUnitId: 0,
      unitConversion: 1,
      noOfDecimalPlaces: this.noOfDecimalPlaces,
      productBarcodes: []
    });
    this.cdr.detectChanges();
  }

  removeItem(id: number): void {
    this.lineItems = this.lineItems.filter(l => l.id !== id);
    this.lineBarcodeOptions.delete(id);
    this.cdr.detectChanges();
  }

  // ── Product change ──
  onProductChange(line: LineItem): void {
    const product = this.allProducts.find(p => p.productId === line.productId);
    if (product) {
      line.productName = product.productName;
      line.skuNo = product.skuNo;
      line.unitName = product.unitName;
      line.unitId = product.unitId;
      line.productBarcodes = product.barcodes ?? [];

      // Build barcode options for this line
      this.lineBarcodeOptions.set(line.id, line.productBarcodes.map((b: any) => ({
        value: b.batchId,
        label: b.barcodeNo,
        sublabel: String(b.quantity ?? 0)
      })));

      // Auto-select if only one barcode
      if (line.productBarcodes.length === 1) {
        const bc = line.productBarcodes[0];
        const isDup = this.lineItems.some(l =>
          l.id !== line.id && l.productId === line.productId && l.batchId === bc.batchId
        );
        if (!isDup) {
          line.batchId = bc.batchId;
          this.loadUnitConversion(line).then(() => {
            this.onBatchChange(line);
          });
          return;
        }
      }

      // Reset batch
      line.batchId = 0;
      line.barcode = '';
      line.totalQty = 0;
      line.qty = 0;
    } else {
      line.productName = '';
      line.unitName = '';
      line.unitId = 0;
      line.productBarcodes = [];
      line.batchId = 0;
      line.barcode = '';
      line.totalQty = 0;
      line.qty = 0;
      this.lineBarcodeOptions.delete(line.id);
    }
    this.cdr.detectChanges();
  }

  // ── Batch/barcode change ──
  onBatchChange(line: LineItem): void {
    // Duplicate check
    const isDup = this.lineItems.some(l =>
      l.id !== line.id && l.productId === line.productId && l.batchId === line.batchId
    );
    if (isDup) {
      line.batchId = 0;
      line.barcode = '';
      line.totalQty = 0;
      line.qty = 0;
      this.notify.error('This product with same barcode already added.');
      this.cdr.detectChanges();
      return;
    }

    const batch = line.productBarcodes.find(b => b.batchId === line.batchId);
    if (batch) {
      line.barcode = batch.barcodeNo;
      line.totalQty = this.roundToZero((batch.quantity ?? 0) * line.unitConversion, line.noOfDecimalPlaces);
    } else {
      line.barcode = '';
      line.totalQty = 0;
    }
    this.cdr.detectChanges();
  }

  getBarcodeOptions(lineId: number): SelectOption[] {
    return this.lineBarcodeOptions.get(lineId) ?? [];
  }

  // ── Unit change ──
  onUnitChange(line: LineItem): void {
    this.loadUnitConversion(line).then(() => {
      this.onBatchChange(line);
    });
  }

  private async loadUnitConversion(line: LineItem): Promise<void> {
    if (line.productId <= 0 || line.unitId <= 0) return;
    return new Promise<void>((resolve) => {
      this.svc.getProductUnitConversion(line.productId, line.unitId)
        .pipe(takeUntil(this.destroy$)).subscribe({
          next: (res: any) => {
            if (res?.success && res.data) {
              line.baseUnitId = res.data.baseUnitId ?? 0;
              line.unitConversion = res.data.conversion > 0 ? res.data.conversion : 1;
              line.noOfDecimalPlaces = res.data.noOfDecimalPlaces ?? this.noOfDecimalPlaces;
            }
            resolve();
          },
          error: () => resolve()
        });
    });
  }

  // ── Save ──
  save(): void {
    if (this.isProcessing) return;

    // Validations — matches Blazor exactly
    if (this.master.warehouseId <= 0) {
      this.notify.error('Select Warehouse');
      return;
    }

    if (!this.master.warehouseMethod || this.master.warehouseMethod === 'Basic') {
      this.notify.error("Warehouse Method Cannot be 'Basic or Empty'");
      return;
    }

    if (this.master.fromBinId <= 0) {
      this.notify.error('Select From Bin');
      return;
    }

    if (this.master.toBinId <= 0) {
      this.notify.error('Select To Bin');
      return;
    }

    if (this.master.fromBinId === this.master.toBinId) {
      this.notify.error('From Bin cannot be same as To Bin');
      return;
    }

    if (!this.lineItems.length) {
      this.notify.error('Add at least one product');
      return;
    }

    const validItems = this.lineItems.filter(l => l.qty > 0);
    if (!validItems.length) {
      this.notify.error('Input valid Qty in at least one row');
      return;
    }

    // Per-line validations
    for (const item of validItems) {
      if (item.productId <= 0) {
        this.notify.error(`Select valid Product at Sr No.: ${item.id}`);
        return;
      }
      if (!item.barcode || item.batchId <= 0) {
        this.notify.error(`Select Barcode at Sr No.: ${item.id}`);
        return;
      }
      if (item.qty > item.totalQty) {
        this.notify.error(`Input Qty is Greater Than Total Quantity at Sr No.: ${item.id}`);
        return;
      }
      if (item.unitId <= 0) {
        this.notify.error(`Select Unit at Sr No.: ${item.id}`);
        return;
      }
    }

    this.isProcessing = true;

    // Check zone mapping before save
    if (this.master.fromBinId > 0 && this.master.toBinId > 0) {
      this.svc.checkZoneMapping(this.master.fromBinId, this.master.toBinId, this.master.warehouseId)
        .pipe(takeUntil(this.destroy$)).subscribe({
          next: (res: any) => {
            if (res?.success && res.data && !res.data.isMapped) {
              this.notify.error(res.data.message || 'Zone mapping check failed.');
              this.isProcessing = false;
              this.cdr.detectChanges();
              return;
            }
            this.doSave(validItems);
          },
          error: () => {
            this.isProcessing = false;
            this.notify.error('Zone mapping check failed.');
          }
        });
    } else {
      this.doSave(validItems);
    }
  }

  private doSave(validItems: LineItem[]): void {
    const payload: any = {
      voucherNo: this.master.voucherNo,
      serialNo: this.master.serialNo,
      voucherTypeId: this.master.voucherTypeId,
      financialYearId: this.master.financialYearId,
      date: this.master.date,
      warehouseId: this.master.warehouseId,
      warehouseMethod: this.master.warehouseMethod,
      fromBinId: this.master.fromBinId,
      fromBin: this.master.fromBin,
      toBinId: this.master.toBinId,
      toBin: this.master.toBin,
      narration: this.master.narration ?? '',
      binToBinDetailsList: validItems.map(item => ({
        warehouseId: this.master.warehouseId,
        productId: item.productId,
        barCode: item.barcode,
        batchId: item.batchId,
        unitId: item.unitId,
        quantity: item.qty,
        baseUnitId: item.baseUnitId,
        unitConversion: item.unitConversion,
        noOfDecimalPlaces: item.noOfDecimalPlaces
      }))
    };

    this.svc.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isProcessing = false;
        if (res?.success && res.data > 0) {
          this.notify.success('Transfer saved successfully');
          this.router.navigate(['/app/bintobin/view', res.data]);
        } else {
          this.notify.error(res?.message ?? 'An Error Occurred');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isProcessing = false;
        this.notify.error('An Error Occurred');
        this.cdr.detectChanges();
      }
    });
  }

  private roundToZero(value: number, decimals: number): number {
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }
}
