import { Component, OnInit, OnDestroy, ChangeDetectorRef, AfterViewChecked, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ProductService } from '../../services/product.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';

declare var JsBarcode: any;

interface BarcodeProduct {
  productId: number;
  productName: string;
  skuNo: string;
  barcode: string;
  salesRate: number;
  barcodes: { barcodeNo: string; quantity: number; unitPrice: number }[];
}

interface TodoItem {
  id: number;
  productId: number;
  productName: string;
  barcode: string;
  qty: number;
  salesRate: number;
}

interface LookupWarehouse { warehouseId: number; name: string; }

@Component({
  selector: 'app-print-barcode',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './print-barcode.component.html',
  styleUrls: ['./print-barcode.component.scss']
})
export class PrintBarcodeComponent implements OnInit, OnDestroy, AfterViewChecked {
  private destroy$ = new Subject<void>();
  private needsBarcodeRender = false;

  isLoading = false;
  warehouses: LookupWarehouse[] = [];
  selectedWarehouseId = 0;
  products: BarcodeProduct[] = [];
  selectedProductId: number | null = null;
  barcodeOptions: { barcodeNo: string; quantity: number; unitPrice: number }[] = [];
  selectedBarcodeNo: string | null = null;
  todoList: TodoItem[] = [];
  isProduct = true;
  isRate = true;
  private nextId = 1;

  warehouseColumns: ColumnDef[] = [
    { field: 'warehouseId', header: 'Warehouse Id', width: '140px' },
    { field: 'name', header: 'Name' }
  ];
  productColumns: ColumnDef[] = [
    { field: 'skuNo', header: 'SKU No', width: '160px' },
    { field: 'productName', header: 'Product Name' }
  ];
  barcodeColumns: ColumnDef[] = [
    { field: 'barcodeNo', header: 'Barcode No', width: '160px' },
    { field: 'quantity', header: 'Quantity' }
  ];

  constructor(
    private productService: ProductService,
    private notification: NotificationService,
    private cdr: ChangeDetectorRef,
    private elRef: ElementRef
  ) {}

  ngOnInit(): void {
    this.loadLookups();
  }

