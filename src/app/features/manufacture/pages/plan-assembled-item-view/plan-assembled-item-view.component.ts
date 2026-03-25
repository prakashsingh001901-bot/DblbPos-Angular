import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PlanAssembledItemService } from '../../services/plan-assembled-item.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

/**
 * Plan Assembled Item View — matches Blazor PlanAssembledItemDetailsPage.razor
 * Read-only view with company info, line items, actions dropdown
 * Actions: Create Copy, Edit (if not Closed & no pending releases), Print, PDF, Attributes, Create Release Order, Issue Request
 */
@Component({
  selector: 'app-plan-assembled-item-view',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './plan-assembled-item-view.component.html',
  styleUrls: ['./plan-assembled-item-view.component.scss']
})
export class PlanAssembledItemViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  planId = 0;

  // View data
  master: any = null;
  details: any[] = [];
  company: any = {};
  hasAttributes = false;
  hasPendingRelease = false;
  hasOpenRelease = false;

  // Actions dropdown
  showActionsDropdown = false;

  // Release modal
  showReleaseModal = false;
  releaseQuantity = 0;

  // Copy confirm modal
  showCopyConfirm = false;

  @HostListener('document:keydown.escape')
  onEscKey(): void {
    if (this.showReleaseModal) this.closeReleaseModal();
    if (this.showCopyConfirm) this.showCopyConfirm = false;
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private planService: PlanAssembledItemService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.planId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (this.planId > 0) {
      this.loadView();
    } else {
      this.notify.error('Invalid Plan Assembled Item ID.');
      this.router.navigate(['/app/plan-assembled-item']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadView(): void {
    this.isLoading = true;
    this.planService.getView(this.planId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          const d = res.data;
          this.master = d.master ?? {};
          this.details = d.details ?? [];
          this.company = d.company ?? {};
          this.hasAttributes = d.hasAttributes ?? false;
          this.hasPendingRelease = d.hasPendingRelease ?? false;
          this.hasOpenRelease = d.hasOpenRelease ?? false;
        } else {
          this.notify.error(res?.message ?? 'Plan Assembled Item not found.');
          this.master = null;
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.master = null;
        this.notify.error('Failed to load Plan Assembled Item.');
        this.cdr.detectChanges();
      }
    });
  }

  // ── Actions ──
  toggleActions(): void { this.showActionsDropdown = !this.showActionsDropdown; }
  closeActions(): void { this.showActionsDropdown = false; }

  goBack(): void {
    this.router.navigate(['/app/plan-assembled-item']);
  }

  onEdit(): void {
    this.closeActions();
    if (this.hasPendingRelease) {
      this.notify.error('Cannot Edit because Releases are Created.');
      return;
    }
    this.router.navigate(['/app/plan-assembled-item/edit', this.planId]);
  }

  onPrint(): void {
    this.closeActions();
    window.print();
  }

  onPrintPdf(): void {
    this.closeActions();
    window.print();
  }

  onShowAttributes(): void {
    this.closeActions();
    if (!this.hasAttributes) {
      this.notify.warning('Attribute Info not found.');
      return;
    }
    // Attributes modal — coming soon
    this.notify.info('Attribute details feature coming soon.');
  }

  onCreateReleaseOrder(): void {
    this.closeActions();
    if (this.hasOpenRelease) {
      this.notify.error('Open Release Already Exists. Cannot Create New Release.');
      return;
    }
    if ((this.master?.availableQty ?? 0) <= 0) {
      this.notify.error('No Qty left to Create Release.');
      return;
    }
    this.releaseQuantity = 0;
    this.showReleaseModal = true;
  }

  confirmRelease(): void {
    const availableQty = this.master?.availableQty ?? 0;
    if (availableQty <= 0) {
      this.notify.error('No Qty left to Create Release.');
      return;
    }
    if (this.releaseQuantity > availableQty) {
      this.notify.error('Input Quantity Cannot be greater than Available Qty.');
      return;
    }
    if (this.releaseQuantity <= 0) {
      this.notify.error('Input Quantity Cannot be less or equal to 0.');
      return;
    }
    this.showReleaseModal = false;
    // Navigate to release assembled item add page using router state (not query params)
    this.router.navigate(['/app/assembled-item/add'], {
      state: {
        planId: this.planId,
        qty: this.releaseQuantity
      }
    });
  }

  closeReleaseModal(): void {
    this.showReleaseModal = false;
    this.releaseQuantity = 0;
  }

  onCreateCopy(): void {
    this.closeActions();
    this.showCopyConfirm = true;
  }

  confirmCopy(): void {
    this.showCopyConfirm = false;
    this.router.navigate(['/app/plan-assembled-item/add'], {
      queryParams: { copyFrom: this.planId }
    });
  }

  onIssueRequest(): void {
    this.closeActions();
    this.router.navigate(['/app/MaterialRequisition/add'], {
      queryParams: {
        sourceType: 'AssembledItemPlan',
        sourceId: this.planId
      }
    });
  }

  formatDate(date: string | null): string {
    if (!date) return '—';
    try {
      const d = new Date(date);
      return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return date;
    }
  }
}
