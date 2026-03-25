import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';

/**
 * Placeholder component for pages not yet fully implemented.
 * Shows the page name derived from the route URL so users know they're in the right place.
 */
@Component({
  selector: 'app-coming-soon',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="coming-soon">
      <div class="cs-card">
        <div class="cs-icon"><i class="bi bi-tools"></i></div>
        <h2>{{ pageTitle }}</h2>
        <p>This page is under development and will be available soon.</p>
        <div class="cs-actions">
          <button class="btn-back" (click)="goBack()"><i class="bi bi-arrow-left"></i> Go Back</button>
          <a routerLink="/app/dashboard" class="btn-dashboard"><i class="bi bi-grid-1x2"></i> Dashboard</a>
        </div>
      </div>
    </div>
  `,
  styleUrls: ['./coming-soon.component.scss']
})
export class ComingSoonComponent implements OnInit {
  pageTitle = 'Coming Soon';

  constructor(private router: Router, private route: ActivatedRoute) {}

  ngOnInit(): void {
    // Derive a nice title from the current route URL
    const url = this.router.url;
    const segments = url.replace('/app/', '').split('/').filter(Boolean);
    if (segments.length > 0) {
      this.pageTitle = segments.map(s =>
        s.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
      ).join(' — ');
    }

    // Allow route data to override
    const dataTitle = this.route.snapshot.data['title'];
    if (dataTitle) this.pageTitle = dataTitle;
  }

  goBack(): void {
    window.history.back();
  }
}
