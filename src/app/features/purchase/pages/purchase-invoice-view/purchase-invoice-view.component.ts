import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { PurchaseInvoiceService } from '../../services/purchase-invoice.service';

/** Column definition for posting modal tables */
interface PostingColumn { key: string; label: string; align?: 'left' | 'center' | 'right'; }

/**
 * Purchase Invoice View — matches Blazor PurchaseInvoiceDetailsPage.razor
 *
 * Layout: Single card with header → info row (3-col) → table → summary + footer
 * Actions: Conditional menu (Draft vs Approved) with all Blazor actions
 * Posting Modals: Stock / Ledger / Warehouse / GST / TDS — matches Blazor CommonPostingModal
 * Printing: Print Details (HTML print) + PDF (same mechanism)
 */
@Component({
  selector: 'app-purchase-invoice-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './purchase-invoice-view.component.html',
  styleUrls: ['./purchase-invoice-view.component.scss']
})
export class PurchaseInvoiceViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  invoiceId = 0;

  // Data from API
  master: any = null;
  supplier: any = null;
  company: any = null;
  productList: any[] = [];
  advanceTaxLedgerList: any[] = [];
  roundOffAmount = 0;
  amountInWords = '';
  isTdsLiable = false;
  isTdsRecoDone = false;
  isAdvanceTaxRecoDone = false;
  showTesterQtyColumn = false;
  showFOCQtyColumn = false;

  // UI state
  showActionsDropdown = false;

  // Posting modal state — matches Blazor CommonPostingModal
  showPostingModal = false;
  postingModalTitle = '';
  postingModalType = '';
  postingData: any[] = [];
  postingColumns: PostingColumn[] = [];
  postingLoading = false;

  // Confirmation dialog state
  showConfirmDialog = false;
  confirmTitle = '';
  confirmMessage = '';
  private confirmCallback: (() => void) | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private purchaseService: PurchaseInvoiceService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.invoiceId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.invoiceId > 0) {
      this.loadViewData();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:keydown.escape')
  onEscKey(): void {
    if (this.showPostingModal) this.closePostingModal();
    if (this.showConfirmDialog) this.closeConfirmDialog();
  }

  private loadViewData(): void {
    this.isLoading = true;
    this.purchaseService.getViewData(this.invoiceId)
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
          this.isTdsLiable = d.isTdsLiable ?? false;
          this.isTdsRecoDone = d.isTdsRecoDone ?? false;
          this.isAdvanceTaxRecoDone = d.isAdvanceTaxRecoDone ?? false;
          this.showTesterQtyColumn = d.showTesterQtyColumn ?? false;
          this.showFOCQtyColumn = d.showFOCQtyColumn ?? false;
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load purchase invoice details');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  get isDraft(): boolean {
    return this.master?.paymentStatus === 'Draft';
  }

  get isApproved(): boolean {
    return this.master?.paymentStatus === 'Approved';
  }

  /** Whether Edit is allowed — matches Blazor: blocked if TDS or Advance Tax reco done */
  get canEdit(): boolean {
    if (this.isDraft) return true;
    if (this.isTdsRecoDone || this.isAdvanceTaxRecoDone) return false;
    return true;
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

  // ── Action handlers matching Blazor ──

  /** Edit — matches Blazor ConfirmAction → RedirectToEdit with all return status checks */
  onEdit(): void {
    this.closeActions();
    this.openConfirm('Confirmation', 'Do you want to edit this Purchase Invoice?', () => {
      this.redirectToEdit();
    });
  }

  private redirectToEdit(): void {
    const rs = this.master?.returnStatus;
    if (rs === 'Partial') {
      this.notify.error('Cannot edit, Invoice is Partial Returned');
    } else if (rs === 'Complete') {
      this.notify.error('Cannot edit, Return is Completed');
    } else if (rs === 'ShortClose') {
      this.notify.error('Cannot edit, Re Open and try again');
    } else if (rs === 'Open') {
      this.notify.error('Cannot edit, Return created');
    } else if (!rs || rs === '') {
      if (this.master?.migrationId > 0) {
        this.notify.error('Cannot edit because created by Migration Order');
      } else {
        this.router.navigate(['/app/purchase/invoice/edit', this.master.purchaseMasterId]);
      }
    }
  }

  /** Print Details — uses window.print() with @media print CSS */
  onPrintDetails(): void {
    this.closeActions();
    window.print();
  }

  /**
   * PDF — matches Blazor printDiv("printable-form") which uses html2pdf.js
   * to capture the form and directly download as PDF file.
   */
  onPrintPdf(): void {
    this.closeActions();
    const element = document.getElementById('printable-form');
    if (!element) return;

    import('html2pdf.js').then((html2pdfModule: any) => {
      const html2pdf = html2pdfModule.default || html2pdfModule;
      const opt = {
        margin: [0.5, 0.5, 0.5, 0.5],
        filename: `PI-${this.master?.voucherNo || 'Print'}.pdf`,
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

  /** Invoice Print — matches Blazor ShowDynamicInvoice (Approved only) */
  onInvoicePrint(): void {
    this.closeActions();
    this.notify.info('Invoice Print - Dynamic invoice template will be available soon');
  }

  /** Generate Payment — matches Blazor href="/app/purchases/payments-made/{id}" */
  onGeneratePayment(): void {
    this.closeActions();
    this.router.navigate(['/app/purchases/payments-made', this.master.purchaseMasterId]);
  }

  /** Convert to Purchase Return — matches Blazor ConfirmAction → RedirectToPurchaseReturn */
  onConvertToReturn(): void {
    this.closeActions();
    this.openConfirm('Confirmation', 'Do you want to convert this Purchase Order to a Purchase Return?', () => {
      this.redirectToPurchaseReturn();
    });
  }

  private redirectToPurchaseReturn(): void {
    const rs = this.master?.returnStatus;
    if (rs === 'Complete') {
      this.notify.error('Return is already Completed');
    } else if (rs === 'ShortClose') {
      this.notify.error('Return Status is ShortClose, Re Open and try again');
    } else {
      this.router.navigate(['/app/purchase/return', this.master.purchaseMasterId]);
    }
  }

  // ── Posting Modals — matches Blazor GetEntryPostingData + CommonPostingModal ──

  /** Stock Posting — matches Blazor GetEntryPostingData("StockPosting") */
  onStockPosting(): void {
    this.closeActions();
    this.openPostingModal('StockPosting', 'Stock Posting', [
      { key: 'productName', label: 'Product' },
      { key: 'barcodeNo', label: 'Barcode' },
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
    ]);
  }

  /** Ledger Posting — matches Blazor GetEntryPostingData("LedgerPosting") */
  onLedgerPosting(): void {
    this.closeActions();
    this.openPostingModal('LedgerPosting', 'Ledger Posting', [
      { key: 'voucherNo', label: 'Voucher No' },
      { key: 'ledgerName', label: 'Ledger Name' },
      { key: 'debit', label: 'Debit', align: 'right' },
      { key: 'credit', label: 'Credit', align: 'right' },
      { key: 'date', label: 'Date' },
      { key: 'userEmail', label: 'User Email' },
      { key: 'addedDate', label: 'Added Date' },
      { key: 'financialYearName', label: 'Financial Year' }
    ]);
  }

  /** Warehouse Entry — matches Blazor GetEntryPostingData("WarehouseEntry") */
  onWarehouseEntry(): void {
    this.closeActions();
    this.openPostingModal('WarehouseEntry', 'Warehouse Entry', [
      { key: 'productName', label: 'Product' },
      { key: 'unitName', label: 'Unit' },
      { key: 'barcodeNo', label: 'Barcode' },
      { key: 'entryType', label: 'Entry Type' },
      { key: 'zoneCode', label: 'Zone Code' },
      { key: 'binCode', label: 'Bin Code' },
      { key: 'sourceNo', label: 'Source No' },
      { key: 'quantity', label: 'Quantity', align: 'right' },
      { key: 'transactionUnitName', label: 'Transaction Unit' },
      { key: 'unitQuantity', label: 'Unit Quantity', align: 'right' },
      { key: 'unitConversion', label: 'Unit Conversion', align: 'right' },
      { key: 'addedBy', label: 'Added By' },
      { key: 'addedDate', label: 'Added Date' },
      { key: 'remarks', label: 'Remarks' }
    ]);
  }

  /** GST Ledger — matches Blazor GetEntryPostingData("GSTLedger") */
  onGstLedger(): void {
    this.closeActions();
    this.openPostingModal('GSTLedger', 'GST Ledger', [
      { key: 'voucherNo', label: 'Voucher No' },
      { key: 'documentType', label: 'Document Type' },
      { key: 'productName', label: 'Product Name' },
      { key: 'qty', label: 'Quantity', align: 'right' },
      { key: 'taxAmount', label: 'Tax Amount', align: 'right' },
      { key: 'taxType', label: 'Tax Type' },
      { key: 'taxComponent', label: 'Tax Component' },
      { key: 'taxPercent', label: 'Tax Percent', align: 'right' },
      { key: 'taxDutiesLedgerId', label: 'Tax Duties Ledger' },
      { key: 'taxBenifitYear', label: 'Tax Benefit Year' },
      { key: 'taxBenifitMonth', label: 'Tax Benefit Month' },
      { key: 'taxBenifitDay', label: 'Tax Benefit Day' },
      { key: 'productAmount', label: 'Product Amount', align: 'right' },
      { key: 'fromTaxAreaName', label: 'From Tax Area' },
      { key: 'toTaxAreaName', label: 'To Tax Area' },
      { key: 'type', label: 'Type' },
      { key: 'isReco', label: 'Reconciliation' },
      { key: 'recoDate', label: 'Reconciliation Date' },
      { key: 'createdBy', label: 'Created By' },
      { key: 'createdDate', label: 'Created Date' }
    ]);
  }

  /** TDS Ledger — matches Blazor GetEntryPostingData("TDSLedger") */
  onTdsLedger(): void {
    this.closeActions();
    this.openPostingModal('TDSLedger', 'TDS Ledger', [
      { key: 'documentType', label: 'Document Type' },
      { key: 'postingDate', label: 'Posting Date' },
      { key: 'documentDate', label: 'Document Date' },
      { key: 'invoiceNumber', label: 'Invoice No' },
      { key: 'purposeOrProductName', label: 'Purpose / Product Name' },
      { key: 'rate', label: 'Rate', align: 'right' },
      { key: 'totalAmount', label: 'Total Amount', align: 'right' },
      { key: 'tdS_TCSSection', label: 'TDS / TCS Section' },
      { key: 'tdS_TCSRatePercent', label: 'TDS Rate %', align: 'right' },
      { key: 'tdS_TCSAmount', label: 'TDS Amount', align: 'right' },
      { key: 'tdS_TCSSurchargePercent', label: 'Surcharge %', align: 'right' },
      { key: 'tdS_TCSCessPercent', label: 'Cess %', align: 'right' },
      { key: 'tdS_TCSSurchargeAmount', label: 'Surcharge Amount', align: 'right' },
      { key: 'qty', label: 'Quantity', align: 'right' },
      { key: 'isRecon', label: 'Reconciliation' },
      { key: 'recoDate', label: 'Reconciliation Date' },
      { key: 'createdBy', label: 'Created By' },
      { key: 'createdDate', label: 'Created Date' }
    ]);
  }

  private openPostingModal(applicableFor: string, title: string, columns: PostingColumn[]): void {
    this.postingModalType = applicableFor;
    this.postingModalTitle = title;
    this.postingColumns = columns;
    this.postingData = [];
    this.postingLoading = true;
    this.showPostingModal = true;
    this.cdr.detectChanges();

    this.purchaseService.getPostingData({
      voucherNo: this.master.voucherNo,
      voucherTypeId: this.master.voucherTypeId ?? 0,
      masterId: this.master.purchaseMasterId,
      applicableFor,
      documentType: 'Purchase Invoice'
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.postingData = res.data ?? [];
          } else {
            this.notify.error(res?.message || 'Failed to load posting data');
            this.postingData = [];
          }
          this.postingLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load posting data');
          this.postingData = [];
          this.postingLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  closePostingModal(): void {
    this.showPostingModal = false;
    this.postingData = [];
    this.cdr.detectChanges();
  }

  getCellValue(row: any, key: string): string {
    const val = row?.[key];
    if (val == null || val === '') return '';
    if (typeof val === 'boolean') return val ? 'Yes' : 'No';
    if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
      return this.formatDateTime(val);
    }
    return String(val);
  }

  /** Short Close — matches Blazor ChangeStatus("ShortClose") */
  onShortClose(): void {
    this.closeActions();
    this.openConfirm('Short Close', 'Are you sure you want to Short Close this Purchase Invoice?', () => {
      this.executeStatusChange('ShortClose');
    });
  }

  /** Re-Open — matches Blazor ChangeStatus("Open") */
  onReOpen(): void {
    this.closeActions();
    this.openConfirm('Re-Open', 'Are you sure you want to Re-Open this Purchase Invoice?', () => {
      this.executeStatusChange('Open');
    });
  }

  private executeStatusChange(status: string): void {
    this.purchaseService.changeStatus(this.master.purchaseMasterId, status)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.notify.success('Updated Successfully');
            this.loadViewData();
          } else {
            this.notify.error(res?.message || 'An Error Occurred');
          }
        },
        error: () => {
          this.notify.error('An Error Occurred');
        }
      });
  }

  goBack(): void {
    this.router.navigate(['/app/purchase/invoice']);
  }
}
