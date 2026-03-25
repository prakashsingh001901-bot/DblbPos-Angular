import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule, ViewportScroller } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subject } from 'rxjs';
import { takeUntil, timeout, catchError } from 'rxjs/operators';
import { of } from 'rxjs';
import { environment } from '@environments/environment';
import { AuthService } from '@core/authentication/auth.service';

@Component({
  selector: 'app-public-home',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './public-home.component.html',
  styleUrls: ['./public-home.component.scss']
})
export class PublicHomeComponent implements OnInit, OnDestroy {
  isLoggedIn = false;
  userRole = '';
  mobileMenuOpen = false;
  pagesMenuOpen = false;
  currentYear = new Date().getFullYear();

  hero: any = null;
  featuresPage: any = null;
  featureItems: any[] = [];
  pricingPage: any = null;
  packages: any[] = [];
  blogPage: any = null;
  blogItems: any[] = [];

  selectedPricingTab: 'Monthly' | 'Yearly' | 'Lifetime' = 'Monthly';
  emailAddress = '';
  subscribeMessage = '';
  subscribeError = false;
  isLoading = true;
  loadError = false;

  private api = `${environment.apiUrl}/${environment.apiVersion}`;
  private destroy$ = new Subject<void>();

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    private viewportScroller: ViewportScroller
  ) {}

  ngOnInit(): void {
    this.isLoggedIn = this.authService.isLoggedIn();
    this.userRole = this.authService.getUserRole();
    this.loadHomepageData();

    // Handle fragment scrolling (e.g. navigating to /#services)
    this.route.fragment.pipe(takeUntil(this.destroy$)).subscribe(fragment => {
      if (fragment) {
        setTimeout(() => this.scrollToSection(fragment), 100);
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadHomepageData(): void {
    this.isLoading = true;
    this.loadError = false;

    this.http.get<any>(`${this.api}/Public/homepage`).pipe(
      timeout(15000),
      catchError((err) => {
        console.error('Homepage API error:', err);
        this.loadError = true;
        this.isLoading = false;
        this.cdr.detectChanges();
        return of(null);
      }),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res?.success && res?.data) {
        this.hero = res.data.hero;
        this.featuresPage = res.data.features?.page;
        this.featureItems = res.data.features?.items ?? [];
        this.pricingPage = res.data.pricing?.page;
        this.packages = res.data.pricing?.packages ?? [];
        this.blogPage = res.data.blog?.page;
        this.blogItems = res.data.blog?.items ?? [];
      }
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }

  get filteredPackages(): any[] {
    return this.packages.filter((p: any) => p.packageType === this.selectedPricingTab);
  }

  /** Scroll to a section by element ID — avoids # in URL */
  scrollToSection(sectionId: string): void {
    this.mobileMenuOpen = false;
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /** Navigate to homepage and optionally scroll to section */
  navigateHome(fragment?: string): void {
    this.mobileMenuOpen = false;
    if (fragment) {
      this.router.navigate(['/'], { fragment });
    } else {
      // Force scroll to top
      this.router.navigate(['/']).then(() => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
  }

  navigateToDashboard(): void {
    if (this.userRole === 'SuperAdmin') {
      this.router.navigate(['/saas/dashboard']);
    } else {
      this.router.navigate(['/app/dashboard']);
    }
  }

  subscribe(): void {
    this.subscribeMessage = '';
    this.subscribeError = false;

    if (!this.emailAddress || !this.emailAddress.includes('@')) {
      this.subscribeMessage = 'Please enter a valid email address.';
      this.subscribeError = true;
      return;
    }

    this.http.post<any>(`${this.api}/Public/subscribe`, { email: this.emailAddress }).pipe(
      takeUntil(this.destroy$)
    ).subscribe({
      next: (res) => {
        this.subscribeMessage = res.message;
        this.subscribeError = !res.success;
        this.emailAddress = '';
      },
      error: () => {
        this.subscribeMessage = 'An error occurred. Please try again.';
        this.subscribeError = true;
      }
    });
  }
}
