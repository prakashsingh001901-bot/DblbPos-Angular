import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MaterialRequisitionService } from '../../services/material-requisition.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

@Component({
  selector: 'app-material-requisition-view',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './material-requisition-view.component.html',
  styleUrls: ['./material-requisition-view.component.scss']
})
export class MaterialRequisitionViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  requisitionId = 0;

  master: any = null;
  details: any[] = [];
  company: any = {};

  // Actions
  showActionsMenu = false;
  canEdit = false;
  canDelete = false;

  // Remarks modal (for Complete/Reject)
  showRemarksModal = false;
  modalAction = ''; // 'Complete' | 'Reject'
  remarksInput = '';
  isActionProcessing = false;

  // Delete modal
  showDeleteModal = false;
  isDeleting = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private materialRequisitionService: MaterialRequisitionService,
    private notification: NotificationService,
    private permission: PermissionService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.requisitionId = Number(this.route.snapshot.paramMap.get('id')) || 0;
    this.canEdit = this.permission.canEdit('Material Requisition');
    this.canDelete = this.permission.canDelete('Material Requisition');
    this.loadView();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadView(): void {
    this.materialRequisitionService.getView(this.requisitionId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            this.master = res.data.master;
            this.details = res.data.details || [];
            this.company = res.data.company || {};
          } else {
            this.notification.error(res?.message || 'Material requisition not found.');
          }
          this.isLoadingPage = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load material requisition.');
          this.isLoadingPage = false;
        }
      });
  }

  goBack(): void {
    this.router.navigate(['/app/MaterialRequisition']);
  }

  toggleActions(): void {
    this.showActionsMenu = !this.showActionsMenu;
  }

  closeActions(): void {
    this.showActionsMenu = false;
  }

  // ── Print ──
  onPrint(): void {
    this.closeActions();
    window.print();
  }

  onPrintPdf(): void {
    this.closeActions();
    const el = document.getElementById('printable-form');
    if (!el) return;
    import('html2pdf.js').then((html2pdfModule: any) => {
      const html2pdf = html2pdfModule.default ?? html2pdfModule;
      const opt = {
        margin: [10, 10, 10, 10],
        filename: `MaterialRequisition_${this.master?.voucherNo || ''}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };
      html2pdf().set(opt).from(el).save();
    }).catch(() => {
      this.notification.error('PDF generation failed. Please try Print instead.');
    });
  }

  // ── Workflow actions ──
  openRemarksModal(action: string): void {
    this.closeActions();
    this.modalAction = action;
    this.remarksInput = '';
    this.showRemarksModal = true;
  }

  closeRemarksModal(): void {
    this.showRemarksModal = false;
    this.modalAction = '';
    this.remarksInput = '';
  }

  confirmAction(): void {
    if (this.modalAction === 'Reject' && !this.remarksInput.trim()) {
      this.notification.error('Please enter remarks.');
      return;
    }

    this.isActionProcessing = true;
    const type = this.modalAction === 'Complete' ? 'Completed' : 'Rejected';

    this.materialRequisitionService.approveOrReject({
      materialIssueMasterId: this.requisitionId,
      type,
      remarks: this.remarksInput
    })
    .pipe(takeUntil(this.destroy$))
    .subscribe({
      next: (res) => {
        this.isActionProcessing = false;
        this.closeRemarksModal();
        if (res?.success) {
          this.notification.success(res.message || `${type} successfully.`);
          this.router.navigate(['/app/MaterialRequisition']);
        } else {
          this.notification.error(res?.message || `Failed to ${type.toLowerCase()}.`);
        }
      },
      error: () => {
        this.isActionProcessing = false;
        this.notification.error('An error occurred.');
      }
    });
  }

  // ── Delete ──
  confirmDelete(): void {
    this.closeActions();
    this.showDeleteModal = true;
  }

  cancelDelete(): void {
    this.showDeleteModal = false;
  }

  deleteRequisition(): void {
    this.isDeleting = true;
    this.materialRequisitionService.delete(this.requisitionId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isDeleting = false;
          this.showDeleteModal = false;
          if (res?.success) {
            this.notification.success(res.message || 'Deleted successfully.');
            this.router.navigate(['/app/MaterialRequisition']);
          } else {
            this.notification.error(res?.message || 'Failed to delete.');
          }
        },
        error: () => {
          this.isDeleting = false;
          this.showDeleteModal = false;
          this.notification.error('Failed to delete.');
        }
      });
  }

  // ── Helpers ──
  formatDate(val: string): string {
    if (!val) return '';
    return new Date(val).toLocaleDateString('en-CA');
  }

  formatDateTime(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return `${d.toLocaleDateString('en-CA')} ${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
  }

  getStatusClass(): string {
    if (!this.master?.status) return '';
    const s = this.master.status;
    if (s === 'Completed') return 'status-completed';
    if (s === 'Issued') return 'status-issued';
    if (s === 'Rejected' || s === 'Cancelled') return 'status-rejected';
    if (s === 'Open') return 'status-open';
    if (s === 'Draft') return 'status-draft';
    return '';
  }

  getIssuerRemarks(): string {
    if (!this.master) return '';
    return this.master.issuedRemarks || this.master.cancelledRemarks || '';
  }
}
