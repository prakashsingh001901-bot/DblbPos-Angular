import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { StockAdjustmentService } from '../../services/stock-adjustment.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

/**
 * Stock Adjustment View — matches Blazor StockAdjustmentViewPage.razor
 * Read-only view with company info, adjustment details, print/PDF support
 * Two layouts: Advanced (with Bin column) vs Basic
 */
@Component({
  selector: 'app-stock-adjustment-view',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './stock-adjustment-view.component.html',
  styleUrls: ['./stock-adjustment-view.component.scss']
})
export class StockAdjustmentViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  adjustmentId = 0;

  // ── View data ──
  master: any = null;
  details: any[] = [];
  company: any = {};

  // ── Actions dropdown ──
  showActionsDropdown = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private stockAdjustmentService: StockAdjustmentService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.adjustmentId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (this.adjustmentId > 0) {
      this.loadView();
    } else {
      this.notify.error('Invalid stock adjustment ID.');
      this.router.navigate(['/app/stock-adjustment']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadView(): void {
    this.stockAdjustmentService.getView(this.adjustmentId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          const d = res.data;
          this.master = d.master ?? {};
          this.details = d.details ?? [];
          this.company = d.company ?? {};
        } else {
          this.notify.error(res?.message ?? 'Stock adjustment not found.');
          this.master = null;
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.master = null;
        this.notify.error('Failed to load stock adjustment.');
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/app/stock-adjustment']);
  }

  toggleActions(): void {
    this.showActionsDropdown = !this.showActionsDropdown;
  }

  closeActions(): void {
    this.showActionsDropdown = false;
  }

  onEdit(): void {
    this.closeActions();
    this.router.navigate(['/app/stock-adjustment/edit', this.adjustmentId]);
  }

  onAddNew(): void {
    this.closeActions();
    this.router.navigate(['/app/stock-adjustment/add']);
  }

  onPrint(): void {
    this.closeActions();
    window.print();
  }

  formatDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  formatDateTime(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
           d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
}
