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
  selector: 'app-blog-list',
  standalone: true,
  imports: [CommonModule, RouterModule, PublicNavComponent, PublicFooterComponent],
  templateUrl: './blog-list.component.html',
  styleUrls: ['./blog-list.component.scss']
})
export class BlogListComponent implements OnInit, OnDestroy {
  blogPage: any = null;
  blogItems: any[] = [];
  isLoading = false;
  loadError = false;
  private api = `${environment.apiUrl}/${environment.apiVersion}`;
  private destroy$ = new Subject<void>();

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadBlogs();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadBlogs(): void {
    this.isLoading = true;
    this.cdr.detectChanges();

    // Use the homepage endpoint to get blog page info + items
    this.http.get<any>(`${this.api}/Public/homepage`).pipe(
      timeout(15000),
      catchError(() => { this.loadError = true; this.isLoading = false; this.cdr.detectChanges(); return of(null); }),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res?.success && res?.data) {
        this.blogPage = res.data.blog?.page;
        this.blogItems = res.data.blog?.items ?? [];
      }
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }
}
