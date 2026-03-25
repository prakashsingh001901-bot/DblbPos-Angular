import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '@core/authentication/auth.service';
import { User } from '@core/models/auth.models';

/**
 * SaaS Layout — for SuperAdmin users.
 * Matches Blazor's SaasmainLayout.razor + SaasNav.razor + SaasHeader.razor
 * Has hardcoded menu (Packages, Users, Payments, Website Management, etc.)
 * Does NOT call Company or Privilege APIs (SuperAdmin has no tenant).
 */
@Component({
  selector: 'app-saas-layout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './saas-layout.component.html',
  styleUrls: ['./saas-layout.component.scss']
})
export class SaasLayoutComponent implements OnInit {
  user: User | null = null;
  isSidebarVisible = true;
  userMenuOpen = false;
  expandedMenus: Set<string> = new Set();

  // SaaS sidebar menu — matches SaasNav.razor exactly
  saasMenuGroups = [
    {
      label: 'Packages',
      icon: 'bi bi-box-seam',
      items: [
        { name: 'All Packages', url: '/saas/package' },
        { name: 'Add New', url: '/saas/user/add' }
      ]
    },
    {
      label: 'Users',
      icon: 'bi bi-people',
      items: [
        { name: 'All Users', url: '/saas/users' },
        { name: 'Add User', url: '/saas/user/add' }
      ]
    },
    {
      label: 'Payments',
      icon: 'bi bi-credit-card',
      items: [
        { name: 'Payment History', url: '/saas/subscription_payments' },
        { name: 'Payment Gateways', url: '/saas/payment-gateways' }
      ]
    },
    {
      label: 'Website Management',
      icon: 'bi bi-globe',
      items: [
        { name: 'Default Pages', url: '/saas/default_pages' },
        { name: 'Custom Pages', url: '/saas/custom-pages' },
        { name: 'Manage FAQ', url: '/saas/faq' },
        { name: 'Manage Features', url: '/saas/features' },
        { name: 'Manage Testimonials', url: '/saas/testimonials' },
        { name: 'Blog Posts', url: '/saas/blog' },
        { name: 'Setup Master', url: '/saas/SetupMaster-Page' },
        { name: 'Role Permission', url: '/saas/role-permission' },
        { name: 'Dynamic Report List', url: '/saas/dynamic-report-config' },
        { name: 'Dynamic Report Mapping', url: '/saas/dynamic-report-mapping' },
        { name: 'Dynamic Template Mapping', url: '/saas/dynamic-template-mapping' },
        { name: 'Page Master', url: '/saas/page-master' }
      ]
    }
  ];

  saasMenuSingles = [
    { name: 'Business Type', icon: 'bi bi-diagram-3', url: '/saas/business-type' },
    { name: 'Contact Messages', icon: 'bi bi-envelope-open', url: '/saas/contact-message' },
    { name: 'General Setting', icon: 'bi bi-gear', url: '/saas/general-setting' },
    { name: 'User Reports', icon: 'bi bi-file-earmark-bar-graph', url: '/saas/user/view-reports' },
    { name: 'User Dashboard', icon: 'bi bi-speedometer', url: '/saas/user/view-Dashboard' }
  ];

  constructor(
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.user = this.authService.getCurrentUser();
    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/auth/login']);
    }
  }

  toggleMenu(label: string): void {
    if (this.expandedMenus.has(label)) {
      this.expandedMenus.delete(label);
    } else {
      this.expandedMenus.add(label);
    }
  }

  isMenuExpanded(label: string): boolean {
    return this.expandedMenus.has(label);
  }

  toggleSidebar(): void {
    this.isSidebarVisible = !this.isSidebarVisible;
  }

  navigateToDashboard(): void {
    this.router.navigate(['/saas/dashboard']);
  }

  logout(): void {
    this.authService.logout();
  }
}
