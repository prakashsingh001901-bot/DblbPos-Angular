import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { environment } from '@environments/environment';
import { FormsModule } from '@angular/forms';
import { Subject, of } from 'rxjs';
import { timeout, catchError, takeUntil } from 'rxjs/operators';
import { Router } from '@angular/router';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-warehouse-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchableSelectComponent],
  templateUrl: './warehouse-dashboard.component.html',
  styleUrls: ['./warehouse-dashboard.component.scss']
})
export class WarehouseDashboardComponent implements OnInit, OnDestroy {
  dateFilter = 'ThisFinancialYear';
  dateFilters = [
    { value: 'Today', label: 'Today' },
    { value: 'YearToDate', label: 'Year to Date' },
    { value: 'CurrentMonth', label: 'Current Month' },
    { value: 'CurrentYear', label: 'Current Year' },
    { value: 'LastMonth', label: 'Last Month' },
    { value: 'LastQuarter', label: 'Last Quarter' },
    { value: 'Last30Days', label: 'Last 30 Days' },
    { value: 'Last60Days', label: 'Last 60 Days' },
    { value: 'Last90Days', label: 'Last 90 Days' },
    { value: 'ThisFinancialYear', label: 'This Financial Year' }
  ];
  fromDateStr = '';
  toDateStr = '';

  totalProducts = 0;
  stockCount = 0;
  stockRows: any[] = [];

  loading = false;
  loadError = false;

  private destroy$ = new Subject<void>();

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef, private router: Router) {}

  ngOnInit(): void {
    this.setDateRange(this.dateFilter);
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  setDateRange(filter: string): void {
    const now = new Date();
    let from = new Date(); let to = new Date();
    switch (filter) {
      case 'Today': from = new Date(); to = new Date(); break;
      case 'YearToDate': from = new Date(now.getFullYear(), 0, 1); to = now; break;
      case 'CurrentMonth':
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        break;
      case 'CurrentYear':
        from = new Date(now.getFullYear(), 0, 1);
        to = new Date(now.getFullYear(), 11, 31);
        break;
      case 'LastMonth': {
        const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        from = new Date(firstOfMonth.getFullYear(), firstOfMonth.getMonth() - 1, 1);
        to = new Date(firstOfMonth.getFullYear(), firstOfMonth.getMonth(), 0);
        break;
      }
      case 'LastQuarter': this.setQuarterDates(); return;
      case 'Last30Days': from = new Date(); from.setDate(now.getDate() - 30); to = now; break;
      case 'Last60Days': from = new Date(); from.setDate(now.getDate() - 60); to = now; break;
      case 'Last90Days': from = new Date(); from.setDate(now.getDate() - 90); to = now; break;
      case 'ThisFinancialYear': from = new Date(now.getFullYear(), 0, 1); to = now; break;
      default: from = new Date(now.getFullYear(), 0, 1); to = now;
    }
    this.fromDateStr = this.toYYYYMMDD(from);
    this.toDateStr = this.toYYYYMMDD(to);
  }

  private setQuarterDates(): void {
    const month = new Date().getMonth() + 1;
    const year = new Date().getFullYear();
    let startMonth: number;
    let endMonth: number;
    if (month <= 3) { startMonth = 10; endMonth = 12; }
    else if (month <= 6) { startMonth = 1; endMonth = 3; }
    else if (month <= 9) { startMonth = 4; endMonth = 6; }
    else { startMonth = 7; endMonth = 9; }
    this.fromDateStr = this.toYYYYMMDD(new Date(year, startMonth - 1, 1));
    this.toDateStr = this.toYYYYMMDD(new Date(year, endMonth, 0));
  }

  private toYYYYMMDD(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  loadData(): void {
    this.loading = true; this.loadError = false;
    const api = `${environment.apiUrl}/${environment.apiVersion}`;
    const from = encodeURIComponent(this.fromDateStr);
    const to = encodeURIComponent(this.toDateStr);
    this.http.get<any>(`${api}/Dashboard/type-summary?type=Warehouse&from=${from}&to=${to}`)
      .pipe(
        timeout(30000),
        catchError((err: any) => { console.error(err); this.loadError = true; return of(null); }),
        takeUntil(this.destroy$)
      )
      .subscribe((res: any) => {
        this.loading = false;
        if (res?.success && res?.data) {
          const d = res.data;
          this.totalProducts = d.totalProducts?.totalProducts ?? d.totalProducts ?? 0;
          this.stockRows = d.stockReport ?? [];
          this.stockCount = this.stockRows.length;
          this.cdr.detectChanges();
        } else if (!res) {
          this.loadError = true;
        }
      });
  }

  onRowClicked(row: any): void {
    const id = row?.productId ?? row?.ProductId ?? row?.id ?? null;
    if (id) {
      this.router.navigate(['/app/product/edit', id]);
    }
  }
}
