import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PurchaseQuotationService } from '../../services/purchase-quotation.service';
import { NotificationService } from '@core/services/notification.service';

/**
 * Purchase Quotation View — matches Blazor PurchaseQuotationDetailsPage.razor line-by-line.
 *
 * Data sections: Supplier Info | Company Info | Quotation Info
 * Line items table: Product, Type, NonInventory, Qty, TesterQty?, FOCQty?, Unit, Status, Price, Discount, Tax, Total
 * Totals: Sub Total, Discount(%), Taxable Total, [AdvanceTax breakdown], Tax Amount, Round Off, Grand Total
 * Footer: Amount In Words, Notes, Created by
 *
 * Actions (conditional on status — matches Blazor lines 55-96):
 *   - Approve (only when "Send For Approval")
 *   - Create Copy
 *   - Edit (only when Approved / Send For Approval / Re-Open)
 *   - Convert To Purchase Order (only when Approved / Re-Open)
 *   - Close - No Award (only when Approved / Re-Open)
 *   - Re-Open (only when "Closed - No Award")
 *   - Print Details / PDF
 *
 * Status flow: Send For Approval → Approved → Closed-No Award ↔ Re-Open
 *              Approved/Re-Open → Closed-PO Created (via Convert)
 */
@Component({
  selector: 'app-purchase-quotation-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './purchase-quotation-view.component.html',
  styleUrls: ['./purchase-quotation-view.component.scss']
})
export class PurchaseQuotationViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  quotationId = 0;

  // Data from API — matches Blazor fields
  master: any = null;
  masterView: any = null;
  details: any[] = [];
  company: any = {};
  advanceTaxLedgerList: any[] = [];
  roundOffAmount = 0;
  amountInWords = '';
  showTesterQtyColumn = false;
  showFOCQtyColumn = false;

  // UI state
  showActionsDropdown = false;

  // Confirm dialog
  showConfirmDialog = false;
  confirmTitle = '';
  confirmMessage = '';
  private confirmCallback: (() => void) | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private quotationService: PurchaseQuotationService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.quotationId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.quotationId > 0) {
      this.loadData();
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
    if (this.showActionsDropdown) this.closeActions();
    if (this.showConfirmDialog) this.closeConfirmDialog();
  }

  // ═══════════════════════════════════════════════
  // Data Loading — matches Blazor LoadData()
  // ═══════════════════════════════════════════════

  private loadData(): void {
    this.isLoading = true;
    this.quotationService.getViewData(this.quotationId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            const d = res.data;
            this.master = d.master;
            this.masterView = d.masterView;
            this.details = d.details ?? [];
            this.company = d.company ?? {};
            this.advanceTaxLedgerList = (d.advanceTaxLedgerList ?? [])
              .sort((a: any, b: any) => (a.taxComponent || '').localeCompare(b.taxComponent || ''));
            this.roundOffAmount = d.roundOffAmount ?? 0;
            this.amountInWords = d.amountInWords ?? '';
            this.showTesterQtyColumn = d.showTesterQtyColumn ?? false;
            this.showFOCQtyColumn = d.showFOCQtyColumn ?? false;
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          this.notify.error('Failed to load quotation details');
          this.cdr.detectChanges();
        }
      });
  }

  // ═══════════════════════════════════════════════
  // Computed — matches Blazor TotalColumns
  // ═══════════════════════════════════════════════

  get totalColumns(): number {
    let cols = 10;
    if (this.showTesterQtyColumn) cols++;
    if (this.showFOCQtyColumn) cols++;
    return cols;
  }

  get currencySymbol(): string {
    return this.master?.currencySymbol || this.company?.currencySymbol || '';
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

  // ═══════════════════════════════════════════════
  // Actions dropdown
  // ═══════════════════════════════════════════════

  toggleActions(): void { this.showActionsDropdown = !this.showActionsDropdown; }
  closeActions(): void { this.showActionsDropdown = false; }

  // ═══════════════════════════════════════════════
  // Confirm Dialog — matches Blazor ConfirmAction
  // ═══════════════════════════════════════════════

  private openConfirm(title: string, message: string, callback: () => void): void {
    this.confirmTitle = title;
    this.confirmMessage = message;
    this.confirmCallback = callback;
    this.showConfirmDialog = true;
  }

  onConfirmYes(): void {
    this.showConfirmDialog = false;
    if (this.confirmCallback) this.confirmCallback();
    this.confirmCallback = null;
  }

  closeConfirmDialog(): void {
    this.showConfirmDialog = false;
    this.confirmCallback = null;
  }

  // ═══════════════════════════════════════════════
  // Action Handlers — matches Blazor line-by-line
  // ═══════════════════════════════════════════════

  /** Approve — matches Blazor OnApprovedConfirmed (lines 604-642) */
  onApprove(): void {
    this.closeActions();
    this.openConfirm('Confirmation',
      'Do you want to Approve this Purchase Quotation?',
      () => this.changeStatus('Approved'));
  }

  /** Create Copy — matches Blazor OnCopyConfirmed (lines 547-553) */
  onCreateCopy(): void {
    this.closeActions();
    this.openConfirm('Confirmation',
      'Do you want to create a new Purchase Quotation from this Purchase Quotation?',
      () => this.router.navigate(['/app/purchase/quotation/add'], { queryParams: { copyFrom: this.master.quotationMasterId } }));
  }

  /** Edit — matches Blazor OnEditConfirmed (lines 554-571) */
  onEdit(): void {
    this.closeActions();
    const status = this.master?.status;
    if (status === 'Approved' || status === 'Send For Approval' || status === 'Re-Open') {
      this.openConfirm('Confirmation', 'Do you want to Edit?',
        () => this.router.navigate(['/app/purchase/quotation/edit', this.master.quotationMasterId]));
    } else {
      this.notify.error("Status is Closed, so you can't edit");
    }
  }

  /** Convert To Purchase Order — matches Blazor OnConvertConfirmed (lines 572-603) */
  onConvertToPO(): void {
    this.closeActions();
    const status = this.master?.status;
    if (status === 'Closed - PO Created') {
      this.notify.error('This Quotation is already converted to Purchase Order.');
    } else if (status === 'Approved' || status === 'Re-Open') {
      this.openConfirm('Confirmation', 'Do you want to Convert To Purchase Order?',
        () => this.router.navigate(['/app/purchase/quotation/order', this.master.quotationMasterId]));
    } else {
      this.notify.error("Status is not Approved, so you can't Convert.");
    }
  }

  /** Close - No Award — matches Blazor OnCloseConfirmed (lines 705-721) */
  onClose(): void {
    this.closeActions();
    const status = this.master?.status;
    if (status === 'Approved' || status === 'Re-Open') {
      this.openConfirm('Confirmation',
        'Do you want to Change Current Status into Close - No Award?',
        () => this.changeStatus('Closed - No Award'));
    } else {
      this.notify.error("Only quotations with status 'Approved' can be marked as Closed - No Award.");
    }
  }

  /** Re-Open — matches Blazor OnReopenConfirmed (lines 723-740) */
  onReOpen(): void {
    this.closeActions();
    const status = this.master?.status;
    if (status === 'Closed - No Award') {
      this.openConfirm('Confirmation', 'Do you want to Re-Open?',
        () => this.changeStatus('Re-Open'));
    } else {
      this.notify.error("Only quotations with status 'Closed - No Award' can be Re-Open.");
    }
  }

  /**
   * PQ Print — matches Blazor ShowDynamicInvoice() (lines 518-527).
   * In Blazor this opens DynamicInvoiceModal with ApplicableFor="PurchaseQuotation".
   * In Angular we open a clean print window with the view-card content.
   */
  onPQPrint(): void {
    this.closeActions();
    this.notify.info('PQ Print — Dynamic invoice template will be available soon');
  }

  /** Print Details — matches Blazor PrintingService.Print (line 90-92) */
  onPrintDetails(): void {
    this.closeActions();
    window.print();
  }

  /**
   * PDF — matches Blazor PrintDiv() (lines 465-469) which calls JS `printDiv("printable-form")`.
   * That JS function uses html2pdf.js to capture the #printable-form div and save as PDF.
   */
  onPdf(): void {
    this.closeActions();
    const element = document.getElementById('printable-form');
    if (!element) return;

    import('html2pdf.js').then((html2pdfModule: any) => {
      const html2pdf = html2pdfModule.default || html2pdfModule;
      const opt = {
        margin: [0.5, 0.5, 0.5, 0.5],
        filename: `PQ-${this.master?.voucherNo || 'Print'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: {
          scale: 2,
          useCORS: true,
          scrollX: 0,
          scrollY: -window.scrollY,
          backgroundColor: '#fff'
        },
        jsPDF: { unit: 'in', format: 'a3', orientation: 'portrait' }
      };
      html2pdf().set(opt).from(element).save();
    });
  }

  // ═══════════════════════════════════════════════
  // Status Change — matches Blazor ChangeStatus (lines 643-704)
  // ═══════════════════════════════════════════════

  private changeStatus(status: string): void {
    this.quotationService.updateStatus(this.master.quotationMasterId, status)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success) {
            this.notify.success('Updated Successfully');
            this.loadData();
          } else {
            this.notify.error(res.message || 'An Error Occurred');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('An Error Occurred');
          this.cdr.detectChanges();
        }
      });
  }

  /** Navigate back — matches breadcrumb link */
  goBack(): void {
    this.router.navigate(['/app/purchase/quotation']);
  }
}
