import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-public-footer',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <footer class="public-footer">
      <div class="footer-container">
        <div class="footer-brand">
          <div class="footer-logo">
            <i class="bi bi-box-seam-fill"></i>
            <span>DBLB Tech</span>
          </div>
          <p>Modern ERP & POS solution for businesses of all sizes.</p>
        </div>
        <div class="footer-links">
          <h5>Quick Links</h5>
          <a routerLink="/">Home</a>
          <a routerLink="/about">About</a>
          <a routerLink="/feature">Features</a>
          <a routerLink="/pricing">Pricing</a>
          <a routerLink="/blog">Blogs</a>
        </div>
        <div class="footer-links">
          <h5>Support</h5>
          <a routerLink="/faq">FAQ</a>
          <a routerLink="/contact">Contact</a>
          <a routerLink="/terms-condition">Terms & Conditions</a>
          <a routerLink="/privacy-policy">Privacy Policy</a>
          <a routerLink="/general-policy">General Policy</a>
        </div>
        <div class="footer-links">
          <h5>Account</h5>
          <a routerLink="/auth/login">Sign In</a>
          <a routerLink="/auth/register">Sign Up</a>
        </div>
      </div>
      <div class="footer-bottom">
        &copy; {{ currentYear }} DBLB Tech. All rights reserved.
      </div>
    </footer>
  `,
  styles: [`
    $brand: #FF9F43;
    $text: #0f172a;
    $white: #ffffff;

    .public-footer { background: $text; color: rgba($white, 0.65); padding: 56px 24px 0; }
    .footer-container {
      max-width: 1280px; margin: 0 auto; display: grid;
      grid-template-columns: 2fr 1fr 1fr 1fr; gap: 40px;
      padding-bottom: 36px; border-bottom: 1px solid rgba($white, 0.08);
    }
    .footer-logo {
      display: flex; align-items: center; gap: 8px;
      font-size: 18px; font-weight: 800; color: $white; margin-bottom: 12px;
      i { font-size: 22px; color: $brand; }
    }
    .footer-brand p { font-size: 14px; line-height: 1.7; max-width: 260px; }
    .footer-links {
      h5 { color: $white; font-size: 14px; font-weight: 700; margin-bottom: 14px; }
      a {
        display: block; color: rgba($white, 0.55); text-decoration: none;
        font-size: 14px; padding: 3px 0; transition: color 0.2s;
        &:hover { color: $brand; }
      }
    }
    .footer-bottom { text-align: center; padding: 18px 0; font-size: 12px; color: rgba($white, 0.35); }

    @media (max-width: 1024px) { .footer-container { grid-template-columns: 1fr 1fr; } }
    @media (max-width: 768px) { .footer-container { grid-template-columns: 1fr; } }
  `]
})
export class PublicFooterComponent {
  currentYear = new Date().getFullYear();
}
