import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { environment } from '@environments/environment';
import { FormsModule } from '@angular/forms';
import { NgChartsModule } from 'ng2-charts';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { Subject, of } from 'rxjs';
import { timeout, catchError, takeUntil } from 'rxjs/operators';
import { Router } from '@angular/router';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-sales-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, NgChartsModule, SearchableSelectComponent],
  templateUrl: './sales-dashboard.component.html',
  styleUrls: ['./sales-dashboard.component.scss']
})
export class SalesDashboardComponent implements OnInit, OnDestroy {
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

  currencySymbol = '';

  loading = false;
  loadError = false;

  private pieColors = [
    '#3B82F6', '#6DD5ED', '#F97316', '#A855F7', '#FBBF24',
    '#EC4899', '#10B981', '#1E40AF', '#06B6D4', '#84CC16'
  ];

  widgets: any = {
    sales: 0, totalInvoice: 0, soldQty: 0, toReceive: 0, totalCustomer: 0, salesReturn: 0
  };

  chartDatasets: ChartConfiguration<'bar'>['data'] = { labels: [], datasets: [] };
  chartOptions: ChartOptions<'bar'> = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { position: 'top' }, tooltip: { mode: 'index', intersect: false } },
    scales: { x: { stacked: false }, y: { ticks: { callback: (v: any) => Number(v).toLocaleString() } } }
  };
  pieData: ChartConfiguration<'pie'>['data'] = { labels: [], datasets: [] };

  toReceiveTable: any[] = [];
  totalToReceive = 0;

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
    this.http.get<any>(`${api}/Dashboard/type-summary?type=Sales&from=${from}&to=${to}`)
      .pipe(
        timeout(30000),
        catchError((err: any) => { console.error(err); this.loadError = true; return of(null); }),
        takeUntil(this.destroy$)
      )
      .subscribe((res: any) => {
        this.loading = false;
        if (res?.success && res?.data) {
          const d = res.data;
          this.currencySymbol = d.company?.currencySymbol ?? '';
          this.widgets = {
            sales: d.salespurchase?.totalSale ?? 0,
            totalInvoice: d.salesBills?.salesBill ?? 0,
            soldQty: d.salesQty?.outwardQty ?? 0,
            toReceive: (d.listReceivable ?? []).reduce((s: number, r: any) => s + (r.balanceDue ?? 0), 0),
            totalCustomer: d.customer?.totalCustomer ?? 0,
            salesReturn: d.salespurchase?.salesReturn ?? 0
          };

          const salesChart = d.salesChart ?? [];
          const salesReturnChart = d.salesReturnChart ?? [];
          const labels = salesChart.map((s: any) => s.month ?? s.Month ?? s.label ?? '');
          const salesData = labels.map((l: any) => { const it = salesChart.find((x: any) => (x.month ?? x.Month) === l); return it ? (it.grandTotal ?? it.GrandTotal ?? 0) : 0; });
          const salesReturnData = labels.map((l: any) => { const it = salesReturnChart.find((x: any) => (x.month ?? x.Month) === l); return it ? (it.grandTotal ?? it.GrandTotal ?? 0) : 0; });
          this.chartDatasets = { labels, datasets: [
            { label: 'Sales', data: salesData, backgroundColor: '#FF9F43' },
            { label: 'Sales Return', data: salesReturnData, backgroundColor: '#F97316' }
          ]};

          const top = d.topProducts ?? [];
          this.pieData = {
            labels: top.map((t: any) => t.productName ?? t.ProductName ?? ''),
            datasets: [{ label: 'Quantity', data: top.map((t: any) => t.qty ?? t.Qty ?? 0), backgroundColor: top.map((_: any, i: number) => this.pieColors[i % this.pieColors.length]) }]
          };

          this.toReceiveTable = d.listReceivable ?? [];
          this.totalToReceive = this.toReceiveTable.reduce((s: number, r: any) => s + (r.balanceDue ?? 0), 0);
          this.cdr.detectChanges();
        }
      });
  }

  onChartClick(evt: any): void {
    this.router.navigate(['/app/sales/invoice'], { queryParams: { from: this.fromDateStr, to: this.toDateStr } });
  }
}
