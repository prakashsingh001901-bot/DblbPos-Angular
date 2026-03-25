import { Component, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import * as XLSX from 'xlsx';

interface ImportRow { [key: string]: string; }

interface MappingItem {
  option: string;
  productId: number;
  relatedProductId: number;
  qty: number;
  specialPrice: number;
  foc: boolean;
  sequenceNo: number;
  description?: string;
  operationType?: string;
}

const TEMPLATE_COLUMNS = [
  'Type', 'ProductId', 'ChildProductId', 'Qty', 'SpecialPrice',
  'FOC', 'SequenceNo', 'AttributeValue', 'OperationType'
];

@Component({
  selector: 'app-product-option-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './product-option-mapping.component.html',
  styleUrls: ['./product-option-mapping.component.scss']
})
export class ProductOptionMappingComponent implements OnDestroy {
  columns: string[] = [];
  rows: ImportRow[] = [];
  errors: string[] = [];
  statusMessage = '';
  isProcessing = false;
  isDownloading = false;
  hasData = false;

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService, private notify: NotificationService, private cdr: ChangeDetectorRef) {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  /** Download blank template */
  downloadTemplate(): void {
    const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_COLUMNS]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ProductOptionMapping');
    XLSX.writeFile(wb, 'ProductOptionMapping.xlsx');
  }

  /** Download all existing mappings */
  downloadAllMappings(): void {
    this.isDownloading = true;
    this.api.get<any>('/Product/option-mapping/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const mappings: MappingItem[] = res.data ?? [];
        const dataRows = mappings.map(m => [
          m.option,
          m.productId,
          m.relatedProductId,
          Math.round(m.qty),
          m.specialPrice,
          m.foc ? 1 : 0,
          m.sequenceNo,
          m.option === 'Customer Information' ? (m.description ?? '') : '',
          'Add'
        ]);
        const ws = XLSX.utils.aoa_to_sheet([TEMPLATE_COLUMNS, ...dataRows]);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, 'ProductOptionMapping');
        XLSX.writeFile(wb, 'ProductOptionMapping.xlsx');
        this.isDownloading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.isDownloading = false; this.cdr.detectChanges(); }
    });
  }

  /** Upload Excel */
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

  /** Save mappings */
  save(): void {
    if (!this.hasData) { this.notify.warning('Please upload excel data'); return; }

    this.isProcessing = true;
    this.errors = [];
    this.statusMessage = '';

    const payload = this.rows.map(r => ({
      type: r['Type'] ?? '',
      productId: parseInt(r['ProductId']) || 0,
      childProductId: parseInt(r['ChildProductId']) || 0,
      qty: parseInt(r['Qty']) || 1,
      specialPrice: parseFloat(r['SpecialPrice']) || 0,
      foc: parseInt(r['FOC']) || 0,
      sequenceNo: parseInt(r['SequenceNo']) || 0,
      attributeValue: r['AttributeValue'] ?? '',
      operationType: r['OperationType'] || 'Add'
    }));

    this.api.post<any>('/Product/option-mapping/import', payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isProcessing = false;
        const raw = res as any;
        this.errors = raw.errors ?? [];
        if (res.success) {
          this.statusMessage = 'Mappings saved successfully';
          this.notify.success(this.statusMessage);
          this.clear();
        } else if (this.errors.length > 0) {
          this.notify.error('Validation errors found');
        } else {
          this.notify.error(res.message ?? 'Failed to save');
        }
        this.cdr.detectChanges();
      },
      error: () => { this.isProcessing = false; this.cdr.detectChanges(); }
    });
  }

  reset(): void {
    this.clear();
    this.notify.success('Data reset successfully');
  }

  clear(): void {
    this.rows = []; this.columns = []; this.errors = [];
    this.statusMessage = ''; this.hasData = false;
  }
}
