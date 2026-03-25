import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { StockTransferService } from '../../services/stock-transfer.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { AdvanceTaxService } from '@core/services/advance-tax.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';

interface LineItem {
  id: number;
  stockTransferDetailsId: number;
  productId: number;
  productName: string;
  productCode: string;
  batchId: number;
  barcode: string;
  barcodeEntryNo: number;
  fromBinId: number;
  qty: number;
  availableQty: number;
  unitId: number;
  unitName: string;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalPlaces: number;
  taxId: number;
  taxRate: number;
  taxAmount: number;
  rate: number;
  amount: number;
  stock: number;
}

interface DeleteItem {
  stockTransferDetailsId: number;
}

/**
 * Stock Transfer Edit — matches Blazor StockTransferEdit.razor
 *
 * Loads existing stock transfer, allows editing line items,
 * tracks deletions, and calls update API.
 */
@Component({
  selector: 'app-stock-transfer-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './stock-transfer-edit.component.html',
  styleUrls: ['./stock-transfer-edit.component.scss']
})
export class StockTransferEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;
  transferId = 0;

  // ── Master ──
  master: any = {
    stockTransferMasterId: 0,
    stockTransferNo: '',
    serialNo: '',
    voucherTypeId: 0,
    financialYearId: 0,
    date: '',
    warehouseIdFrom: 0,
    warehouseIdTo: 0,
    fromBinId: 0,
    toBinId: 0,
    narration: '',
    total: 0,
    totalTax: 0,
    roundOff: 0,
    grandTotal: 0,
    isAdvanceWarehouseFrom: false,
    isAdvanceWarehouseTo: false,
    isAdvanceTax: false,
    ledgerPostingRequired: false,
    isParentWarehouseApplicable: false,
    fromWarehouseMethod: '',
    status: '',
    fromTaxAreaId: 0,
    fromTaxArea: '',
    fromTaxRegNo: '',
    toTaxAreaId: 0,
    toTaxArea: '',
    toTaxRegNo: ''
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
  taxes: any[] = [];
  taxOptions: SelectOption[] = [];
  fromBins: any[] = [];
  fromBinOptions: SelectOption[] = [];
  toBins: any[] = [];
  toBinOptions: SelectOption[] = [];
  noOfDecimalPlaces = 2;
  currencySymbol = '';
  isRound = true;

  // ── Advance Tax ──
  showTaxDetails = false;
  advanceTaxLedgersSummed: any[] = [];

  get advanceTaxTotal(): number {
    return this.advanceTaxLedgersSummed.reduce((s: number, a: any) => s + (a.taxAmount || 0), 0);
  }
  get advanceTaxRoundOff(): number {
    if (!this.master.isAdvanceTax || this.advanceTaxLedgersSummed.length === 0) return 0;
    const summedTax = this.advanceTaxLedgersSummed.reduce((s: number, a: any) => s + (a.taxAmount || 0), 0);
    return Math.round((this.master.totalTax - summedTax) * 100) / 100;
  }

  // ── Line items ──
  lineItems: LineItem[] = [];
  private lineCounter = 0;
  deleteList: DeleteItem[] = [];

  // ── Per-line options ──
  lineBarcodeOptions: Map<number, SelectOption[]> = new Map();
  lineBarcodeColumns: ColumnDef[] = [
    { field: 'label', header: 'Barcode', width: '140px' },
    { field: 'sublabel', header: 'Qty', width: '60px' }
  ];
  lineUnitOptions: Map<number, SelectOption[]> = new Map();
  lineUnitMappings: Map<number, any[]> = new Map();
  lineFromBinOptions: Map<number, SelectOption[]> = new Map();

  constructor(
    private route: ActivatedRoute,
    private stockTransferService: StockTransferService,
    private advanceTaxService: AdvanceTaxService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.transferId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (this.transferId > 0) {
      this.loadData();
    } else {
      this.notify.error('Invalid stock transfer ID.');
      this.router.navigate(['/app/stock-transfer']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Load existing data — matches Blazor LoadData ──
  private loadData(): void {
    this.stockTransferService.getById(this.transferId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (!res?.success) {
          this.notify.error(res?.message ?? 'Stock transfer not found.');
          this.router.navigate(['/app/stock-transfer']);
          return;
        }

        const d = res.data;
        const m = d.master;
        this.master.stockTransferMasterId = m.stockTransferMasterId ?? 0;
        this.master.stockTransferNo = m.stockTransferNo ?? '';
        this.master.serialNo = m.serialNo ?? '';
        this.master.voucherTypeId = m.voucherTypeId ?? 0;
        this.master.financialYearId = m.financialYearId ?? 0;
        this.master.date = m.date ? this.toISODate(new Date(m.date)) : '';
        this.master.warehouseIdFrom = m.warehouseIdFrom ?? 0;
        this.master.warehouseIdTo = m.warehouseIdTo ?? 0;
        this.master.fromBinId = m.fromBinId ?? 0;
        this.master.toBinId = m.toBinId ?? 0;
        this.master.narration = m.narration ?? '';
        this.master.total = m.total ?? 0;
        this.master.totalTax = m.totalTax ?? 0;
        this.master.roundOff = m.roundOff ?? 0;
        this.master.grandTotal = m.grandTotal ?? 0;
        this.master.fromWarehouseMethod = m.fromWarehouseMethod ?? '';
        this.master.isAdvanceTax = m.isAdvanceTax ?? false;
        this.master.status = m.status ?? '';

        // Map existing details to line items
        const details = d.details ?? [];
        this.lineItems = details.map((det: any) => {
          this.lineCounter++;
          return {
            id: this.lineCounter,
            stockTransferDetailsId: det.stockTransferDetailsId ?? 0,
            productId: det.productId ?? 0,
            productName: det.productName ?? '',
            productCode: det.productCode ?? '',
            batchId: det.batchId ?? 0,
            barcode: '',
            barcodeEntryNo: 0,
            fromBinId: det.binId || 0,
            qty: det.qty ?? 0,
            availableQty: 0,
            unitId: det.unitId ?? 0,
            unitName: det.unitName ?? '',
            baseUnitId: det.baseUnitId || det.unitId || 0,
            unitConversion: 1,
            noOfDecimalPlaces: this.noOfDecimalPlaces,
            taxId: det.taxId ?? 0,
            taxRate: det.taxRate ?? 0,
            taxAmount: det.taxAmount ?? 0,
            rate: det.purchaseRate ?? 0,
            amount: det.amount ?? 0,
            stock: 0
          } as LineItem;
        });

        if (this.lineItems.length === 0) {
          this.addEmptyLine();
        }

        // Load form lookups
        this.loadFormLookups();
      },
      error: () => {
        this.isLoadingPage = false;
        this.notify.error('Failed to load stock transfer.');
        this.router.navigate(['/app/stock-transfer']);
      }
    });
  }

  // ── Load form lookups — matches Blazor LoadData warehouse/tax/product loading ──
  private loadFormLookups(): void {
    this.stockTransferService.getFormLookups(this.master.date || undefined)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.noOfDecimalPlaces = d.noOfDecimalPlaces ?? 2;
          this.currencySymbol = d.currencySymbol ?? '';
          this.isRound = d.isRound !== false;

          this.warehouses = d.warehouses ?? [];
          this.warehouseOptions = this.warehouses.map((w: any) => ({ value: w.warehouseId, label: w.name }));
          this.taxes = d.taxes ?? [];
          this.taxOptions = this.taxes.map((t: any) => ({ value: t.taxId, label: t.taxName }));

          // Set warehouse flags without resetting line items
          if (this.master.warehouseIdFrom > 0) {
            const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseIdFrom);
            this.master.isAdvanceWarehouseFrom = wh && wh.warehouseMethod && wh.warehouseMethod !== 'Basic';
            this.master.isAdvanceTax = wh?.isAdvanceTax ?? this.master.isAdvanceTax;
            this.master.fromWarehouseMethod = wh?.warehouseMethod ?? '';

            // Load products for from warehouse
            this.loadProducts();

            // Load from bins if advanced
            if (this.master.isAdvanceWarehouseFrom) {
              this.stockTransferService.getBinsByWarehouse(this.master.warehouseIdFrom)
                .pipe(takeUntil(this.destroy$)).subscribe({
                  next: (binRes: any) => {
                    this.fromBins = binRes?.data ?? [];
                    this.fromBinOptions = this.fromBins.map((b: any) => ({ value: b.binId, label: b.code }));
                    this.cdr.detectChanges();
                  }
                });
            }
          }

          if (this.master.warehouseIdTo > 0) {
            const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseIdTo);
            this.master.isAdvanceWarehouseTo = wh && wh.warehouseMethod && wh.warehouseMethod !== 'Basic';

            // Load to bins if advanced
            if (this.master.isAdvanceWarehouseTo) {
              this.stockTransferService.getBinsByWarehouse(this.master.warehouseIdTo)
                .pipe(takeUntil(this.destroy$)).subscribe({
                  next: (binRes: any) => {
                    this.toBins = binRes?.data ?? [];
                    this.toBinOptions = this.toBins.map((b: any) => ({ value: b.binId, label: b.code }));
                    this.cdr.detectChanges();
                  }
                });
            }
          }

          // Load barcodes and units for existing line items — matches Blazor editUnit + LoadData loop
          for (const line of this.lineItems) {
            if (line.productId > 0) {
              this.loadBarcodesAndAutoSelect(line);
              this.loadProductUnits(line);
            }
          }

          this.isLoadingPage = false;
          this.cdr.detectChanges();

          // Trigger advance tax calculation after data is loaded (matches Blazor OnAfterRenderAsync delay)
          setTimeout(() => {
            this.calculateAdvanceTax();
          }, 400);
        },
        error: () => {
          this.isLoadingPage = false;
          this.notify.error('Failed to load form data.');
        }
      });
  }

  private loadProducts(): void {
    this.stockTransferService.getProductsByWarehouse(this.master.warehouseIdFrom)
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

  // ── Warehouse From change ──
  onWarehouseFromChange(): void {
    if (!this.master.warehouseIdFrom) return;
    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseIdFrom);
    this.master.isAdvanceWarehouseFrom = wh && wh.warehouseMethod && wh.warehouseMethod !== 'Basic';
    this.master.isAdvanceTax = wh?.isAdvanceTax ?? false;
    this.master.fromWarehouseMethod = wh?.warehouseMethod ?? '';
    this.advanceTaxLedgersSummed = [];

    // Clear line items and delete tracking for warehouse change
    for (const item of this.lineItems) {
      if (item.stockTransferDetailsId > 0) {
        this.deleteList.push({ stockTransferDetailsId: item.stockTransferDetailsId });
      }
    }
    this.lineItems = [];
    this.lineBarcodeOptions.clear();
    this.lineUnitOptions.clear();
    this.lineUnitMappings.clear();
    this.lineFromBinOptions.clear();
    this.addEmptyLine();

    this.stockTransferService.getProductsByWarehouse(this.master.warehouseIdFrom)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.products = res?.success ? (res.data ?? []) : [];
          this.cdr.detectChanges();
        },
        error: () => {
          this.products = [];
          this.notify.error('Failed to load products.');
        }
      });

    if (this.master.isAdvanceWarehouseFrom) {
      this.stockTransferService.getBinsByWarehouse(this.master.warehouseIdFrom)
        .pipe(takeUntil(this.destroy$)).subscribe({
          next: (res: any) => {
            this.fromBins = res?.data ?? [];
            this.fromBinOptions = this.fromBins.map((b: any) => ({ value: b.binId, label: b.code }));
            this.cdr.detectChanges();
          }
        });
    } else {
      this.fromBins = [];
      this.fromBinOptions = [];
    }

    if (this.master.warehouseIdTo > 0) {
      this.onWarehouseToChange();
    }
  }

  // ── Warehouse To change ──
  onWarehouseToChange(): void {
    if (!this.master.warehouseIdTo) return;
    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseIdTo);
    this.master.isAdvanceWarehouseTo = wh && wh.warehouseMethod && wh.warehouseMethod !== 'Basic';

    if (this.master.isAdvanceWarehouseTo) {
      this.stockTransferService.getBinsByWarehouse(this.master.warehouseIdTo)
        .pipe(takeUntil(this.destroy$)).subscribe({
          next: (res: any) => {
            this.toBins = res?.data ?? [];
            this.toBinOptions = this.toBins.map((b: any) => ({ value: b.binId, label: b.code }));
            this.cdr.detectChanges();
          }
        });
    } else {
      this.toBins = [];
      this.toBinOptions = [];
    }

    this.calculateTotal();
    this.calculateAdvanceTax();
  }

  // ── Line item management ──
  addEmptyLine(): void {
    this.lineCounter++;
    this.lineItems.push({
      id: this.lineCounter,
      stockTransferDetailsId: 0,
      productId: 0,
      productName: '',
      productCode: '',
      batchId: 0,
      barcode: '',
      barcodeEntryNo: 0,
      fromBinId: 0,
      qty: 0,
      availableQty: 0,
      unitId: 0,
      unitName: '',
      baseUnitId: 0,
      unitConversion: 1,
      noOfDecimalPlaces: this.noOfDecimalPlaces,
      taxId: 0,
      taxRate: 0,
      taxAmount: 0,
      rate: 0,
      amount: 0,
      stock: 0
    });
  }

  // Matches Blazor DeleteItem — tracks removed items with DB IDs
  removeLine(index: number): void {
    if (this.lineItems.length <= 1) return;
    const item = this.lineItems[index];
    if (item.stockTransferDetailsId > 0) {
      this.deleteList.push({ stockTransferDetailsId: item.stockTransferDetailsId });
    }
    this.lineBarcodeOptions.delete(item.id);
    this.lineUnitOptions.delete(item.id);
    this.lineUnitMappings.delete(item.id);
    this.lineFromBinOptions.delete(item.id);
    this.lineItems.splice(index, 1);
    this.calculateTotal();
    this.calculateAdvanceTax();
  }

  // ── Product change — matches Blazor AddUpdateProduct ──
  onProductChange(line: LineItem): void {
    if (!line.productId) {
      line.productId = 0;
      line.unitId = 0;
      line.qty = 1;
      line.rate = 0;
      line.taxId = 0;
      line.taxRate = 0;
      line.unitName = '';
      line.batchId = 0;
      line.barcode = '';
      this.calculateLineAmount(line);
      this.calculateTotal();
      this.cdr.detectChanges();
      return;
    }
    const product = this.products.find((p: any) => p.productId === line.productId);
    if (!product) return;

    line.productName = product.productName;
    line.productCode = product.productCode;
    line.unitId = product.unitId ?? 0;
    line.unitName = product.unitName ?? '';
    line.baseUnitId = product.baseUnitId || product.unitId || 0;
    line.rate = product.purchaseRate ?? 0;
    line.stock = product.stock ?? 0;
    line.noOfDecimalPlaces = product.noOfDecimalPlaces ?? this.noOfDecimalPlaces;
    line.barcodeEntryNo = 0;
    line.batchId = 0;
    line.barcode = '';
    line.unitConversion = 1;
    line.taxId = product.taxId ?? 0;
    line.qty = 1;
    line.availableQty = 0;

    if (line.taxId > 0) {
      const tax = this.taxes.find((t: any) => t.taxId === line.taxId);
      line.taxRate = tax?.rate ?? 0;
    }

    this.calculateLineAmount(line);
    this.loadBarcodesAndAutoSelect(line);
    this.loadProductUnits(line);
    this.calculateTotal();
    this.calculateAdvanceTax();
    this.cdr.detectChanges();
  }

  private loadBarcodesAndAutoSelect(line: LineItem): void {
    this.stockTransferService.getProductBarcodes(line.productId, this.master.warehouseIdFrom, line.fromBinId)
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

          // If a barcode was already selected, re-match it
          if (line.barcodeEntryNo > 0) {
            const existing = barcodes.find((b: any) => b.entryNo === line.barcodeEntryNo);
            if (existing) {
              line.availableQty = (existing.quantity ?? 0) * line.unitConversion;
              this.cdr.detectChanges();
              return;
            }
          }

          // For existing items loaded from DB, auto-select matching batch
          if (line.batchId > 0 && line.barcodeEntryNo === 0) {
            const match = barcodes.find((b: any) => b.batchId === line.batchId);
            if (match) {
              line.barcodeEntryNo = match.entryNo;
              line.barcode = match.barcodeNo;
              line.availableQty = (match.quantity ?? 0) * line.unitConversion;
              this.cdr.detectChanges();
              return;
            }
          }

          if (barcodes.length === 1) {
            const bc = barcodes[0];
            line.barcodeEntryNo = bc.entryNo;
            if (this.master.isAdvanceWarehouseFrom) {
              if (bc.entryNo > 0 && line.fromBinId > 0) {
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

  private applyBarcodeSelection(line: LineItem, barcode: any): void {
    const product = this.products.find((p: any) => p.productId === line.productId);
    if (!product) return;

    // Don't reset qty/rate for existing items during initial load
    if (line.stockTransferDetailsId === 0) {
      line.qty = 1;
      line.rate = (barcode.unitPrice > 0) ? barcode.unitPrice : (product.purchaseRate ?? 0);
    }
    line.barcode = barcode.barcodeNo;
    line.unitId = line.unitId || product.unitId || 0;
    line.unitName = line.unitName || product.unitName || '';
    line.batchId = barcode.batchId ?? 0;
    line.barcodeEntryNo = barcode.entryNo;
    line.baseUnitId = product.baseUnitId || product.unitId || 0;
    if (line.stockTransferDetailsId === 0) {
      line.unitConversion = 1;
    }
    line.availableQty = (barcode.quantity ?? 0) * line.unitConversion;
    if (line.stockTransferDetailsId === 0) {
      this.calculateLineAmount(line);
    }
  }

  private loadProductUnits(line: LineItem): void {
    this.stockTransferService.getProductUnits(line.productId)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          const d = res?.data ?? {};
          const units = d.units ?? [];
          const mappings = d.mappings ?? [];

          const unitOpts: SelectOption[] = [];
          const baseUnit = units.find((u: any) => u.unitId === (line.baseUnitId || line.unitId));
          if (baseUnit) {
            unitOpts.push({ value: baseUnit.unitId, label: baseUnit.unitName });
            if (!line.baseUnitId) line.baseUnitId = baseUnit.unitId;
          }
          for (const m of mappings) {
            const mBaseUnitId = line.baseUnitId || line.unitId;
            if (m.unitId !== mBaseUnitId) {
              const u = units.find((u: any) => u.unitId === m.unitId);
              if (u) unitOpts.push({ value: u.unitId, label: u.unitName });
            }
          }
          if (unitOpts.length <= 1) {
            for (const u of units) {
              if (!unitOpts.find(o => o.value === u.unitId)) {
                unitOpts.push({ value: u.unitId, label: u.unitName });
              }
            }
          }

          this.lineUnitOptions.set(line.id, unitOpts);
          this.lineUnitMappings.set(line.id, mappings);

          // Apply unit conversion for existing items — matches Blazor editUnit
          if (line.unitId > 0) {
            const mapping = mappings.find((m: any) => m.unitId === line.unitId);
            if (mapping && mapping.baseQty > 0) {
              line.unitConversion = mapping.altQty / mapping.baseQty;
            }
          }

          this.cdr.detectChanges();
        }
      });
  }

  // ── Barcode change — matches Blazor UpdateBatchRate ──
  onBarcodeChange(line: LineItem): void {
    const opts = this.lineBarcodeOptions.get(line.id) ?? [];
    const selected = opts.find(o => o.value === line.barcodeEntryNo);
    if (selected && selected._raw) {
      // For barcode change on existing items, reset like new
      const savedId = line.stockTransferDetailsId;
      line.stockTransferDetailsId = 0;
      this.applyBarcodeSelection(line, selected._raw);
      line.stockTransferDetailsId = savedId;
    } else {
      line.qty = 0;
      line.rate = 0;
      line.batchId = 0;
      line.barcode = '';
      line.availableQty = 0;
      this.calculateLineAmount(line);
    }
    this.calculateAdvanceTax();
  }

  // ── Master From Bin change ──
  onMasterFromBinChange(): void {
    for (const item of this.lineItems) {
      if (item.productId > 0) {
        item.fromBinId = this.master.isAdvanceWarehouseFrom ? this.master.fromBinId : 0;
        this.loadBarcodesAndAutoSelect(item);
      }
    }
  }

  // ── Bin change (per-line from bin) ──
  onFromBinChange(line: LineItem): void {
    if (line.productId > 0) {
      this.loadBarcodesAndAutoSelect(line);
    }
  }

  // ── Unit change — matches Blazor editUnit → SetProductUnitConversion ──
  onUnitChange(line: LineItem): void {
    const mappings = this.lineUnitMappings.get(line.id) ?? [];
    const mapping = mappings.find((m: any) => m.unitId === line.unitId);
    if (mapping && mapping.baseQty > 0) {
      line.unitConversion = mapping.altQty / mapping.baseQty;
    } else {
      line.unitConversion = 1;
    }
    const opts = this.lineUnitOptions.get(line.id) ?? [];
    const u = opts.find(o => o.value === line.unitId);
    line.unitName = u?.label ?? '';
    this.calculateLineAmount(line);
    if (line.productId > 0) {
      this.loadBarcodesAndAutoSelect(line);
    }
  }

  // ── Tax change ──
  onTaxChange(line: LineItem): void {
    const tax = this.taxes.find((t: any) => t.taxId === line.taxId);
    line.taxRate = tax?.rate ?? 0;
    this.calculateLineAmount(line);
    this.calculateAdvanceTax();
  }

  // ── Calculations ──
  calculateLineAmount(line: LineItem): void {
    if (line.productId > 0) {
      if (line.qty <= 0) line.qty = 0;
      line.rate = +(line.rate.toFixed(this.noOfDecimalPlaces));
      line.amount = +((line.rate * line.qty).toFixed(this.noOfDecimalPlaces));
      line.taxAmount = +((line.amount * line.taxRate / 100).toFixed(this.noOfDecimalPlaces));
    } else {
      line.amount = 0;
      line.taxAmount = 0;
    }
    this.calculateTotal();
  }

  onQtyChange(line: LineItem): void {
    this.calculateLineAmount(line);
    this.calculateAdvanceTax();
  }

  onRateChange(line: LineItem): void {
    this.calculateLineAmount(line);
    this.calculateAdvanceTax();
  }

  calculateTotal(): void {
    let decTotal = 0;
    let decTaxAmount = 0;
    for (const item of this.lineItems) {
      if (item.productId > 0) {
        if (item.qty <= 0) item.qty = 0;
        this.calculateLineAmountOnly(item);
        decTotal += item.rate * item.qty;
        decTaxAmount += item.taxAmount;
      }
    }
    this.master.total = +(decTotal.toFixed(this.noOfDecimalPlaces));
    this.master.totalTax = +(decTaxAmount.toFixed(this.noOfDecimalPlaces));
    const grandTotal = +(this.master.total + this.master.totalTax).toFixed(this.noOfDecimalPlaces);

    if (this.isRound) {
      this.master.grandTotal = Math.round(grandTotal);
      this.master.roundOff = +(this.master.grandTotal - grandTotal).toFixed(this.noOfDecimalPlaces);
    } else {
      this.master.roundOff = 0;
      this.master.grandTotal = +grandTotal.toFixed(this.noOfDecimalPlaces);
    }
  }

  private calculateLineAmountOnly(line: LineItem): void {
    if (line.productId > 0) {
      if (line.qty <= 0) line.qty = 0;
      line.amount = +((line.rate * line.qty).toFixed(this.noOfDecimalPlaces));
      line.taxAmount = +((line.amount * line.taxRate / 100).toFixed(this.noOfDecimalPlaces));
    }
  }

  // ── Validation — matches Blazor Save() order ──
  private validate(): boolean {
    const validLines = this.lineItems.filter(l => l.productId > 0);
    if (validLines.length === 0) {
      this.notify.error('Add at least 1 product.');
      return false;
    }

    for (const line of validLines) {
      if (line.qty === 0) {
        this.notify.error(`${line.productName} - Transactions cannot be created with Zero Quantity.`);
        return false;
      }
    }

    if (!this.master.warehouseIdFrom || this.master.warehouseIdFrom <= 0) {
      this.notify.error('Choose Warehouse from.');
      return false;
    }
    if (!this.master.warehouseIdTo || this.master.warehouseIdTo <= 0) {
      this.notify.error('Choose Warehouse to.');
      return false;
    }
    if (this.master.total === 0) {
      this.notify.error('Invalid Total.');
      return false;
    }

    const fromWh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseIdFrom);
    const toWh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseIdTo);

    if (fromWh?.enableTransferLedger && (!fromWh || fromWh.transferShipLedgerId <= 0)) {
      this.notify.error('Define TransferShipLedger at From Warehouse.');
      return false;
    }
    if (fromWh?.enableTransferLedger && (!fromWh || fromWh.transferReceiveLedgerId <= 0)) {
      this.notify.error('Define TransferReceiveLedger at From Warehouse.');
      return false;
    }
    if (!toWh || toWh.dutiesTaxes <= 0) {
      this.notify.error('Define DutiesTaxes at To Warehouse.');
      return false;
    }
    if (!fromWh || fromWh.dutiesTaxes <= 0) {
      this.notify.error('Define DutiesTaxes at From Warehouse.');
      return false;
    }

    if (this.master.isAdvanceWarehouseFrom) {
      if (!this.master.toBinId || this.master.toBinId <= 0) {
        this.notify.error('Choose To Bin.');
        return false;
      }
      for (const line of validLines) {
        if (!line.fromBinId || line.fromBinId <= 0) {
          this.notify.error(`Choose Bin for Product: ${line.productName}`);
          return false;
        }
      }
    }

    for (const line of validLines) {
      if (!line.batchId || line.batchId <= 0) {
        this.notify.error(`Barcode not selected for Product: ${line.productName}`);
        return false;
      }
      if (line.qty > line.availableQty && line.availableQty > 0) {
        this.notify.error(`Qty are more than Available Qty for Product: ${line.productName}`);
        return false;
      }
      if (!line.unitId || line.unitId <= 0) {
        this.notify.error(`Select Unit for: ${line.productName}`);
        return false;
      }
    }

    return true;
  }

  // ── Save — matches Blazor Save() for edit ──
  save(status: string = 'Completed'): void {
    this.master.status = status;
    if (!this.validate()) return;

    this.isProcessing = true;
    const validLines = this.lineItems.filter(l => l.productId > 0);

    const fromWh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseIdFrom);
    const toWh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseIdTo);

    let isParentWarehouseApplicable = false;
    if (fromWh && toWh && fromWh.parentWarehouseId > 0 && toWh.parentWarehouseId > 0) {
      if (fromWh.parentWarehouseId === toWh.parentWarehouseId) {
        isParentWarehouseApplicable = true;
      }
    }
    const ledgerPostingRequired = fromWh?.enableTransferLedger ?? true;

    if (!this.master.isAdvanceWarehouseFrom) {
      this.master.fromBinId = 0;
      this.master.toBinId = 0;
      for (const item of validLines) {
        item.fromBinId = 0;
      }
    }

    const payload: any = {
      stockTransferMasterId: this.master.stockTransferMasterId,
      stockTransferNo: this.master.stockTransferNo,
      serialNo: this.master.serialNo,
      date: this.master.date,
      warehouseIdFrom: this.master.warehouseIdFrom,
      warehouseIdTo: this.master.warehouseIdTo,
      voucherTypeId: this.master.voucherTypeId,
      financialYearId: this.master.financialYearId,
      narration: this.master.narration || '',
      total: this.master.total,
      totalTax: this.master.totalTax,
      roundOff: this.master.roundOff,
      grandTotal: this.master.grandTotal,
      fromBinId: this.master.fromBinId || 0,
      toBinId: this.master.toBinId || 0,
      fromWarehouseMethod: fromWh?.warehouseMethod ?? '',
      ledgerPostingRequired: ledgerPostingRequired,
      isParentWarehouseApplicable: isParentWarehouseApplicable,
      isAdvanceTax: this.master.isAdvanceTax,
      status: this.master.status,
      fromTaxAreaId: this.master.fromTaxAreaId || 0,
      fromTaxArea: this.master.fromTaxArea || '',
      fromTaxRegNo: this.master.fromTaxRegNo || '',
      toTaxAreaId: this.master.toTaxAreaId || 0,
      toTaxArea: this.master.toTaxArea || '',
      toTaxRegNo: this.master.toTaxRegNo || '',
      listOrder: validLines.map(l => ({
        stockTransferDetailsId: l.stockTransferDetailsId || 0,
        productId: l.productId,
        unitId: l.unitId,
        batchId: l.batchId,
        fromBinId: l.fromBinId || 0,
        qty: l.qty,
        rate: l.rate,
        amount: l.amount,
        taxId: l.taxId || 0,
        taxRate: l.taxRate || 0,
        taxAmount: l.taxAmount || 0,
        baseUnitId: l.baseUnitId,
        unitConversion: l.unitConversion,
        noOfDecimalPlaces: l.noOfDecimalPlaces,
        taxCalculateMasterHeaderId: (l as any).taxCalculateMasterHeaderId || 0,
        taxCalculateMasterHeaderDetails: (l as any).taxCalculateMasterHeaderDetails || null
      })),
      listDelete: this.deleteList.map(d => ({
        stockTransferDetailsId: d.stockTransferDetailsId
      }))
    };

    this.stockTransferService.update(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isProcessing = false;
        if (res?.success) {
          this.notify.success('Stock Transfer updated successfully.');
          this.router.navigate(['/app/stock-transfer/view', this.master.stockTransferMasterId]);
        } else {
          this.notify.error(res?.message || 'Update failed.');
        }
      },
      error: (err: any) => {
        this.isProcessing = false;
        const serverMsg = err?.error?.message || err?.message || '';
        this.notify.error(serverMsg || 'Failed to update stock transfer.');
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

  // ── Advance Tax Calculation — matches Blazor CheckAdvanceTax + CalculateAdvanceTax ──
  calculateAdvanceTax(): void {
    this.advanceTaxService.checkAndApplyTransfer(
      this.master.isAdvanceTax,
      {
        warehouseIdFrom: this.master.warehouseIdFrom,
        warehouseIdTo: this.master.warehouseIdTo,
        date: this.master.date
      },
      this.lineItems,
      this.destroy$,
      (result) => {
        if (result.advanceTaxLedgers && result.advanceTaxLedgers.length > 0) {
          this.advanceTaxLedgersSummed = result.advanceTaxLedgers;
        } else {
          this.advanceTaxLedgersSummed = this.computeLocalAdvanceTax();
        }
        if (result.applied) {
          this.master.fromTaxAreaId = result.fromTaxAreaId || 0;
          this.master.fromTaxArea = result.fromTaxArea || '';
          this.master.fromTaxRegNo = result.fromTaxRegNo || '';
          this.master.toTaxAreaId = result.toTaxAreaId || 0;
          this.master.toTaxArea = result.toTaxArea || '';
          this.master.toTaxRegNo = result.toTaxRegNo || '';
        }
        this.calculateTotal();
        this.cdr.detectChanges();
      }
    );
  }

  private computeLocalAdvanceTax(): any[] {
    if (!this.master.isAdvanceTax) return [];
    const allLedgers: any[] = [];
    for (const item of this.lineItems) {
      if (item.productId > 0 && (item as any).taxCalculateMasterHeaderDetails?.taxCalculateMasterLines) {
        const headerDetails = (item as any).taxCalculateMasterHeaderDetails;
        for (const line of headerDetails.taxCalculateMasterLines) {
          const productTax = Math.round((item.amount * (line.taxPercentage ?? 0)) / 100 * 100) / 100;
          allLedgers.push({
            taxType: headerDetails.taxType ?? '',
            taxComponent: line.taxComponentType ?? '',
            taxPercent: line.taxPercentage ?? 0,
            taxAmount: productTax,
            taxDutiesLedgerId: line.taxLedgerId ?? 0,
            advanceTaxLedgerID: line.taxLedgerId ?? 0,
            ledgerName: ''
          });
        }
      }
    }
    const grouped = new Map<string, any>();
    for (const l of allLedgers) {
      const key = `${l.taxType}||${l.taxComponent}`;
      if (grouped.has(key)) {
        const existing = grouped.get(key);
        existing.taxAmount += l.taxAmount;
      } else {
        grouped.set(key, { ...l });
      }
    }
    return Array.from(grouped.values());
  }

  // ── Advance Tax Toggle ──
  toggleTaxDetails(): void {
    this.showTaxDetails = !this.showTaxDetails;
  }

  closeTaxDetails(): void {
    this.showTaxDetails = false;
  }

  private toISODate(d: Date): string {
    return d.toISOString().slice(0, 10);
  }
}
