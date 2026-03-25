import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subject, of } from 'rxjs';
import { takeUntil, catchError, timeout } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { AuthService } from '@core/authentication/auth.service';

/**
 * SaaS Dashboard — for SuperAdmin.
 * Matches Blazor SaasPortal/UsersSaas/UserViewDashboardPage.razor
 */
@Component({
  selector: 'app-saas-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './saas-dashboard.component.html',
  styleUrls: ['./saas-dashboard.component.scss']
})
export class SaasDashboardComponent implements OnInit, OnDestroy {
  userName = '';
  totalUsers = 0;
  totalPackages = 0;
  totalPayments = 0;
  totalBlogs = 0;
  isLoading = true;
  loadError = false;

  private destroy$ = new Subject<void>();

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const user = this.authService.getCurrentUser();
    this.userName = user?.firstName || user?.email?.split('@')[0] || 'Admin';

    this.loadDashboard();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadDashboard(): void {
    const api = `${environment.apiUrl}/${environment.apiVersion}`;

    this.http.get<any>(`${api}/Dashboard/saas-summary`).pipe(
      timeout(30000),
      catchError((err) => {
        console.error('SaaS Dashboard API error:', err);
        this.loadError = true;
        this.isLoading = false;
        this.cdr.detectChanges();
        return of(null);
      }),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res?.success && res?.data) {
        this.totalUsers = res.data.totalUsers ?? 0;
        this.totalPackages = res.data.totalPackages ?? 0;
        this.totalPayments = res.data.totalPayments ?? 0;
        this.totalBlogs = res.data.totalBlogs ?? 0;
      }
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }
}
