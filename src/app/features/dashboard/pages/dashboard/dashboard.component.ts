import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { AdminDashboardComponent } from '../admin-dashboard/admin-dashboard.component';
import { SalesDashboardComponent } from '../sales-dashboard/sales-dashboard.component';
import { PurchaseDashboardComponent } from '../purchase-dashboard/purchase-dashboard.component';
import { WarehouseDashboardComponent } from '../warehouse-dashboard/warehouse-dashboard.component';
import { FinanceDashboardComponent } from '../finance-dashboard/finance-dashboard.component';
import { DefaultDashboardComponent } from '../default-dashboard/default-dashboard.component';
import { VendorPortalDashboardComponent } from '../vendor-portal-dashboard/vendor-portal-dashboard.component';
import { HttpClient } from '@angular/common/http';
import { Subject, of } from 'rxjs';
import { takeUntil, catchError, timeout } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { AuthService } from '@core/authentication/auth.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    AdminDashboardComponent,
    SalesDashboardComponent,
    PurchaseDashboardComponent,
    WarehouseDashboardComponent,
    FinanceDashboardComponent,
    DefaultDashboardComponent,
    VendorPortalDashboardComponent
  ],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss']
})
export class DashboardComponent implements OnInit, OnDestroy {
  warehouseName = '';
  roleName = '';
  dashboardType = 'DefaultDashboard';
  isLoading = true;
  loadError = false;
  isSetupCompleted = true;

  private destroy$ = new Subject<void>();

  constructor(
    private http: HttpClient,
    private authService: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const user = this.authService.getCurrentUser();
    this.roleName = user?.roleName ?? '';
    this.loadDashboard();
    this.loadSetupStatus();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadSetupStatus(): void {
    const api = `${environment.apiUrl}/${environment.apiVersion}`;
    this.http.get<any>(`${api}/Dashboard/setup-status`).pipe(
      takeUntil(this.destroy$),
      catchError(() => of({ success: true, data: true }))
    ).subscribe(res => {
      if (res?.success != null) {
        this.isSetupCompleted = !!res.data;
      }
      this.cdr.detectChanges();
    });
  }

  private loadDashboard(): void {
    const api = `${environment.apiUrl}/${environment.apiVersion}`;
    this.http.get<any>(`${api}/Dashboard`).pipe(
      timeout(30000),
      catchError((err) => {
        console.error('Dashboard API error:', err);
        this.loadError = true;
        this.isLoading = false;
        this.cdr.detectChanges();
        return of(null);
      }),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res?.success && res?.data) {
        this.warehouseName = res.data.warehouse?.name ?? '';
        this.dashboardType = res.data.dashboardType ?? 'DefaultDashboard';
      }
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }
}
