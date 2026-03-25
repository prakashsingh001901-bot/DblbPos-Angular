import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { SupplierPaymentService } from '../../services/supplier-payment.service';

/**
 * Supplier Advance Payment View — matches Blazor SupplierAdvancePaymentDetailsPage.razor
 *
 * Layout: Single card with header → info row (3-col with Remaining Amount) → details table → amount in words + notes
 * Actions: Draft: Print/PDF/Approve; Approved: Print/PDF/Allocate Invoices (if not Completed)/Ledger Posting
 */
@Component({
  selector: 'app-supplier-advance-payment-view',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './supplier-advance-payment-view.component.html',
  styleUrls: ['./supplier-advance-payment-view.component.scss']
})
export class SupplierAdvancePaymentViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  paymentId = 0;

  // Data from API
  master: any = null;
  model: any = null;
  company: any = null;
  paymentDetails: any[] = [];
  amountInWords = '';

  // UI state
  showActionsDropdown = false;

  // Approve confirmation
  showApproveConfirm = false;
  isApproving = false;

  // Posting modal state
  showPostingModal = false;
  postingModalTitle = '';
  postingData: any[] = [];
  postingColumns: { key: string; label: string; align?: 'left' | 'center' | 'right' }[] = [];
  postingLoading = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private paymentService: SupplierPaymentService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.paymentId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.paymentId > 0) {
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
    if (this.showApproveConfirm) this.showApproveConfirm = false;
  }

  private loadViewData(): void {
    this.isLoading = true;
    this.paymentService.getAdvanceViewData(this.paymentId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.master = d.master;
          this.model = d.model;
          this.company = d.company;
          this.paymentDetails = d.paymentDetails ?? [];
          this.amountInWords = d.amountInWords ?? '';
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load advance payment details');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  get isDraft(): boolean {
    return (this.master?.status ?? '').toLowerCase() === 'draft';
  }

  get isApproved(): boolean {
    const s = (this.master?.status ?? '').toLowerCase();
    return s === 'posted' || s === 'approved' || s === 'paid' || s === 'partial';
  }

  get linkedToInvoice(): string {
    return this.model?.linkedToInvoice ?? '';
  }

  get canAllocate(): boolean {
    return this.isApproved && this.linkedToInvoice !== 'Completed';
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  goBack(): void {
    this.router.navigate(['/app/purchases/advance-payments-made']);
  }

  toggleActions(): void {
    this.showActionsDropdown = !this.showActionsDropdown;
  }

  closeActions(): void {
    this.showActionsDropdown = false;
  }

  // ── Action Handlers ──

  onPrintDetails(): void {
    this.closeActions();
    const el = document.getElementById('printable-form');
    if (!el) return;
    const w = window.open('', '_blank');
    if (!w) return;
    w.document.write(`<html><head><title>Supplier Advance Payment</title>
      <style>body{font-family:Arial,sans-serif;padding:20px;font-size:13px}
      table{width:100%;border-collapse:collapse;margin-top:15px}
      th,td{border:1px solid #ddd;padding:8px;text-align:left}
      th{background:#f5f5f5;font-weight:600}.text-right{text-align:right}
      .info-row{display:flex;gap:20px;margin-bottom:15px}
      .info-col{flex:1}.info-title{font-weight:bold;margin-bottom:5px;color:#4a4a4a}
      .info-line{margin:2px 0;font-size:12px}</style></head><body>${el.innerHTML}</body></html>`);
    w.document.close();
    w.print();
  }

  onPrintPdf(): void {
    this.onPrintDetails();
  }

  onApprove(): void {
    this.closeActions();
    this.showApproveConfirm = true;
  }

  approveConfirmed(): void {
    this.isApproving = true;
    this.paymentService.approveAdvanceDraft(this.paymentId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isApproving = false;
          this.showApproveConfirm = false;
          const d = res?.data ?? res;
          if (d?.success) {
            this.notify.success('Advance payment approved successfully');
            this.loadViewData();
          } else {
            this.notify.error(d?.message ?? 'Failed to approve');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isApproving = false;
          this.showApproveConfirm = false;
          this.notify.error('Failed to approve advance payment');
          this.cdr.detectChanges();
        }
      });
  }

  onLedgerPosting(): void {
    this.closeActions();
    this.postingModalTitle = 'Ledger Posting';
    this.postingLoading = true;
    this.showPostingModal = true;
    this.postingColumns = [
      { key: 'ledgerName', label: 'Ledger Name' },
      { key: 'debit', label: 'Debit', align: 'right' },
      { key: 'credit', label: 'Credit', align: 'right' }
    ];

    this.paymentService.getLedgerPosting(this.master.voucherNo, this.master.voucherTypeId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.postingData = res?.data ?? res ?? [];
          this.postingLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.postingData = [];
          this.postingLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  closePostingModal(): void {
    this.showPostingModal = false;
    this.postingData = [];
  }
}
