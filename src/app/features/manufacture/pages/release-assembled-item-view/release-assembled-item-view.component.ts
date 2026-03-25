import { Component, OnInit, OnDestroy, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ReleaseAssembledItemService } from '../../services/release-assembled-item.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

/**
 * Release Assembled Item View — matches Blazor ReleaseAssembledItemDetailsPage.razor
 * Read-only view with company info, line items, actions dropdown
 * Actions: Create Copy, Edit (if not Closed), Print, PDF, Complete, Attributes, Issue Request
 */
@Component({
  selector: 'app-release-assembled-item-view',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './release-assembled-item-view.component.html',
  styleUrls: ['./release-assembled-item-view.component.scss']
})
export class ReleaseAssembledItemViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  isProcessing = false;
  assembledId = 0;

  // View data
  master: any = null;
  details: any[] = [];
  company: any = {};
  hasAttributes = false;

  // Actions dropdown
  showActionsDropdown = false;

  // Copy confirm modal
  showCopyConfirm = false;

  // Complete confirm modal
  showCompleteConfirm = false;

  @HostListener('document:keydown.escape')
  onEscKey(): void {
    if (this.showCompleteConfirm) { this.showCompleteConfirm = false; return; }
    if (this.showCopyConfirm) this.showCopyConfirm = false;
  }

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private releaseService: ReleaseAssembledItemService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.assembledId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (this.assembledId > 0) {
      this.loadView();
    } else {
      this.notify.error('Invalid Assembled Item ID.');
      this.router.navigate(['/app/assembled-item']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadView(): void {
    this.isLoading = true;
    this.releaseService.getView(this.assembledId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          const d = res.data;
          this.master = d.master ?? {};
          this.details = d.details ?? [];
          this.company = d.company ?? {};
          this.hasAttributes = d.hasAttributes ?? false;
        } else {
          this.notify.error(res?.message ?? 'Assembled Item not found.');
          this.master = null;
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.master = null;
        this.notify.error('Failed to load Assembled Item.');
        this.cdr.detectChanges();
      }
    });
  }

  // ── Actions ──
  toggleActions(): void { this.showActionsDropdown = !this.showActionsDropdown; }
  closeActions(): void { this.showActionsDropdown = false; }

  goBack(): void {
    this.router.navigate(['/app/assembled-item']);
  }

  onEdit(): void {
    this.closeActions();
    this.router.navigate(['/app/assembled-item/edit', this.assembledId]);
  }

  onPrint(): void {
    this.closeActions();
    window.print();
  }

  onPrintPdf(): void {
    this.closeActions();
    window.print();
  }

  onComplete(): void {
    this.closeActions();
    this.showCompleteConfirm = true;
  }

  confirmComplete(): void {
    if (this.isProcessing) return;
    this.isProcessing = true;
    this.showCompleteConfirm = false;
    this.releaseService.complete(this.assembledId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.isProcessing = false;
        if (res?.success) {
          this.notify.success(res.message ?? 'Completed successfully.');
          this.router.navigate(['/app/assembled-item']);
        } else {
          this.notify.error(res?.message ?? 'Failed to complete.');
        }
      },
      error: () => {
        this.isProcessing = false;
        this.notify.error('Failed to complete Assembled Item.');
      }
    });
  }

  onShowAttributes(): void {
    this.closeActions();
    if (!this.hasAttributes) {
      this.notify.warning('Attribute Info not found.');
      return;
    }
    this.notify.info('Attribute details feature coming soon.');
  }

  onCreateCopy(): void {
    this.closeActions();
    this.showCopyConfirm = true;
  }

  confirmCopy(): void {
    this.showCopyConfirm = false;
    this.router.navigate(['/app/assembled-item/add'], {
      queryParams: { copyFrom: this.assembledId }
    });
  }

  onIssueRequest(): void {
    this.closeActions();
    this.router.navigate(['/app/MaterialRequisition/add'], {
      queryParams: {
        sourceType: 'AssembledItem',
        sourceId: this.assembledId
      }
    });
  }

  onStockPosting(): void {
    this.closeActions();
    this.notify.info('Stock Posting feature — coming soon.');
  }

  onWarehouseEntry(): void {
    this.closeActions();
    this.notify.info('Warehouse Entry feature — coming soon.');
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
}
