import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';

/**
 * My Subscription page — matches Blazor Membersubscriptionpage.razor (/app/active_subscription)
 *
 * Displays:
 * 1. Current package details (name, type, price, limits)
 * 2. Membership details table (type, dates, last payment, days left)
 * 3. "Renew Membership" link → /membership/payment_gateways
 * 4. "View Invoices" link → /app/view-invoices
 */
@Component({
  selector: 'app-my-subscription',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './my-subscription.component.html',
  styleUrls: ['./my-subscription.component.scss']
})
export class MySubscriptionComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;

  // Package info
  packageName = '';
  packageType = '';
  cost = 0;
  discount = 0;
  totalAmount = 0;
  isPopular = false;
  userLimit = 0;
  invoiceLimit = 0;
  quotationLimit = 0;
  productLimit = 0;
  customerLimit = 0;

  // Membership info
  membershipType = '';
  startDate = '';
  validDate = '';
  daysLeft = 0;

  // Last payment
  lastPaymentAmount = 0;
  lastPaymentDate = '';
  lastPaymentStatus = 'N/A';

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadSubscriptionInfo();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadSubscriptionInfo(): void {
    this.isLoading = true;
    this.api.get<any>('/Company/subscription-info').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const d = res.data;
          this.packageName = d.packageName;
          this.packageType = d.packageType;
          this.cost = d.cost;
          this.discount = d.discount;
          const discountAmount = Math.round(d.cost * d.discount / 100 * 100) / 100;
          this.totalAmount = Math.round((d.cost - discountAmount) * 100) / 100;
          this.isPopular = d.isPopular === 'Yes';
          this.userLimit = d.userLimit;
          this.invoiceLimit = d.invoiceLimit;
          this.quotationLimit = d.quotationLimit;
          this.productLimit = d.productLimit;
          this.customerLimit = d.customerLimit;

          this.membershipType = d.membershipType;
          this.startDate = d.startDate ? new Date(d.startDate).toLocaleDateString() : '';
          this.validDate = d.validDate ? new Date(d.validDate).toLocaleDateString() : '';
          this.daysLeft = d.daysLeft;

          this.lastPaymentAmount = d.lastPaymentAmount;
          this.lastPaymentDate = d.lastPaymentDate ? new Date(d.lastPaymentDate).toLocaleDateString() : 'N/A';
          this.lastPaymentStatus = d.lastPaymentStatus;
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.notify.error('Failed to load subscription info');
        this.cdr.detectChanges();
      }
    });
  }
}
