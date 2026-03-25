import { Component, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '@core/authentication/auth.service';

/**
 * Shared public navigation bar — used on About, Blog, FAQ, Contact, Feature, Pricing, policy pages.
 * Matches Blazor FrontMenu.razor navigation structure.
 */
@Component({
  selector: 'app-public-nav',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <nav class="public-nav">
      <div class="nav-container">
        <a class="nav-brand" routerLink="/">
          <i class="bi bi-box-seam-fill brand-icon"></i>
          <span>DBLB Tech</span>
        </a>
        <button class="nav-toggle" (click)="mobileMenuOpen = !mobileMenuOpen">
          <span></span><span></span><span></span>
        </button>
        <ul class="nav-links" [class.open]="mobileMenuOpen">
          <li><a routerLink="/" (click)="mobileMenuOpen = false">Home</a></li>
          <li><a routerLink="/about" routerLinkActive="active" (click)="mobileMenuOpen = false">About</a></li>
          <li><a routerLink="/feature" routerLinkActive="active" (click)="mobileMenuOpen = false">Features</a></li>
          <li><a routerLink="/pricing" routerLinkActive="active" (click)="mobileMenuOpen = false">Pricing</a></li>
          <li><a routerLink="/blog" routerLinkActive="active" (click)="mobileMenuOpen = false">Blogs</a></li>
          <li class="has-dropdown">
            <a (click)="pagesMenuOpen = !pagesMenuOpen" style="cursor:pointer;">Pages <i class="bi bi-chevron-down"></i></a>
            <ul class="dropdown-menu" [class.open]="pagesMenuOpen">
              <li><a routerLink="/terms-condition" (click)="closeMenus()">Terms &amp; Condition</a></li>
              <li><a routerLink="/privacy-policy" (click)="closeMenus()">Privacy Policy</a></li>
              <li><a routerLink="/general-policy" (click)="closeMenus()">General Policy</a></li>
            </ul>
          </li>
          <li><a routerLink="/faq" routerLinkActive="active" (click)="mobileMenuOpen = false">FAQ</a></li>
          <li><a routerLink="/contact" routerLinkActive="active" (click)="mobileMenuOpen = false">Contact</a></li>
        </ul>
        <div class="nav-actions">
          <ng-container *ngIf="isLoggedIn; else notLoggedIn">
            <button class="btn-nav btn-dashboard" (click)="navigateToDashboard()">
              <i class="bi bi-speedometer2"></i> Dashboard
            </button>
          </ng-container>
          <ng-template #notLoggedIn>
            <a routerLink="/auth/login" class="btn-nav btn-signin">Sign In</a>
            <a routerLink="/auth/register" class="btn-nav btn-signup">Sign Up</a>
          </ng-template>
        </div>
      </div>
    </nav>
  `,
  styles: [`
    $brand: #FF9F43;
    $brand-dark: #e88e36;
    $text: #0f172a;
    $text-light: #64748b;
    $white: #ffffff;

    .public-nav {
      position: fixed; top: 0; left: 0; right: 0; z-index: 1000;
      background: rgba(255,255,255,0.96); backdrop-filter: blur(20px);
      border-bottom: 1px solid rgba(0,0,0,0.06); padding: 0 24px;
    }
    .nav-container {
      max-width: 1280px; margin: 0 auto; display: flex;
      align-items: center; height: 68px; gap: 32px;
    }
    .nav-brand {
      display: inline-flex; align-items: center; gap: 8px;
      text-decoration: none; font-size: 20px; font-weight: 800; color: $text;
      .brand-icon { font-size: 24px; color: $brand; }
    }
    .nav-links {
      display: flex; align-items: center; list-style: none; gap: 4px; margin: 0; padding: 0;

      li { display: flex; align-items: center; }

      a {
        padding: 8px 16px; color: $text; text-decoration: none;
        font-size: 14px; font-weight: 500; border-radius: 8px; transition: all 0.2s;
        white-space: nowrap;
        &:hover, &.active { color: $brand; background: rgba($brand, 0.06); }
      }
      .has-dropdown {
        position: relative;
        > a {
          display: inline-flex; align-items: center; gap: 4px;
          i { font-size: 11px; }
        }
        .dropdown-menu {
          display: none; position: absolute; top: 100%; left: 0; min-width: 200px;
          background: $white; border-radius: 10px; box-shadow: 0 8px 32px rgba(0,0,0,0.12);
          padding: 8px 0; list-style: none; z-index: 100; margin-top: 4px;
          &.open { display: block; }
          li { display: block; }
          li a { display: block; padding: 10px 20px; font-size: 14px; color: $text; border-radius: 0;
            &:hover { background: rgba($brand, 0.06); color: $brand; }
          }
        }
      }
    }
    .nav-actions { margin-left: auto; display: flex; gap: 10px; align-items: center; }
    .btn-nav {
      padding: 8px 20px; border-radius: 10px; font-size: 14px; font-weight: 600;
      text-decoration: none; transition: all 0.2s; cursor: pointer; border: none; font-family: inherit;
    }
    .btn-signin { color: $text; background: transparent; border: 1.5px solid #e2e8f0;
      &:hover { border-color: $brand; color: $brand; }
    }
    .btn-signup, .btn-dashboard { color: $white; background: $brand;
      &:hover { background: $brand-dark; transform: translateY(-1px); }
    }
    .nav-toggle {
      display: none; flex-direction: column; gap: 5px; background: none;
      border: none; cursor: pointer; padding: 4px;
      span { width: 22px; height: 2px; background: $text; border-radius: 2px; }
    }

    @media (max-width: 768px) {
      .nav-links {
        display: none;
        &.open {
          display: flex; flex-direction: column; position: absolute;
          top: 68px; left: 0; right: 0; background: $white;
          padding: 12px 20px; box-shadow: 0 4px 24px rgba(0,0,0,0.06);
          border-top: 1px solid #e2e8f0;
          li { display: block; }
          .has-dropdown .dropdown-menu { position: static; box-shadow: none; padding-left: 16px; }
        }
      }
      .nav-toggle { display: flex; }
      .nav-actions .btn-signin { display: none; }
    }
  `]
})
export class PublicNavComponent {
  isLoggedIn = false;
  userRole = '';
  mobileMenuOpen = false;
  pagesMenuOpen = false;

  constructor(private authService: AuthService, private router: Router) {
    this.isLoggedIn = this.authService.isLoggedIn();
    this.userRole = this.authService.getUserRole();
  }

  navigateToDashboard(): void {
    this.router.navigate([this.userRole === 'SuperAdmin' ? '/saas/dashboard' : '/app/dashboard']);
  }

  closeMenus(): void {
    this.pagesMenuOpen = false;
    this.mobileMenuOpen = false;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    const target = event.target as HTMLElement;
    if (!target.closest('.has-dropdown')) {
      this.pagesMenuOpen = false;
    }
  }
}
