import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { ReceiveVoucherService } from '../../services/receive-voucher.service';

/**
 * Receive Voucher View — matches Blazor ReceiveVoucherDetailsPage.razor
 *
 * Layout: page-header → view-card (info-row: Paid To / Company / Receipt Details → table → bottom section)
 * Actions: Draft → Edit/Print/PDF/Approve;  Approved → Edit/Print/PDF
 */
@Component({
  selector: 'app-receive-voucher-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './receive-voucher-view.component.html',
  styleUrls: ['./receive-voucher-view.component.scss']
})
export class ReceiveVoucherViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  viewId = 0;

  // Data from API
  model: any = null;
  master: any = null;
  company: any = null;
  receiptDetails: any[] = [];
  amountInWords = '';

  // UI state
  showActionsDropdown = false;

  // Approve confirmation
  showApproveConfirm = false;
  isApproving = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private rvService: ReceiveVoucherService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.viewId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.viewId > 0) {
      this.loadViewData();
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  @HostListener('document:keydown.escape')
  onEscKey(): void {
    if (this.showApproveConfirm) this.showApproveConfirm = false;
  }

  private loadViewData(): void {
    this.isLoading = true;
    this.rvService.getViewData(this.viewId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.model = d.model;
          this.master = d.master;
          this.company = d.company;
          this.receiptDetails = d.receiptDetails ?? [];
          this.amountInWords = d.amountInWords ?? '';
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load receive voucher details');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  get isDraft(): boolean {
    return (this.model?.status ?? '').toLowerCase() === 'draft';
  }

  get isApproved(): boolean {
    return (this.model?.status ?? '').toLowerCase() === 'approved';
  }

  get totalAmount(): number {
    return this.receiptDetails.reduce((sum, x) => sum + (x.totalAmount || 0), 0);
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
  }

  formatAmount(val: number): string {
    return (val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  goBack(): void {
    this.router.navigate(['/app/account/receive-Voucher']);
  }

  toggleActions(): void {
    this.showActionsDropdown = !this.showActionsDropdown;
  }

  closeActions(): void {
    this.showActionsDropdown = false;
  }

  // ── Actions ──

  onEdit(): void {
    this.closeActions();
    this.router.navigate(['/app/account/receive-Voucher/edit', this.viewId]);
  }

  onPrintDetails(): void {
    this.closeActions();
    window.print();
  }

  onPrintPdf(): void {
    this.closeActions();
    const element = document.getElementById('printable-form');
    if (!element) return;

    import('html2pdf.js').then((html2pdfModule: any) => {
      const html2pdf = html2pdfModule.default || html2pdfModule;
      const opt = {
        margin: [0.5, 0.5, 0.5, 0.5],
        filename: `RV-${this.model?.voucherNo || 'Print'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: -window.scrollY, backgroundColor: '#fff' },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'portrait' }
      };
      html2pdf().set(opt).from(element).save();
    });
  }

  /** Approve — matches Blazor OpenDeleteDialog → ApprovedOk */
  onApprove(): void {
    this.closeActions();
    this.showApproveConfirm = true;
  }

  approveConfirmed(): void {
    this.isApproving = true;
    this.rvService.approveDraft(this.viewId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isApproving = false;
          this.showApproveConfirm = false;
          if (res?.success) {
            this.notify.success('Receive voucher approved successfully');
            this.loadViewData();
          } else {
            this.notify.error(res?.message || 'Failed to approve receive voucher');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isApproving = false;
          this.showApproveConfirm = false;
          this.cdr.detectChanges();
        }
      });
  }
}
