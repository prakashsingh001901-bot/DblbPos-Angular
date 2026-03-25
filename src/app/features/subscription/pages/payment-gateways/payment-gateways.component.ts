import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

/**
 * Payment Gateways page — matches Blazor Paymentgetwaypages.razor (/membership/payment_gateways)
 *
 * This is the page users are redirected to when:
 * - License has expired (MainLayout → checkLicenseStatus)
 * - No valid package found
 *
 * In Blazor this shows package selection + payment method options (Stripe/Razorpay).
 * For now this is a placeholder that shows the alert and links back to subscription.
 */
@Component({
  selector: 'app-payment-gateways',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="page-header">
      <div class="page-header-left">
        <h4>Payment Gateways</h4>
        <ol class="breadcrumb">
          <li class="breadcrumb-item"><a routerLink="/app/dashboard"><i class="bi bi-house"></i> Home</a></li>
          <li class="breadcrumb-item active">Payment Gateways</li>
        </ol>
      </div>
    </div>

    <div class="payment-card">
      <div class="alert-banner">
        <i class="bi bi-exclamation-triangle-fill"></i>
        <span>Please make your subscription payment</span>
      </div>

      <div class="payment-content">
        <div class="payment-icon"><i class="bi bi-credit-card-2-front"></i></div>
        <h2>Select Payment Method</h2>
        <p>Payment gateway integration is being configured. Please contact support or use the subscription page to manage your plan.</p>
        <div class="payment-actions">
          <a routerLink="/app/active_subscription" class="btn-subscription"><i class="bi bi-card-checklist"></i> View Subscription</a>
          <a routerLink="/app/dashboard" class="btn-dashboard"><i class="bi bi-grid-1x2"></i> Dashboard</a>
        </div>
      </div>
    </div>
  `,
  styleUrls: ['./payment-gateways.component.scss']
})
export class PaymentGatewaysComponent implements OnInit {
  ngOnInit(): void {}
}
