import { Component, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import * as XLSX from 'xlsx';

interface ImportRow { [key: string]: string; }

const TEMPLATE_COLUMNS = [
  'Barcode No', 'SKU No', 'IsDefaultBarcode', 'Lot No', 'Serial No',
  'Expiry Date', 'Mfg Date', 'Purchase Order No', 'Vendor No',
  'Unit Price', 'Purchase Price', 'MRP', 'Gate Entry No',
  'Consignment Inv Posting Group', 'Variant Code',
  'Unit of Measure Code', 'Discount', 'Average Cost',
  'Commission Amount', 'Commission Percentage'
];

@Component({
  selector: 'app-import-barcodes',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './import-barcodes.component.html',
  styleUrls: ['./import-barcodes.component.scss']
})
export class ImportBarcodesComponent implements OnDestroy {
  columns: string[] = [];
  rows: ImportRow[] = [];
  errors: string[] = [];
  statusMessage = '';
  isProcessing = false;
  hasData = false;
  invalidColumns = false;

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef, public permissions: PermissionService) {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  downloadTemplate(): void {
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_COLUMNS]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ImportBarcodes');
    XLSX.writeFile(wb, 'ImportBarcodes.xlsx');
  }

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

        if (json.length < 2) { this.notify.warning('Excel file has no data rows'); return; }

        this.columns = (json[0] as string[]).map(c => (c ?? '').toString().trim());

        // Validate columns (matches Blazor ValidateColumns)
        const missing = TEMPLATE_COLUMNS.filter(c => !this.columns.includes(c));
        const extra = this.columns.filter(c => !TEMPLATE_COLUMNS.includes(c));
        if (missing.length) { this.errors.push('Missing Columns: ' + missing.join(', ')); this.invalidColumns = true; }
        if (extra.length) { this.errors.push('Extra Columns: ' + extra.join(', ')); this.invalidColumns = true; }
        if (this.invalidColumns) { this.cdr.detectChanges(); return; }

        for (let i = 1; i < json.length; i++) {
          const rowArr = json[i] as any[];
          if (!rowArr || rowArr.every(c => c === null || c === undefined || c === '')) continue;
          const rowObj: ImportRow = {};
          this.columns.forEach((col, idx) => { rowObj[col] = (rowArr[idx] ?? '').toString().trim(); });
          this.rows.push(rowObj);
        }

        this.hasData = this.rows.length > 0;
      } catch { this.notify.error('Error reading Excel file'); }
      this.cdr.detectChanges();
      input.value = '';
    };
    reader.readAsArrayBuffer(input.files[0]);
  }

  save(): void {
    if (!this.permissions.require('Import Barcode', 'add')) return;
    if (!this.hasData) { this.notify.warning('Please upload excel data'); return; }

    this.isProcessing = true;
    this.errors = [];
    this.statusMessage = '';

    const payload = this.rows.map(r => ({
      barcodeNo: r['Barcode No'] ?? '',
      skuNo: r['SKU No'] ?? '',
      isDefaultBarcode: r['IsDefaultBarcode'] ?? 'false',
      lotNo: r['Lot No'] ?? '',
      serialNo: r['Serial No'] ?? '',
      expiryDate: r['Expiry Date'] ?? '',
      mfgDate: r['Mfg Date'] ?? '',
      purchaseOrderNo: r['Purchase Order No'] ?? '',
      vendorNo: r['Vendor No'] ?? '',
      unitPrice: parseFloat(r['Unit Price']) || 0,
      purchasePrice: parseFloat(r['Purchase Price']) || 0,
      mrp: parseFloat(r['MRP']) || 0,
      gateEntryNo: r['Gate Entry No'] ?? '',
      consignmentInvPostingGroup: r['Consignment Inv Posting Group'] ?? '',
      variantCode: r['Variant Code'] ?? '',
      unitOfMeasureCode: r['Unit of Measure Code'] ?? '',
      discount: parseFloat(r['Discount']) || 0,
      averageCost: parseFloat(r['Average Cost']) || 0,
      commissionAmount: parseFloat(r['Commission Amount']) || 0,
      commissionPercentage: parseFloat(r['Commission Percentage']) || 0
    }));

    this.api.post<any>('/Product/import-barcode', payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        this.errors = res.data?.errors ?? [];
        const saved = res.data?.saved ?? 0;
        if (saved > 0) {
          this.statusMessage = `${saved} barcode(s) imported successfully`;
          this.notify.success(this.statusMessage);
        }
        if (this.errors.length > 0 && saved === 0) this.notify.error('Import failed with errors');
        this.cdr.detectChanges();
      },
      error: () => { this.isProcessing = false; this.cdr.detectChanges(); }
    });
  }

  clear(): void {
    this.rows = []; this.columns = []; this.errors = [];
    this.statusMessage = ''; this.hasData = false; this.invalidColumns = false;
  }
}
