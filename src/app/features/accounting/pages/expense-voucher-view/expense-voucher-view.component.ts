import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { ExpenseVoucherService } from '../../services/expense-voucher.service';

/**
 * Expense Voucher View — matches Blazor ExpenseVoucherDetailsPage.razor
 *
 * Layout: page-header → view-card (info-row → details table → bottom section)
 * Actions: Draft → Edit/Print/PDF/Approve;  Approved → Print/PDF
 */
@Component({
  selector: 'app-expense-voucher-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './expense-voucher-view.component.html',
  styleUrls: ['./expense-voucher-view.component.scss']
})
export class ExpenseVoucherViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  viewId = 0;

  // Data from API
  master: any = null;
  company: any = null;
  details: any[] = [];
  amountInWords = '';

  // Expense type/sub-type lookup maps for name resolution
  expenseTypeMap: Map<number, string> = new Map();
  expenseSubTypeMap: Map<number, string> = new Map();

  // UI state
  showActionsDropdown = false;

  // Approve confirmation
  showApproveConfirm = false;
  isApproving = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private evService: ExpenseVoucherService,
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
    this.evService.getViewData(this.viewId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          this.master = d.model;
          this.company = d.company;
          this.details = d.details ?? [];
          this.amountInWords = d.amountInWords ?? '';

          // Build expense type/sub-type maps for name resolution
          if (d.expenseTypes) {
            for (const et of d.expenseTypes) {
              this.expenseTypeMap.set(et.expenseTypeID, et.expenseType);
            }
          }
          if (d.expenseSubTypes) {
            for (const st of d.expenseSubTypes) {
              this.expenseSubTypeMap.set(st.expenseSubtypeID, st.expenseSubtype);
            }
          }

          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load expense voucher details');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  get isDraft(): boolean {
    return (this.master?.status ?? '').toLowerCase() === 'draft';
  }

  get isApproved(): boolean {
    return (this.master?.status ?? '').toLowerCase() === 'approved';
  }

  getExpenseTypeName(id: number): string {
    return this.expenseTypeMap.get(id) || '-';
  }

  getExpenseSubTypeName(id: number): string {
    return this.expenseSubTypeMap.get(id) || '-';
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
    this.router.navigate(['/app/account/expense-voucher']);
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
    this.router.navigate(['/app/account/expense-voucher/edit', this.viewId]);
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
        filename: `EV-${this.master?.voucherNo || 'Print'}.pdf`,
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
    this.evService.approveDraft(this.viewId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isApproving = false;
          this.showApproveConfirm = false;
          const d = res?.data ?? res;
          if (d?.success !== false) {
            this.notify.success('Expense voucher approved successfully');
            this.loadViewData();
          } else {
            this.notify.error(d?.message ?? 'Failed to approve expense voucher');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isApproving = false;
          this.showApproveConfirm = false;
          this.notify.error('Failed to approve expense voucher');
          this.cdr.detectChanges();
        }
      });
  }
}
