import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

/**
 * View Invoices page — matches Blazor /app/view-invoices
 * Linked from My Subscription page.
 */
@Component({
  selector: 'app-view-invoices',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="page-header">
      <div class="page-header-left">
        <h4>View Invoices</h4>
        <ol class="breadcrumb">
          <li class="breadcrumb-item"><a routerLink="/app/dashboard"><i class="bi bi-house"></i> Home</a></li>
          <li class="breadcrumb-item"><a routerLink="/app/active_subscription">My Subscription</a></li>
          <li class="breadcrumb-item active">Invoices</li>
        </ol>
      </div>
    </div>

    <div class="coming-soon">
      <div class="cs-card">
        <div class="cs-icon"><i class="bi bi-receipt"></i></div>
        <h2>View Invoices</h2>
        <p>This page is under development and will be available soon.</p>
        <div class="cs-actions">
          <a routerLink="/app/active_subscription" class="btn-back"><i class="bi bi-arrow-left"></i> Back to Subscription</a>
          <a routerLink="/app/dashboard" class="btn-dashboard"><i class="bi bi-grid-1x2"></i> Dashboard</a>
        </div>
      </div>
    </div>
  `,
  styleUrls: ['./view-invoices.component.scss']
})
export class ViewInvoicesComponent implements OnInit {
  ngOnInit(): void {}
}