  ngAfterViewChecked(): void {
    if (this.needsBarcodeRender) {
      this.renderBarcodes();
      this.needsBarcodeRender = false;
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadLookups(): void {
    this.isLoading = true;
    this.productService.getBarcodeLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const resp = res?.data ?? res;
          if (resp?.success && resp.data) {
            this.warehouses = resp.data.warehouses ?? [];
            this.selectedWarehouseId = resp.data.defaultWarehouseId ?? 0;
            this.products = (resp.data.products ?? []).map((p: any) => ({
              productId: p.productId,
              productName: p.productName,
              skuNo: p.skuNo ?? '',
              barcode: p.barcode ?? '',
              salesRate: p.salesRate ?? 0,
              barcodes: p.barcodes ?? []
            }));
          }
          this.isLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.notification.error('Failed to load lookups');
          this.isLoading = false;
          this.cdr.markForCheck();
        }
      });
  }

  onWarehouseChange(value: any): void {
    this.products = [];
    this.barcodeOptions = [];
    this.selectedProductId = null;
    this.selectedBarcodeNo = null;

    if (!value) return;
    this.isLoading = true;
    this.productService.getBarcodeProducts(value)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const resp = res?.data ?? res;
          if (resp?.success && resp.data) {
            this.products = (resp.data ?? []).map((p: any) => ({
              productId: p.productId,
              productName: p.productName,
              skuNo: p.skuNo ?? '',
              barcode: p.barcode ?? '',
              salesRate: p.salesRate ?? 0,
              barcodes: p.barcodes ?? []
            }));
          }
          this.isLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.notification.error('Failed to load products');
          this.isLoading = false;
          this.cdr.markForCheck();
        }
      });
  }

  onProductChange(value: any): void {
    this.barcodeOptions = [];
    this.selectedBarcodeNo = null;

    if (!value) return;
    const product = this.products.find(p => p.productId === value);
    if (product) {
      this.barcodeOptions = product.barcodes ?? [];
    }
    this.cdr.markForCheck();
  }

  onBarcodeChange(value: any): void {
    if (!value) return;

    let matchedProduct: BarcodeProduct | undefined;
    let barcodeUnitPrice = 0;

    for (const prod of this.products) {
      const found = prod.barcodes?.find(b => b.barcodeNo === value);
      if (found) {
        matchedProduct = prod;
        if (found.unitPrice > 0) {
          barcodeUnitPrice = found.unitPrice;
        }
        break;
      }
    }

    if (!matchedProduct) return;

    const alreadyAdded = this.todoList.find(t => t.productId === matchedProduct!.productId);
    if (alreadyAdded) {
      this.notification.error('This product is already added');
      return;
    }

    const salesRate = barcodeUnitPrice > 0 ? barcodeUnitPrice : matchedProduct.salesRate;

    this.todoList.push({
      id: this.nextId++,
      productId: matchedProduct.productId,
      productName: matchedProduct.productName,
      barcode: value,
      qty: 1,
      salesRate
    });

    this.needsBarcodeRender = true;
    this.cdr.markForCheck();
  }

  onQtyChange(item: TodoItem): void {
    this.needsBarcodeRender = true;
    this.cdr.markForCheck();
  }

  deleteItem(id: number): void {
    this.todoList = this.todoList.filter(t => t.id !== id);
    this.needsBarcodeRender = true;
    this.cdr.markForCheck();
  }

  onToggleProduct(): void {
    this.isProduct = !this.isProduct;
    this.cdr.markForCheck();
  }

  onToggleRate(): void {
    this.isRate = !this.isRate;
    this.cdr.markForCheck();
  }

  onPrint(): void {
    const printContent = this.elRef.nativeElement.querySelector('#printable-form');
    if (!printContent) return;

    const printWindow = window.open('', '_blank', 'width=800,height=600');
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head>
          <title>Print Barcode</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; }
            .barcode-grid { display: flex; flex-wrap: wrap; gap: 20px; }
            .barcode-item { text-align: center; margin-top: 20px; }
            .barcode-product-name { font-size: 14px; margin-bottom: 4px; }
            .barcode-rate { font-size: 13px; margin-top: 2px; }
            svg { display: block; margin: 0 auto; }
          </style>
        </head>
        <body>${printContent.innerHTML}</body>
      </html>
    `);
    printWindow.document.close();

    // re-render barcodes in the print window
    const svgs = printWindow.document.querySelectorAll('.jsbarcode-render');
    svgs.forEach((svg: any) => {
      const barcodeVal = svg.getAttribute('data-barcode');
      if (barcodeVal && typeof JsBarcode !== 'undefined') {
        try {
          JsBarcode(svg, barcodeVal, { format: 'CODE128', width: 2, height: 80, displayValue: true, fontSize: 13 });
        } catch { /* ignore invalid */ }
      }
    });

    setTimeout(() => {
      printWindow.focus();
      printWindow.print();
      printWindow.close();
    }, 400);
  }

  /** Render all barcode SVGs using JsBarcode */
  private renderBarcodes(): void {
    if (typeof JsBarcode === 'undefined') return;
    const container = this.elRef.nativeElement;
    const svgs = container.querySelectorAll('.jsbarcode-render');
    svgs.forEach((svg: any) => {
      const barcodeVal = svg.getAttribute('data-barcode');
      if (barcodeVal) {
        try {
          JsBarcode(svg, barcodeVal, { format: 'CODE128', width: 2, height: 80, displayValue: true, fontSize: 13 });
        } catch { /* ignore invalid barcode values */ }
      }
    });
  }

  /** Generate array for *ngFor qty repeat */
  qtyArray(qty: number): number[] {
    const count = Math.max(0, Math.floor(qty));
    return Array.from({ length: count }, (_, i) => i);
  }
}
