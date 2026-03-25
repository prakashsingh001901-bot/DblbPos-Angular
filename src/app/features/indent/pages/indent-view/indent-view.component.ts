import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { IndentService } from '../../services/indent.service';
import { NotificationService } from '@core/services/notification.service';

/**
 * Indent View — matches Blazor IndentViewPage.razor
 *
 * Data sections: Employee Info | Company Info | Order Info
 * Line items table: ProductName, Type, NonInventory, Proposed Vendor, Bin, Qty, Invoiced Qty, Unit, Price, Total
 * Totals: SubTotal, Taxable Total, Tax Amount, Net Amount, Round Off, Grand Total
 * Footer: Amount In Words, Comment, Created by
 *
 * Actions (conditional on status + employee):
 *   - Edit (Draft + employeeId match → confirm then navigate)
 *   - Submit (Draft + employeeId match → status update)
 *   - Approve / Reject (Submitted + managerId match → remarks modal for approve/reject)
 *   - Indent Print, Print Details, PDF (always)
 */
@Component({
  selector: 'app-indent-view',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './indent-view.component.html',
  styleUrls: ['./indent-view.component.scss']
})
export class IndentViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  indentId = 0;

  // Data
  master: any = null;
  details: any[] = [];
  company: any = {};
  employee: any = null;

  // UI state
  showActionsDropdown = false;

  // Confirm dialog — matches Blazor ConfirmAction(title, message, onConfirmed)
  showConfirmDialog = false;
  confirmTitle = '';
  confirmMessage = '';
  private confirmCallback: (() => void) | null = null;

  // Remarks modal — matches Blazor showModal for Approve/Reject
  showRemarksModal = false;
  remarksAction = '';
  remarksInput = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private indentService: IndentService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.indentId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.indentId > 0) {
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
    if (this.showRemarksModal) this.closeRemarksModal();
  }

  // ═══════════════════════════════════════════════
  // Data Loading — matches Blazor LoadData()
  // ═══════════════════════════════════════════════

  private loadData(): void {
    this.isLoading = true;
    this.indentService.getViewData(this.indentId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            const d = res.data;
            this.master = d.master;
            this.details = d.details ?? [];
            this.company = d.company ?? {};
            this.employee = d.employee;
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          this.notify.error('Failed to load indent details');
          this.cdr.detectChanges();
        }
      });
  }

  // ═══════════════════════════════════════════════
  // Computed
  // ═══════════════════════════════════════════════

  get currencySymbol(): string {
    return this.company?.currencySymbol || '';
  }

  /** Check if current user is the employee who created the indent */
  get isEmployee(): boolean {
    return !!(this.employee && this.master && this.employee.employeeId === this.master.employeeId);
  }

  /** Check if current user is the manager for this indent */
  get isManager(): boolean {
    return !!(this.employee && this.master && this.employee.employeeId === this.master.managerId);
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

  /** Edit — matches Blazor ConfirmAction("Confirmation", "Do you want to edit...") → OnEditConfirmed → RedirectToEdit */
  onEdit(): void {
    this.closeActions();
    this.openConfirm('Confirmation', 'Do you want to edit this Indent?', () => {
      if (this.master?.status === 'Draft') {
        this.router.navigate(['/app/indent/edit', this.master.indentId]);
      } else {
        this.notify.error('Cannot edit as status is not Draft');
      }
    });
  }

  /** Submit — matches Blazor SubmitOrderStatus("Submitted") */
  onSubmit(): void {
    this.closeActions();
    this.changeStatus('Submitted');
  }

  /** Approve — matches Blazor OpenModal("Approved") */
  onApprove(): void {
    this.closeActions();
    this.openRemarksModal('Approved');
  }

  /** Reject — matches Blazor OpenModal("Rejected") */
  onReject(): void {
    this.closeActions();
    this.openRemarksModal('Rejected');
  }

  /** Print Details */
  onPrintDetails(): void {
    this.closeActions();
    window.print();
  }

  /** PDF — matches Blazor PrintDiv() */
  onPdf(): void {
    this.closeActions();
    const element = document.getElementById('printable-form');
    if (!element) return;

    import('html2pdf.js').then((html2pdfModule: any) => {
      const html2pdf = html2pdfModule.default || html2pdfModule;
      const opt = {
        margin: [0.5, 0.5, 0.5, 0.5],
        filename: `Indent-${this.master?.indentNo || 'Print'}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true, scrollX: 0, scrollY: -window.scrollY, backgroundColor: '#fff' },
        jsPDF: { unit: 'in', format: 'a3', orientation: 'portrait' }
      };
      html2pdf().set(opt).from(element).save();
    });
  }

  // ═══════════════════════════════════════════════
  // Remarks Modal — matches Blazor showModal + ConfirmAction()
  // ═══════════════════════════════════════════════

  private openRemarksModal(action: string): void {
    this.remarksAction = action;
    this.remarksInput = '';
    this.showRemarksModal = true;
  }

  closeRemarksModal(): void {
    this.showRemarksModal = false;
    this.remarksAction = '';
    this.remarksInput = '';
  }

  /** Confirm remarks — matches Blazor ConfirmAction() with rejection remarks validation */
  confirmRemarks(): void {
    if (this.remarksAction === 'Rejected' && !this.remarksInput.trim()) {
      this.notify.error('Enter Remarks.');
      return;
    }
    this.changeStatus(this.remarksAction, this.remarksInput.trim() || undefined);
    this.closeRemarksModal();
  }

  // ═══════════════════════════════════════════════
  // Status Change — matches Blazor CallStatusUpdate
  // ═══════════════════════════════════════════════

  private changeStatus(status: string, comments?: string): void {
    this.indentService.updateStatus(this.indentId, status, comments)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success) {
            this.notify.success(res.message || 'Updated Successfully');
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
    this.router.navigate(['/app/indent-list']);
  }
}
