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
  selector: 'app-faq',
  standalone: true,
  imports: [CommonModule, RouterModule, PublicNavComponent, PublicFooterComponent],
  templateUrl: './faq.component.html',
  styleUrls: ['./faq.component.scss']
})
export class FaqComponent implements OnInit, OnDestroy {
  faqPage: any = null;
  faqItems: any[] = [];
  expandedFaq: number | null = null;
  isLoading = false;
  loadError = false;
  private api = `${environment.apiUrl}/${environment.apiVersion}`;
  private destroy$ = new Subject<void>();

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadFaq();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  toggleFaq(id: number): void {
    this.expandedFaq = this.expandedFaq === id ? null : id;
  }

  private loadFaq(): void {
    this.isLoading = true;
    this.cdr.detectChanges();

    this.http.get<any>(`${this.api}/Public/faq`).pipe(
      timeout(15000),
      catchError(() => { this.loadError = true; this.isLoading = false; this.cdr.detectChanges(); return of(null); }),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res?.success && res?.data) {
        this.faqPage = res.data.page;
        this.faqItems = res.data.items ?? [];
      }
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }
}
