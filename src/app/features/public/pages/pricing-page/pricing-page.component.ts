import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subject, of } from 'rxjs';
import { takeUntil, timeout, catchError } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { PublicNavComponent } from '@app/shared/components/public-nav/public-nav.component';
import { PublicFooterComponent } from '@app/shared/components/public-footer/public-footer.component';

@Component({
  selector: 'app-pricing-page',
  standalone: true,
  imports: [CommonModule, RouterModule, PublicNavComponent, PublicFooterComponent],
  templateUrl: './pricing-page.component.html',
  styleUrls: ['./pricing-page.component.scss']
})
export class PricingPageComponent implements OnInit, OnDestroy {
  pricingPage: any = null;
  packages: any[] = [];
  selectedTab: 'Monthly' | 'Yearly' | 'Lifetime' = 'Monthly';
  isLoading = false;
  loadError = false;
  private api = `${environment.apiUrl}/${environment.apiVersion}`;
  private destroy$ = new Subject<void>();

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void { this.loadPricing(); }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  get filteredPackages(): any[] {
    return this.packages.filter((p: any) => p.packageType === this.selectedTab);
  }

  private loadPricing(): void {
    this.isLoading = true;
    this.cdr.detectChanges();

    this.http.get<any>(`${this.api}/Public/homepage`).pipe(
      timeout(15000),
      catchError(() => { this.loadError = true; this.isLoading = false; this.cdr.detectChanges(); return of(null); }),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res?.success && res?.data) {
        this.pricingPage = res.data.pricing?.page;
        this.packages = res.data.pricing?.packages ?? [];
      }
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }
}
