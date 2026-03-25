import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import * as XLSX from 'xlsx';

interface ImportRow {
  [key: string]: string;
}

const TEMPLATE_COLUMNS = [
  'ProductName', 'SkuNo', 'BarCode', 'PurchaseRate', 'SalesRate',
  'Unit', 'Category', 'Brand', 'Warehouse', 'Tax',
  'AutoAssembly', 'ApplicableOn', 'Priority',
  'IsPriceInclusiveTax', 'IsMembershipDiscount', 'MRP'
];

@Component({
  selector: 'app-import-products',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './import-products.component.html',
  styleUrls: ['./import-products.component.scss']
})
export class ImportProductsComponent implements OnInit, OnDestroy {
  columns: string[] = [];
  rows: ImportRow[] = [];
  errors: string[] = [];
  statusMessage = '';
  isProcessing = false;
  hasData = false;

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, public permissions: PermissionService) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  /** Download Excel template — matches Blazor GenerateExcel */
  downloadTemplate(): void {
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_COLUMNS]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
    XLSX.writeFile(wb, 'ImportProduct.xlsx');
  }

  /** Upload and parse Excel — matches Blazor ImportExcelFile */
  onExcelUpload(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;

    this.clear();
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const json: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });

        if (json.length < 2) {
          this.notify.warning('Excel file has no data rows');
          return;
        }

        // First row = headers
        this.columns = (json[0] as string[]).map(c => (c ?? '').toString().trim());

        // Data rows
        this.rows = [];
        for (let i = 1; i < json.length; i++) {
          const rowArr = json[i] as any[];
          if (!rowArr || rowArr.every(c => c === null || c === undefined || c === '')) continue;
          const rowObj: ImportRow = {};
          this.columns.forEach((col, idx) => {
            rowObj[col] = (rowArr[idx] ?? '').toString().trim();
          });
          this.rows.push(rowObj);
        }

        this.hasData = this.rows.length > 0;
        this.cdr.detectChanges();
      } catch {
        this.notify.error('Error reading Excel file');
      }
      input.value = '';
    };
    reader.readAsArrayBuffer(input.files[0]);
  }

  /** Save — matches Blazor Save() with all validations server-side */
  save(): void {
    if (!this.permissions.require('Import Product', 'add')) return;
    if (!this.hasData) {
      this.notify.warning('Please upload excel data');
      return;
    }

    this.isProcessing = true;
    this.errors = [];
    this.statusMessage = '';

    const payload = this.rows.map(r => ({
      productName: r['ProductName'] ?? '',
      skuNo: r['SkuNo'] ?? '',
      barCode: r['BarCode'] ?? '',
      purchaseRate: parseFloat(r['PurchaseRate']) || 0,
      salesRate: parseFloat(r['SalesRate']) || 0,
      mrp: parseFloat(r['MRP']) || 0,
      unit: r['Unit'] ?? '',
      category: r['Category'] ?? '',
      brand: r['Brand'] ?? '',
      warehouse: r['Warehouse'] ?? '',
      tax: r['Tax'] ?? '',
      autoAssembly: r['AutoAssembly'] ?? 'False',
      applicableOn: r['ApplicableOn'] ?? 'Rate',
      priority: parseInt(r['Priority']) || 0,
      isPriceInclusiveTax: parseInt(r['IsPriceInclusiveTax']) || 0,
      isMembershipDiscount: parseInt(r['IsMembershipDiscount']) || 0
    }));

    this.api.post<any>('/Product/import', payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        this.errors = res.data?.errors ?? [];
        const saved = res.data?.saved ?? 0;
        if (saved > 0) {
          this.statusMessage = `${saved} product(s) imported successfully`;
          this.notify.success(this.statusMessage);
        }
        if (this.errors.length > 0 && saved === 0) {
          this.notify.error('Import failed with errors');
        }
        this.cdr.detectChanges();
      },
      error: () => { this.isProcessing = false; this.cdr.detectChanges(); }
    });
  }

  clear(): void {
    this.rows = [];
    this.columns = [];
    this.errors = [];
    this.statusMessage = '';
    this.hasData = false;
  }
}
