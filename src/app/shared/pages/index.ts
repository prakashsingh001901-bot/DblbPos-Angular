import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-unauthorized',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="error-container">
      <div class="error-content">
        <h1 class="error-code code-403">403</h1>
        <h2 class="error-title">Access Denied</h2>
        <p class="error-message">You do not have permission to access this resource.</p>
        <a routerLink="/app/dashboard" class="btn btn-primary mt-4">
          <i class="fas fa-home me-2"></i> Go to Dashboard
        </a>
      </div>
    </div>
  `,
  styleUrls: ['./error-pages.component.scss']
})
export class UnauthorizedComponent {}

@Component({
  selector: 'app-not-found',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="error-container">
      <div class="error-content">
        <h1 class="error-code code-404">404</h1>
        <h2 class="error-title">Page Not Found</h2>
        <p class="error-message">The page you are looking for does not exist.</p>
        <a routerLink="/app/dashboard" class="btn btn-primary mt-4">
          <i class="fas fa-home me-2"></i> Go to Dashboard
        </a>
      </div>
    </div>
  `,
  styleUrls: ['./error-pages.component.scss']
})
export class NotFoundComponent {}
