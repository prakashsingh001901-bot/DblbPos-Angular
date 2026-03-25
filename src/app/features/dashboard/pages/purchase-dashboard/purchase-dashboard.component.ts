import { Component, OnInit, OnDestroy, ChangeDetectorRef, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { environment } from '@environments/environment';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { NgChartsModule } from 'ng2-charts';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { Subject, of } from 'rxjs';
import { timeout, catchError, takeUntil } from 'rxjs/operators';
import { Router } from '@angular/router';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-purchase-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, NgChartsModule, SearchableSelectComponent],
  templateUrl: './purchase-dashboard.component.html',
  styleUrls: ['./purchase-dashboard.component.scss']
})
export class PurchaseDashboardComponent implements OnInit, OnDestroy {
  @Input() setupPending = false;

  dateFilter = 'Today';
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

  widgets: any = {
    purchase: 0, totalBills: 0, purchaseQty: 0, toPay: 0, totalSupplier: 0, purchaseReturn: 0,
    gateEntryCount: 0, qcCount: 0, grnCount: 0, totalProducts: 0, stockQty: 0
  };

  catChartDatasets: ChartConfiguration<'bar'>['data'] = { labels: [], datasets: [] };
  chartOptions: ChartOptions<'bar'> = {
    responsive: true, maintainAspectRatio: false,
    plugins: { legend: { position: 'top' }, tooltip: { mode: 'index', intersect: false } },
    scales: { x: { stacked: true }, y: { stacked: true, ticks: { callback: (v: any) => Number(v).toLocaleString() } } }
  };

  private pieColors = [
    '#3B82F6', '#6DD5ED', '#F97316', '#A855F7', '#FBBF24',
    '#EC4899', '#10B981', '#1E40AF', '#06B6D4', '#84CC16'
  ];

  pieData: ChartConfiguration<'pie'>['data'] = { labels: [], datasets: [] };
  pieChartOptions: ChartOptions<'pie'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'right', labels: { boxWidth: 12, font: { size: 11 } } }
    },
    elements: {
      arc: { borderWidth: 0 }
    }
  };

  toPayTable: any[] = [];
  toPayBySupplier: any[] = [];
  totalToPay = 0;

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
      case 'Today': from = new Date(); from.setDate(from.getDate() - 1); to = new Date(); break;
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
    this.http.get<any>(`${api}/Dashboard/type-summary?type=Purchase&from=${from}&to=${to}`)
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
            purchase: d.purchaseTotals?.totalPurchase ?? 0,
            totalBills: d.purchaseBills?.purchaseBill ?? 0,
            purchaseQty: d.purchaseQty?.inwardQty ?? 0,
            toPay: (d.listPayable ?? []).reduce((s: number, r: any) => s + (r.balanceDue ?? 0), 0),
            totalSupplier: d.supplier?.totalSupplier ?? 0,
            purchaseReturn: d.purchaseTotals?.purchaseReturn ?? 0,
            gateEntryCount: d.gateEntryCount ?? 0,
            qcCount: d.qcCount ?? 0,
            grnCount: d.grnCount ?? 0,
            totalProducts: d.totalProducts?.totalProducts ?? 0,
            stockQty: d.decStockQty ?? 0
          };

          // Category bar chart
          const invChart = d.purchaseInvoiceChart ?? [];
          const ordChart = d.purchaseOrderChart ?? [];
          const retChart = d.purchaseCatReturnChart ?? [];
          const catLabels = invChart.map((s: any) => s.category ?? s.Category ?? s.month ?? s.Month ?? '');
          const invData = catLabels.map((l: any) => { const it = invChart.find((x: any) => (x.category ?? x.Category ?? x.month ?? x.Month) === l); return it ? (it.total ?? it.Total ?? it.grandTotal ?? 0) : 0; });
          const ordData = catLabels.map((l: any) => { const it = ordChart.find((x: any) => (x.category ?? x.Category ?? x.month ?? x.Month) === l); return it ? (it.total ?? it.Total ?? it.grandTotal ?? 0) : 0; });
          const retData = catLabels.map((l: any) => { const it = retChart.find((x: any) => (x.category ?? x.Category ?? x.month ?? x.Month) === l); return it ? (it.total ?? it.Total ?? it.grandTotal ?? 0) : 0; });
          this.catChartDatasets = { labels: catLabels, datasets: [
            { label: 'Purchase Invoice', data: invData, backgroundColor: '#3B82F6' },
            { label: 'Purchase Order', data: ordData, backgroundColor: '#60A5FA' },
            { label: 'Purchase Return', data: retData, backgroundColor: '#F97316' }
          ]};

          // Products pie chart — top products by quantity
          const top = d.topProducts ?? [];
          this.pieData = {
            labels: top.map((t: any) => t.productName ?? t.ProductName ?? ''),
            datasets: [{ label: 'Quantity', data: top.map((t: any) => t.qty ?? t.Qty ?? 0), backgroundColor: top.map((_: any, i: number) => this.pieColors[i % this.pieColors.length]), borderWidth: 0, hoverBorderWidth: 1 }]
          };

          // To Pay tables
          this.toPayTable = d.listPayable ?? [];
          this.totalToPay = this.toPayTable.reduce((s: number, r: any) => s + (r.balanceDue ?? 0), 0);
          const grouped: Record<string, number> = {};
          for (const r of this.toPayTable) {
            const name = r.ledgerName ?? '';
            grouped[name] = (grouped[name] ?? 0) + (r.balanceDue ?? 0);
          }
          this.toPayBySupplier = Object.entries(grouped)
            .map(([ledgerName, balanceDue]) => ({ ledgerName, balanceDue }))
            .sort((a, b) => b.balanceDue - a.balanceDue);

          this.cdr.detectChanges();
        }
      });
  }

  onChartClick(_evt: any): void {
    this.router.navigate(['/app/purchase/invoice'], { queryParams: { from: this.fromDateStr, to: this.toDateStr } });
  }
}
