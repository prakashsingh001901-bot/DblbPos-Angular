import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { StockTransferService } from '../../services/stock-transfer.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

interface PostingColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
}

/**
 * Stock Transfer View — matches Blazor StockTransferViewPage.razor
 * Read-only view with company info, transfer details, print/PDF support
 * Actions: Challan Print, Print, PDF, Edit, Stock Posting, Ledger Posting, Warehouse Entry
 */
@Component({
  selector: 'app-stock-transfer-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './stock-transfer-view.component.html',
  styleUrls: ['./stock-transfer-view.component.scss']
})
export class StockTransferViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  transferId = 0;

  // ── View data ──
  master: any = null;
  details: any[] = [];
  company: any = {};
  advanceTaxLedgerList: any[] = [];
  roundOffAmount = 0;

  // ── Actions dropdown ──
  showActionsDropdown = false;

  // ── Posting modal ──
  showPostingModal = false;
  postingModalTitle = '';
  postingModalType = '';
  postingData: any[] = [];
  postingColumns: PostingColumn[] = [];
  postingLoading = false;

  @HostListener('document:keydown.escape')
  onEscKey(): void {
    if (this.showPostingModal) this.closePostingModal();
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private stockTransferService: StockTransferService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.transferId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (this.transferId > 0) {
      this.loadView();
    } else {
      this.notify.error('Invalid stock transfer ID.');
      this.router.navigate(['/app/stock-transfer']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadView(): void {
    this.stockTransferService.getView(this.transferId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          const d = res.data;
          this.master = d.master ?? {};
          this.details = d.details ?? [];
          this.company = d.company ?? {};
          this.advanceTaxLedgerList = d.advanceTaxLedgerList ?? [];
          this.roundOffAmount = d.roundOffAmount ?? 0;
        } else {
          this.notify.error(res?.message ?? 'Stock transfer not found.');
          this.master = null;
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.master = null;
        this.notify.error('Failed to load stock transfer.');
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/app/stock-transfer']);
  }

  toggleActions(): void {
    this.showActionsDropdown = !this.showActionsDropdown;
  }

  closeActions(): void {
    this.showActionsDropdown = false;
  }

  onEdit(): void {
    this.closeActions();
    this.router.navigate(['/app/stock-transfer/edit', this.transferId]);
  }

  onAddNew(): void {
    this.closeActions();
    this.router.navigate(['/app/stock-transfer/add']);
  }

  onChallanPrint(): void {
    this.closeActions();
    window.print();
  }

  onPrint(): void {
    this.closeActions();
    window.print();
  }

  onPrintPdf(): void {
    this.closeActions();
    const element = document.getElementById('printable-form');
    if (!element) return;
    import('html2pdf.js').then((html2pdfModule: any) => {
      const html2pdf = html2pdfModule.default ?? html2pdfModule;
      const opt = {
        margin: [10, 10, 10, 10],
        filename: `StockTransfer_${this.master.stockTransferNo || this.transferId}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };
      html2pdf().set(opt).from(element).save();
    }).catch(() => {
      this.notify.error('PDF generation failed. Please try Print instead.');
    });
  }

  // ── Posting Modal Actions (matches Blazor GetEntryPostingData) ──

  onStockPosting(): void {
    this.closeActions();
    const columns: PostingColumn[] = [
      { key: 'productName', label: 'Product' },
      { key: 'barcode', label: 'Barcode' },
      { key: 'unitName', label: 'Unit' },
      { key: 'warehouseName', label: 'Warehouse' },
      { key: 'invoiceNo', label: 'Invoice No' },
      { key: 'inwardQty', label: 'Inward Qty', align: 'right' },
      { key: 'outwardQty', label: 'Outward Qty', align: 'right' },
      { key: 'transactionUnitName', label: 'Transaction Unit' },
      { key: 'unitInwardQty', label: 'Unit Inward Qty', align: 'right' },
      { key: 'unitOutwardQty', label: 'Unit Outward Qty', align: 'right' },
      { key: 'unitConversion', label: 'Unit Conversion', align: 'right' },
      { key: 'rate', label: 'Rate', align: 'right' },
      { key: 'financialYearName', label: 'Financial Year' }
    ];
    this.openPostingModal('StockPosting', 'Stock Posting', columns);
  }

  onLedgerPosting(): void {
    this.closeActions();
    const columns: PostingColumn[] = [
      { key: 'voucherNo', label: 'Voucher No' },
      { key: 'ledgerName', label: 'Ledger Name' },
      { key: 'debit', label: 'Debit', align: 'right' },
      { key: 'credit', label: 'Credit', align: 'right' },
      { key: 'date', label: 'Date', align: 'center' },
      { key: 'userEmail', label: 'User Email' },
      { key: 'addedDate', label: 'Added Date', align: 'center' },
      { key: 'financialYearName', label: 'Financial Year' }
    ];
    this.openPostingModal('LedgerPosting', 'Ledger Posting', columns);
  }

  onWarehouseEntry(): void {
    this.closeActions();
    const columns: PostingColumn[] = [
      { key: 'productName', label: 'Product' },
      { key: 'unitName', label: 'Unit' },
      { key: 'barcode', label: 'Barcode' },
      { key: 'entryType', label: 'Entry Type' },
      { key: 'zoneCode', label: 'Zone Code' },
      { key: 'binCode', label: 'Bin Code' },
      { key: 'sourceNo', label: 'Source No' },
      { key: 'quantity', label: 'Quantity', align: 'right' },
      { key: 'transactionUnitName', label: 'Transaction Unit' },
      { key: 'unitQuantity', label: 'Unit Quantity', align: 'right' },
      { key: 'unitConversion', label: 'Unit Conversion', align: 'right' },
      { key: 'addedBy', label: 'Added By' },
      { key: 'addedDate', label: 'Added Date', align: 'center' },
      { key: 'remarks', label: 'Remarks' }
    ];
    this.openPostingModal('WarehouseEntry', 'Warehouse Entry', columns);
  }

  private openPostingModal(applicableFor: string, title: string, columns: PostingColumn[]): void {
    this.postingModalType = applicableFor;
    this.postingModalTitle = title;
    this.postingColumns = columns;
    this.postingData = [];
    this.postingLoading = true;
    this.showPostingModal = true;
    this.cdr.detectChanges();

    this.stockTransferService.getPostingData({
      voucherNo: this.master.stockTransferNo,
      voucherTypeId: this.master.voucherTypeId ?? 0,
      masterId: this.master.stockTransferMasterId,
      applicableFor,
      documentType: 'Stock Transfer'
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.postingLoading = false;
        if (res?.success) {
          this.postingData = res.data ?? [];
        } else {
          this.postingData = [];
          this.notify.error(res?.message ?? 'No posting data found.');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.postingLoading = false;
        this.postingData = [];
        this.notify.error('Failed to load posting data.');
        this.cdr.detectChanges();
      }
    });
  }

  closePostingModal(): void {
    this.showPostingModal = false;
    this.postingData = [];
    this.postingColumns = [];
  }

  getCellValue(row: any, key: string): string {
    const val = row?.[key];
    if (val == null || val === '') return '';
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
      const d = new Date(val);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
    return String(val);
  }

  formatDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  formatDateTime(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
           d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
}
