import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { NotificationService } from '@core/services/notification.service';

/**
 * Purchase Order View — matches Blazor PurchaseOrderViewPage.razor
 *
 * Data sections: Supplier Info | Company Info | Order Info
 * Line items table: Product, Type, NonInventory, Qty, InvoicedQty, TesterQty?, TesterInvoicedQty?, FocQty?, FocInvoicedQty?, Unit, Price, Discount, Tax, Total
 * Totals: SubTotal, FlatDiscount, TaxableTotal, AdvanceTax breakdown, TaxAmount, RoundOff, GrandTotal
 * Footer: Amount In Words, Notes, Attributes, Audit info
 *
 * Actions (conditional on approvalWorkflow and status):
 *   - Create Copy
 *   - Edit (with restrictions)
 *   - Convert to Purchase Invoice
 *   - Send For Approval / Approve (workflow)
 *   - Short Close / Re-Open
 *   - Print Details / PDF
 */
@Component({
  selector: 'app-purchase-order-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './purchase-order-view.component.html',
  styleUrls: ['./purchase-order-view.component.scss']
})
export default class PurchaseOrderViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  orderId = 0;

  // Data
  master: any = null;
  masterView: any = null;
  details: any[] = [];
  company: any = {};
  warehouse: any = null;
  advanceTaxLedgerList: any[] = [];
  roundOffAmount = 0;
  amountInWords = '';
  showTesterQtyColumn = false;
  showFOCQtyColumn = false;
  alreadySavedProductList: any[] = [];
  approvalWorkflow = false;

  // UI state
  showActionsDropdown = false;
  showConfirmDialog = false;
  confirmTitle = '';
  confirmMessage = '';
  private confirmCallback: (() => void) | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private orderService: PurchaseOrderService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.orderId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.orderId > 0) {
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
    this.orderService.getViewData(this.orderId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            const d = res.data;
            this.master = d.master;
            this.masterView = d.masterView;
            this.details = d.details ?? [];
            this.company = d.company ?? {};
            this.warehouse = d.warehouse;
            this.approvalWorkflow = d.warehouse?.approvalWorkflow ?? false;
            this.advanceTaxLedgerList = (d.advanceTaxLedgerList ?? [])
              .sort((a: any, b: any) => (a.taxComponent || '').localeCompare(b.taxComponent || ''));
            this.roundOffAmount = d.roundOffAmount ?? 0;
            this.amountInWords = d.amountInWords ?? '';
            this.showTesterQtyColumn = d.showTesterQtyColumn ?? false;
            this.showFOCQtyColumn = d.showFOCQtyColumn ?? false;
            this.alreadySavedProductList = d.alreadySavedProductList ?? [];

            // Update invoiced qty from already saved data
            this.updateInvoicedQuantities();
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          this.notify.error('Failed to load order details');
          this.cdr.detectChanges();
        }
      });
  }

  /** Update invoiced quantities — matches Blazor UpdateInvoicedQuantitiesFromPosted lines 828-858 */
  private updateInvoicedQuantities(): void {
    let shouldUpdateStatus = false;

    for (const product of this.details) {
      const saved = this.alreadySavedProductList.filter(
        (x: any) => x.purchaseOrderDetailsId === product.purchaseOrderDetailsId);
      product.invoicedQty = saved.reduce((s: number, x: any) => s + (x.qty || 0), 0);
      product.invoicedFocQty = saved.reduce((s: number, x: any) => s + (x.focQty || 0), 0);
      product.invoicedTesterQty = saved.reduce((s: number, x: any) => s + (x.testerQty || 0), 0);

      // Check if any quantity is not fully invoiced
      if (product.invoicedQty < product.qty ||
          product.invoicedFocQty < product.focQty ||
          product.invoicedTesterQty < product.testerQty) {
        shouldUpdateStatus = true;
      }
    }

    // Auto-change status to "Open" if quantities remain — matches Blazor lines 853-856
    if (shouldUpdateStatus && this.master.status !== 'ShortClose') {
      this.orderService.updateStatus(this.master.purchaseOrderId, 'Open')
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            if (res.success) {
              this.master.status = 'Open';
              this.cdr.detectChanges();
            }
          }
        });
    }
  }

  // ═══════════════════════════════════════════════
  // Computed
  // ═══════════════════════════════════════════════

  get totalColumns(): number {
    let cols = 10;
    if (this.showTesterQtyColumn) cols += 2;
    if (this.showFOCQtyColumn) cols += 2;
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

  /** Create Copy — matches Blazor OnCopyConfirmed */
  onCreateCopy(): void {
    this.closeActions();
    this.openConfirm('Confirmation',
      'Do you want to create a new Purchase Order from this Purchase Order?',
      () => this.router.navigate(['/app/purchase/order/add'], { queryParams: { copyFrom: this.master.purchaseOrderId } }));
  }

  /** Edit — matches Blazor RedirectToEdit lines 724-785 */
  onEdit(): void {
    this.closeActions();
    this.openConfirm('Confirmation', 'Do you want to edit this Purchase Order?', () => {
      const status = this.master?.status;
      if (status === 'Partial') {
        this.notify.error('Cannot edit, Invoice is already created');
      } else if (status === 'Complete') {
        this.notify.error('Cannot edit, Status is Completed');
      } else if (status === 'ShortClose') {
        this.notify.error('Cannot edit, Re Open and try again');
      } else if (status === 'Open' || status === 'Approved') {
        if (this.master?.migrationId > 0) {
          this.notify.error('Cannot edit a Migration Order');
        } else {
          this.router.navigate(['/app/purchase/order/edit', this.master.purchaseOrderId]);
        }
      } else {
        this.notify.error('Cannot edit this order');
      }
    });
  }

  /** Convert to PI — matches Blazor ConvertToPurchaseInvoice lines 786-827 */
  onConvertToPI(): void {
    this.closeActions();
    const status = this.master?.status;
    if (status === 'Open' || status === 'Partial') {
      this.openConfirm('Confirmation',
        'Do you want to convert this Purchase Order to a Purchase Invoice?',
        () => {
          this.orderService.checkConvertToInvoice(this.master.purchaseOrderId)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: (res: any) => {
                if (res.success && res.data?.canConvert !== false) {
                  this.router.navigate(['/app/purchase/invoice', this.master.purchaseOrderId]);
                } else {
                  this.notify.error(res.data?.message || res.message || 'No Qty Left to Convert into Invoice');
                }
              },
              error: () => this.notify.error('Failed to check conversion')
            });
        });
    } else if (status === 'ShortClose') {
      this.notify.error('ShortClose, Cannot convert to invoice');
    } else if (status === 'Complete') {
      this.notify.error('Completed, Cannot convert to invoice');
    }
  }

  /** Send For Approval — matches Blazor UpdateOrderStatus("Pending Approval") */
  onSendForApproval(): void {
    this.closeActions();
    this.changeStatus('Pending Approval');
  }

  /** Approve — matches Blazor UpdateOrderStatus("Approved") */
  onApprove(): void {
    this.closeActions();
    this.changeStatus('Approved');
  }

  /** Short Close — matches Blazor ChangeStatus("ShortClose") */
  onShortClose(): void {
    this.closeActions();
    this.openConfirm('Short Close',
      'Are you sure you want to Short Close this Purchase Order?',
      () => this.changeStatus('ShortClose'));
  }

  /** Re-Open — matches Blazor ChangeStatus("Open") */
  onReOpen(): void {
    this.closeActions();
    this.openConfirm('Re-Open',
      'Are you sure you want to Re-Open this Purchase Order?',
      () => this.changeStatus('Open'));
  }

  /** Print Details */
  onPrintDetails(): void {
    this.closeActions();
    window.print();
  }

  /** PDF */
  onPdf(): void {
    this.closeActions();
    const element = document.getElementById('printable-form');
    if (!element) return;

    import('html2pdf.js').then((html2pdfModule: any) => {
      const html2pdf = html2pdfModule.default || html2pdfModule;
      const opt = {
        margin: [0.5, 0.5, 0.5, 0.5],
        filename: `PO-${this.master?.voucherNo || 'Print'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: -window.scrollY, backgroundColor: '#fff' },
        jsPDF: { unit: 'in', format: 'a3', orientation: 'portrait' }
      };
      html2pdf().set(opt).from(element).save();
    });
  }

  // ═══════════════════════════════════════════════
  // Status Change — matches Blazor UpdateOrderStatus + ChangeStatus
  // ═══════════════════════════════════════════════

  private changeStatus(status: string): void {
    this.orderService.updateStatus(this.master.purchaseOrderId, status)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success) {
            this.notify.success('Updated Successfully');
            this.loadData();
          } else {
            this.notify.error(res.message || 'Unable to Update');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('An Error Occurred');
          this.cdr.detectChanges();
        }
      });
  }

  goBack(): void {
    this.router.navigate(['/app/purchase/order']);
  }
}
