import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subject, of } from 'rxjs';
import { takeUntil, timeout, catchError } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { PublicNavComponent } from '@app/shared/components/public-nav/public-nav.component';
import { PublicFooterComponent } from '@app/shared/components/public-footer/public-footer.component';

/**
 * Reusable component for custom CMS pages (Terms, Privacy Policy, General Policy).
 * The route data provides `pageId` and `defaultTitle` to determine which page to load.
 */
@Component({
  selector: 'app-custom-page',
  standalone: true,
  imports: [CommonModule, RouterModule, PublicNavComponent, PublicFooterComponent],
  template: `
    <app-public-nav></app-public-nav>
    <div class="page-wrapper">
      <header class="page-header">
        <div class="page-header-content">
          <h1>{{ pageTitle }}</h1>
          <nav class="breadcrumbs">
            <a routerLink="/">Home</a> <span>/</span> <span>{{ pageTitle }}</span>
          </nav>
        </div>
      </header>

      <div *ngIf="isLoading" class="loading-state"><div class="spinner"></div></div>

      <section class="content-section" *ngIf="!isLoading">
        <div class="section-container">
          <div *ngIf="pageBody" [innerHTML]="pageBody" class="cms-content"></div>
          <div *ngIf="!pageBody && !loadError" class="empty-state">
            <i class="bi bi-file-text"></i>
            <p>Content not available yet.</p>
          </div>
        </div>
      </section>
    </div>
    <app-public-footer *ngIf="!isLoading"></app-public-footer>
  `,
  styleUrls: ['./custom-page.component.scss']
})
export class CustomPageComponent implements OnInit, OnDestroy {
  pageTitle = '';
  pageBody = '';
  isLoading = false;
  loadError = false;

  private pageId = 1;
  private api = `${environment.apiUrl}/${environment.apiVersion}`;
  private destroy$ = new Subject<void>();

  constructor(
    private http: HttpClient,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.pageId = this.route.snapshot.data['pageId'] ?? 1;
    this.pageTitle = this.route.snapshot.data['defaultTitle'] ?? 'Page';
    this.loadPage();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadPage(): void {
    this.isLoading = true;
    this.cdr.detectChanges();

    this.http.get<any>(`${this.api}/Public/custom-page/${this.pageId}`).pipe(
      timeout(15000),
      catchError(() => { this.loadError = true; this.isLoading = false; this.cdr.detectChanges(); return of(null); }),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res?.success && res?.data) {
        this.pageTitle = res.data.title || this.pageTitle;
        this.pageBody = res.data.body || '';
      }
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }
}
