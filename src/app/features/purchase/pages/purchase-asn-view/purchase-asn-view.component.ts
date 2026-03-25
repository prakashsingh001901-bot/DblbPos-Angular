import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { NotificationService } from '@core/services/notification.service';

/**
 * Purchase ASN View — matches Blazor PurchaseASNViewPage.razor
 *
 * Layout: Single card with header → info row (3-col) → line items table → totals + footer
 * Actions: Conditional menu (Edit if Draft, ASN Print, Print Barcode)
 * Barcode Modal: Generate Code128 barcode and print with configurable copies
 */
@Component({
  selector: 'app-purchase-asn-view',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './purchase-asn-view.component.html',
  styleUrls: ['./purchase-asn-view.component.scss']
})
export class PurchaseAsnViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  asnId = 0;

  // Data from API
  master: any = null;
  supplier: any = null;
  company: any = null;
  productList: any[] = [];
  advanceTaxLedgerList: any[] = [];
  roundOffAmount = 0;
  amountInWords = '';

  // UI state
  showActionsDropdown = false;

  // Confirmation dialog state
  showConfirmDialog = false;
  confirmTitle = '';
  confirmMessage = '';
  private confirmCallback: (() => void) | null = null;

  // Barcode modal state — matches Blazor barcode modal
  showBarcodeModal = false;
  barcodeDataUrl = '';
  numberOfCopies = 1;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private orderService: PurchaseOrderService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.asnId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.asnId > 0) {
      this.loadViewData();
    } else {
      this.isLoading = false;
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:keydown.escape')
  onEscKey(): void {
    if (this.showBarcodeModal) { this.closeBarcodeModal(); return; }
    if (this.showConfirmDialog) { this.closeConfirmDialog(); return; }
  }

  // ═══════════════════════════════════════════════
  // Data Loading — matches Blazor LoadData()
  // ═══════════════════════════════════════════════

  private loadViewData(): void {
    this.isLoading = true;
    this.orderService.vendorAsnView(this.asnId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.master = d.master;
          this.supplier = d.supplier;
          this.company = d.company;
          this.productList = d.productList ?? [];
          this.advanceTaxLedgerList = (d.advanceTaxLedgerList ?? [])
            .sort((a: any, b: any) => (a.taxComponent || '').localeCompare(b.taxComponent || ''));
          this.roundOffAmount = d.roundOffAmount ?? 0;
          this.amountInWords = d.amountInWords ?? '';
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load Purchase ASN details');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  get isDraft(): boolean {
    return this.master?.status === 'Draft';
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  formatDateTime(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' })
      + ' ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }

  // ── Actions Dropdown ──

  toggleActions(): void {
    this.showActionsDropdown = !this.showActionsDropdown;
  }

  closeActions(): void {
    this.showActionsDropdown = false;
  }

  // ── Confirmation Dialog — matches Blazor ConfirmAction ──

  private openConfirm(title: string, message: string, callback: () => void): void {
    this.confirmTitle = title;
    this.confirmMessage = message;
    this.confirmCallback = callback;
    this.showConfirmDialog = true;
    this.cdr.detectChanges();
  }

  onConfirmYes(): void {
    if (this.confirmCallback) this.confirmCallback();
    this.closeConfirmDialog();
  }

  closeConfirmDialog(): void {
    this.showConfirmDialog = false;
    this.confirmCallback = null;
    this.cdr.detectChanges();
  }

  // ── Action handlers — matches Blazor ──

  /** Edit — matches Blazor ConfirmAction → RedirectToEdit (only if Draft) */
  onEdit(): void {
    this.closeActions();
    this.openConfirm('Confirmation', 'Do you want to edit this ASN?', () => {
      this.redirectToEdit();
    });
  }

  private redirectToEdit(): void {
    if (this.isDraft) {
      this.router.navigate(['/app/purchase/asn/edit', this.master.purchaseAsnId]);
    } else {
      this.notify.error('Only Draft can be edited');
    }
  }

  /** ASN Print — matches Blazor ShowDynamicInvoice() */
  onAsnPrint(): void {
    this.closeActions();
    this.printArea('printable-form');
  }

  /** Print Barcode — matches Blazor ShowPrintBarcode() */
  onPrintBarcode(): void {
    this.closeActions();
    if (this.master?.voucherNo) {
      this.numberOfCopies = 1;
      this.generateBarcode(this.master.voucherNo);
      this.showBarcodeModal = true;
      this.cdr.detectChanges();
    }
  }

  /** Go back to list */
  goBack(): void {
    this.router.navigate(['/app/purchase/asn']);
  }

  // ── Barcode Modal — matches Blazor barcode modal ──

  private generateBarcode(text: string): void {
    try {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Simple Code128 barcode rendering
      const encoded = this.encodeCode128(text);
      const barWidth = 2;
      const height = 80;
      const padding = 20;

      canvas.width = encoded.length * barWidth + padding * 2;
      canvas.height = height + 40;

      // White background
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw bars
      ctx.fillStyle = '#000';
      for (let i = 0; i < encoded.length; i++) {
        if (encoded[i] === '1') {
          ctx.fillRect(padding + i * barWidth, 10, barWidth, height);
        }
      }

      // Draw text label below bars
      ctx.fillStyle = '#000';
      ctx.font = 'bold 12px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(text, canvas.width / 2, height + 28);

      this.barcodeDataUrl = canvas.toDataURL('image/png');
    } catch {
      this.barcodeDataUrl = '';
    }
  }

  /** Simplified Code128B encoder */
  private encodeCode128(text: string): string {
    const CODE128B: { [key: string]: string } = {};
    const patterns = [
      '11011001100','11001101100','11001100110','10010011000','10010001100',
      '10001001100','10011001000','10011000100','10001100100','11001001000',
      '11001000100','11000100100','10110011100','10011011100','10011001110',
      '10111001100','10011101100','10011100110','11001110010','11001011100',
      '11001001110','11011100100','11001110100','11101101110','11101001100',
      '11100101100','11100100110','11101100100','11100110100','11100110010',
      '11011011000','11011000110','11000110110','10100011000','10001011000',
      '10001000110','10110001000','10001101000','10001100010','11010001000',
      '11000101000','11000100010','10110111000','10110001110','10001101110',
      '10111011000','10111000110','10001110110','11101110110','11010001110',
      '11000101110','11011101000','11011100010','11011101110','11101011000',
      '11101000110','11100010110','11101101000','11101100010','11100011010',
      '11101111010','11001000010','11110001010','10100110000','10100001100',
      '10010110000','10010000110','10000101100','10000100110','10110010000',
      '10110000100','10011010000','10011000010','10000110100','10000110010',
      '11000010010','11001010000','11110111010','11000010100','10001111010',
      '10100111100','10010111100','10010011110','10111100100','10011110100',
      '10011110010','11110100100','11110010100','11110010010','11011011110',
      '11011110110','11110110110','10101111000','10100011110','10001011110',
      '10111101000','10111100010','11110101000','11110100010','10111011110',
      '10111101110','11101011110','11110101110','11010000100','11010010000',
      '11010011100','1100011101011'
    ];

    // Map ASCII 32-126 to Code128B values 0-94
    for (let i = 32; i <= 126; i++) {
      CODE128B[String.fromCharCode(i)] = patterns[i - 32];
    }

    let result = patterns[104]; // Start B
    let checksum = 104;
    for (let i = 0; i < text.length; i++) {
      const val = text.charCodeAt(i) - 32;
      result += patterns[val];
      checksum += val * (i + 1);
    }
    result += patterns[checksum % 103];
    result += patterns[106]; // Stop

    return result;
  }

  closeBarcodeModal(): void {
    this.showBarcodeModal = false;
    this.cdr.detectChanges();
  }

  printBarcode(): void {
    const printContent = document.getElementById('barcodePrintArea');
    if (!printContent) return;

    const copies = this.numberOfCopies || 1;
    let html = '';
    for (let i = 0; i < copies; i++) {
      html += printContent.innerHTML;
      if (i < copies - 1) html += '<div style="page-break-after: always;"></div>';
    }

    const printWindow = window.open('', '_blank', 'width=400,height=300');
    if (!printWindow) return;
    printWindow.document.write(`
      <html><head><title>Barcode - ${this.master?.voucherNo}</title>
      <style>body { text-align: center; margin: 20px; } img { max-width: 100%; }</style>
      </head><body>${html}</body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  }

  // ── Print helper ──

  private printArea(elementId: string): void {
    const el = document.getElementById(elementId);
    if (!el) return;

    const printWindow = window.open('', '_blank', 'width=900,height=700');
    if (!printWindow) return;
    printWindow.document.write(`
      <html><head><title>Purchase ASN - ${this.master?.voucherNo}</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        table { width: 100%; border-collapse: collapse; }
        th, td { padding: 8px; text-align: left; font-size: 12px; }
        .text-right { text-align: right; }
        .heading td { background: #F3F2F7; font-weight: 600; }
        .details td { border-bottom: 1px solid #E9ECEF; }
      </style>
      </head><body>${el.innerHTML}</body></html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  }
}
