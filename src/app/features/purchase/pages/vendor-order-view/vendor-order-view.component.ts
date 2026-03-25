import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { NotificationService } from '@core/services/notification.service';

/**
 * Purchase Order ASN View — matches Blazor PurchaseOrderViewPageASN.razor
 *
 * Vendor portal view of a purchase order showing:
 * - Supplier / Company / Order info sections
 * - Line items with Qty, ASN Qty, Tester Qty/ASN, FOC Qty/ASN, Unit, Price, Discount, Tax, Total
 * - Totals section with SubTotal, Discount, TaxableTotal, AdvanceTax, TaxAmount, RoundOff, GrandTotal
 * - "Create ASN" action that opens modal to enter ASN quantities
 */
@Component({
  selector: 'app-vendor-order-view',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './vendor-order-view.component.html',
  styleUrls: ['./vendor-order-view.component.scss']
})
export class VendorOrderViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  orderId = 0;

  master: any = null;
  company: any = {};
  lineItems: any[] = [];
  advanceTaxLedgers: any[] = [];
  roundOffTax = 0;

  // ASN Modal — matches Blazor Create ASN modal
  showAsnModal = false;
  showConfirmDialog = false;
  asnItems: any[] = [];
  isProcessingAsn = false;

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
    if (this.showConfirmDialog) { this.showConfirmDialog = false; return; }
    if (this.showAsnModal) { this.closeAsnModal(); return; }
  }

  // ═══════════════════════════════════════════════
  // Data Loading — matches Blazor LoadData()
  // ═══════════════════════════════════════════════

  private loadData(): void {
    this.isLoading = true;
    this.orderService.vendorView(this.orderId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            const d = res.data;
            this.master = d.master;
            this.company = d.company ?? {};
            this.lineItems = d.lineItems ?? [];
            this.advanceTaxLedgers = (d.advanceTaxLedgers ?? [])
              .sort((a: any, b: any) => (a.taxComponent || '').localeCompare(b.taxComponent || ''));
            this.roundOffTax = d.roundOffTax ?? 0;
          } else {
            this.master = null;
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

  // ═══════════════════════════════════════════════
  // Computed
  // ═══════════════════════════════════════════════

  get currencySymbol(): string {
    return this.master?.currencySymbol || this.company?.currencySymbol || '';
  }

  get hasRemainingQty(): boolean {
    return this.lineItems.some(
      item => (item.remainingQty ?? 0) > 0 || (item.remainingFocQty ?? 0) > 0 || (item.remainingTesterQty ?? 0) > 0
    );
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

  goBack(): void {
    this.router.navigate(['/app/purchase-asn/order']);
  }

  // ═══════════════════════════════════════════════
  // ASN Modal — matches Blazor OnClickCreateASN + ConfirmASN
  // ═══════════════════════════════════════════════

  onCreateAsn(): void {
    if (!this.hasRemainingQty) {
      this.notify.error('No Remaining Qty left');
      return;
    }
    // Populate ASN items from line items
    this.asnItems = this.lineItems.map(item => ({
      ...item,
      qtyForASN: 0,
      testerQtyForASN: 0,
      focQtyForASN: 0
    }));
    this.showAsnModal = true;
    this.cdr.detectChanges();
  }

  closeAsnModal(): void {
    this.showAsnModal = false;
    this.showConfirmDialog = false;
    this.asnItems = [];
  }

  /** Validate ASN quantities and show confirm — matches Blazor OnClickConfirmASN */
  onClickConfirmAsn(): void {
    for (const item of this.asnItems) {
      if ((item.qtyForASN ?? 0) > (item.remainingQty ?? 0)) {
        this.notify.error('Qty cannot be greater than remaining Qty');
        return;
      }
      if ((item.focQtyForASN ?? 0) > (item.remainingFocQty ?? 0)) {
        this.notify.error('Foc Qty cannot be greater than remaining Foc Qty');
        return;
      }
      if ((item.testerQtyForASN ?? 0) > (item.remainingTesterQty ?? 0)) {
        this.notify.error('Tester Qty cannot be greater than remaining Tester Qty');
        return;
      }
    }

    const itemsWithQty = this.asnItems.filter(
      item => (item.qtyForASN ?? 0) > 0 || (item.focQtyForASN ?? 0) > 0 || (item.testerQtyForASN ?? 0) > 0
    );

    if (itemsWithQty.length === 0) {
      this.notify.error('No item with valid Qty');
      return;
    }

    this.showConfirmDialog = true;
  }

  /** Navigate to ASN add page — matches Blazor ConfirmASN navigating to /app/purchase/asn/add */
  confirmAsn(): void {
    this.showConfirmDialog = false;
    const itemsWithQty = this.asnItems.filter(
      item => (item.qtyForASN ?? 0) > 0 || (item.focQtyForASN ?? 0) > 0 || (item.testerQtyForASN ?? 0) > 0
    );

    this.closeAsnModal();

    // Navigate to ASN add page with data via router state — matches Blazor ConfirmASN
    this.router.navigate(['/app/purchase/asn/add'], {
      state: {
        purchaseOrderId: this.master.purchaseOrderId,
        asnItems: itemsWithQty
      }
    });
  }

  cancelConfirm(): void {
    this.showConfirmDialog = false;
  }
}
