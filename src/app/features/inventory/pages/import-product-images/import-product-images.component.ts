import { Component, OnInit, OnDestroy, ChangeDetectorRef, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { HttpClient } from '@angular/common/http';
import { environment } from '@environments/environment';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';
import * as XLSX from 'xlsx';

interface ImageRow {
  id: number;
  productName: string;
  productId: number;
  imagePreview: string; // data URL for preview
  imageFile: File | null;
  selection: boolean;
}

interface ProductOption { productId: number; productName: string; }

@Component({
  selector: 'app-import-product-images',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './import-product-images.component.html',
  styleUrls: ['./import-product-images.component.scss']
})
export class ImportProductImagesComponent implements OnInit, OnDestroy {
  @ViewChild('excelInput') excelInput!: ElementRef<HTMLInputElement>;
  @ViewChild('imageInput') imageInput!: ElementRef<HTMLInputElement>;

  rows: ImageRow[] = [];
  productOptions: ProductOption[] = [];

  isUploading = false;
  uploadProgress = 0;
  progressLabel = '';

  private destroy$ = new Subject<void>();
  private readonly baseUrl = `${environment.apiUrl}/${environment.apiVersion}`;
  private nextId = 1;

  constructor(
    private api: ApiService,
    private http: HttpClient,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadProducts();
    this.addRow();
  }
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  trackById(_index: number, row: ImageRow): number { return row.id; }

  private loadProducts(): void {
    this.api.get<any[]>('/Product/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const data = res.data ?? [];
        this.productOptions = data.map((p: any) => ({ productId: p.productId, productName: p.productName }));
        this.cdr.detectChanges();
      }
    });
  }

  // ─── Row Management (matches Blazor AddRow / DeleteRow / OnValueChanged) ───

  addRow(): void {
    this.rows.push({
      id: this.nextId++,
      productName: '',
      productId: 0,
      imagePreview: '',
      imageFile: null,
      selection: true
    });
  }

  deleteRow(row: ImageRow): void {
    this.rows = this.rows.filter(r => r.id !== row.id);
    if (this.rows.length === 0) this.addRow();
  }

  onProductChange(row: ImageRow): void {
    const product = this.productOptions.find(p => p.productName === row.productName);
    row.productId = product?.productId ?? 0;

    // Auto-add next row if this is the last one and has a product selected
    const idx = this.rows.indexOf(row);
    if (idx === this.rows.length - 1 && row.productName) {
      this.addRow();
    }

    // Fetch existing product image for preview (matches Blazor OnValueChanged)
    if (row.productId > 0) {
      this.api.get<any>(`/Product/${row.productId}/image-url`).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          if (res.success && res.data?.imageUrl) {
            row.imagePreview = `${environment.apiUrl}${res.data.imageUrl}`;
          }
          this.cdr.detectChanges();
        }
      });
    } else {
      row.imagePreview = '';
    }
  }

  onSelectionChanged(row: ImageRow): void {
    row.selection = !row.selection;
    if (!row.selection) {
      row.productName = '';
      row.productId = 0;
      row.imagePreview = '';
      row.imageFile = null;
    }
  }

  // ─── Single Row Image Upload ───

  onImageSelected(event: Event, row: ImageRow): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];
    row.imageFile = file;

    const reader = new FileReader();
    reader.onload = () => {
      row.imagePreview = reader.result as string;
      this.cdr.detectChanges();
    };
    reader.readAsDataURL(file);
  }

  // ─── Excel Upload (matches Blazor HandleFileChanged / ValidateExcel) ───

  onExcelUpload(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];

    this.isUploading = true;
    this.uploadProgress = 0;
    this.progressLabel = 'Reading Excel...';
    this.cdr.detectChanges();

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const json: any[] = XLSX.utils.sheet_to_json(sheet);

        if (!json.length) {
          this.notify.warning('Excel file has no data rows');
          this.isUploading = false;
          this.cdr.detectChanges();
          return;
        }

        this.rows = [];
        this.nextId = 1;

        json.forEach((r: any, i: number) => {
          const productName = (r['ProductName'] || '').toString().trim();
          if (!productName) return;

          const product = this.productOptions.find(p =>
            p.productName.toLowerCase() === productName.toLowerCase());

          this.rows.push({
            id: this.nextId++,
            productName,
            productId: product?.productId ?? 0,
            imagePreview: '',
            imageFile: null,
            selection: true
          });

          this.uploadProgress = Math.round(((i + 1) / json.length) * 100);
        });

        this.addRow(); // trailing empty row
        this.isUploading = false;
        this.uploadProgress = 100;
        this.progressLabel = '';
        this.notify.success(`Loaded ${this.rows.length - 1} product(s) from Excel`);
      } catch (err) {
        this.notify.error('Error reading Excel file');
        this.isUploading = false;
      }
      this.cdr.detectChanges();
      input.value = '';
    };
    reader.readAsArrayBuffer(file);
  }

  // ─── Download Template (matches Blazor GenerateExcel) ───

  downloadTemplate(): void {
    const ws = XLSX.utils.aoa_to_sheet([['ProductName']]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ProductImages');
    XLSX.writeFile(wb, 'ProductImages.xlsx');
  }

  // ─── Fetch Images from Files (matches Blazor SelectPath / FetchImages) ───

  onBulkImageSelect(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;

    const files = Array.from(input.files);
    this.isUploading = true;
    this.progressLabel = 'Matching images...';
    this.uploadProgress = 0;
    this.cdr.detectChanges();

    let processed = 0;

    files.forEach((file) => {
      const nameWithoutExt = file.name.replace(/\.[^.]+$/, '');
      const matchedRow = this.rows.find(r =>
        r.productName && r.productName.toLowerCase() === nameWithoutExt.toLowerCase());

      if (matchedRow) {
        matchedRow.imageFile = file;
        const reader = new FileReader();
        reader.onload = () => {
          matchedRow.imagePreview = reader.result as string;
          processed++;
          this.uploadProgress = Math.round((processed / files.length) * 100);
          if (processed === files.length) {
            this.isUploading = false;
            this.progressLabel = '';
          }
          this.cdr.detectChanges();
        };
        reader.readAsDataURL(file);
      } else {
        processed++;
        this.uploadProgress = Math.round((processed / files.length) * 100);
        if (processed === files.length) {
          this.isUploading = false;
          this.progressLabel = '';
          this.cdr.detectChanges();
        }
      }
    });

    input.value = '';
  }

  // ─── Update Single Product (matches Blazor UpdateProductImageByRow) ───

  updateSingleProduct(row: ImageRow): void {
    if (!row.productName) { this.notify.warning('Product is empty'); return; }
    if (!row.imageFile && !row.imagePreview) { this.notify.warning('Product image is empty'); return; }

    const product = this.productOptions.find(p =>
      p.productName.toLowerCase() === row.productName.toLowerCase());
    if (!product) { this.notify.warning('Product not found'); return; }

    if (!row.imageFile) { this.notify.warning('Select a new image to upload'); return; }

    const formData = new FormData();
    formData.append('file', row.imageFile);

    this.http.post<any>(`${this.baseUrl}/Product/${product.productId}/upload-image`, formData)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.notify.success('Successfully updated');
            if (res.data?.imageUrl) {
              row.imagePreview = `${environment.apiUrl}${res.data.imageUrl}`;
            }
          } else {
            this.notify.error(res.message ?? 'Failed to update');
          }
          this.cdr.detectChanges();
        },
        error: () => this.cdr.detectChanges()
      });
  }

  // ─── Update All Products (matches Blazor UpdateProductImage) ───

  updateAllProducts(): void {
    const validRows = this.rows.filter(r => r.productName && r.imageFile);
    if (validRows.length === 0) {
      this.notify.warning('No products with images to update');
      return;
    }

    this.isUploading = true;
    this.progressLabel = 'Uploading images...';
    this.uploadProgress = 0;
    let completed = 0;

    validRows.forEach(row => {
      const product = this.productOptions.find(p =>
        p.productName.toLowerCase() === row.productName.toLowerCase());
      if (!product) { completed++; return; }

      const formData = new FormData();
      formData.append('file', row.imageFile!);

      this.http.post<any>(`${this.baseUrl}/Product/${product.productId}/upload-image`, formData)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            completed++;
            this.uploadProgress = Math.round((completed / validRows.length) * 100);
            if (res.success && res.data?.imageUrl) {
              row.imagePreview = `${environment.apiUrl}${res.data.imageUrl}`;
              row.imageFile = null;
            }
            if (completed === validRows.length) {
              this.isUploading = false;
              this.progressLabel = '';
              this.notify.success(`${completed} product(s) updated`);
            }
            this.cdr.detectChanges();
          },
          error: () => {
            completed++;
            this.uploadProgress = Math.round((completed / validRows.length) * 100);
            if (completed === validRows.length) {
              this.isUploading = false;
              this.progressLabel = '';
            }
            this.cdr.detectChanges();
          }
        });
    });
  }

  // ─── Export Data (matches Blazor ExportData) ───

  exportData(): void {
    const dataRows = this.rows.filter(r => r.productName && r.imagePreview);
    if (dataRows.length === 0) {
      this.notify.warning('Nothing to export');
      return;
    }

    const distinct = [...new Map(dataRows.map(r => [r.productName, r])).values()];
    const wsData = [['ProductName', 'Image'], ...distinct.map(r => [r.productName, r.imagePreview ? 'Yes' : 'No'])];

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'ProductImages');
    XLSX.writeFile(wb, 'ProductImages.xlsx');
  }
}
