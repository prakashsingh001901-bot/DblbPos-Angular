import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Subject, of } from 'rxjs';
import { takeUntil, catchError, timeout } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { NgChartsModule } from 'ng2-charts';
import { ChartConfiguration, ChartOptions } from 'chart.js';
import { Router } from '@angular/router';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, NgChartsModule, SearchableSelectComponent],
  templateUrl: './admin-dashboard.component.html',
  styleUrls: ['./admin-dashboard.component.scss']
})
export class AdminDashboardComponent implements OnInit, OnDestroy {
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
  noofDecimal = 2;

  // Pie chart color palette (matches Radzen default)
  private pieColors = [
    '#3B82F6', '#6DD5ED', '#F97316', '#A855F7', '#FBBF24',
    '#EC4899', '#10B981', '#1E40AF', '#06B6D4', '#84CC16'
  ];

  widgets: any = {
    sales: 0, totalInvoice: 0, soldQty: 0, toReceive: 0, totalCustomer: 0, salesReturn: 0,
    purchase: 0, totalBills: 0, purchaseQty: 0, toPay: 0, totalSupplier: 0, purchaseReturn: 0,
    grossProfit: 0, cashInHands: 0, bankAccounts: 0, totalProducts: 0, stockQty: 0
  };

  toReceiveTable: any[] = [];
  toPayTable: any[] = [];

  chartDatasets: ChartConfiguration<'bar'>['data'] = { labels: [], datasets: [] };
  chartOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { position: 'top' }, tooltip: { mode: 'index', intersect: false } },
    scales: {
      x: { stacked: true },
      y: { stacked: true, ticks: { callback: (v: any) => Number(v).toLocaleString() } }
    }
  };
  pieData: ChartConfiguration<'pie'>['data'] = { labels: [], datasets: [] };

  widgetsLoading = false;
  chartsLoading = false;
  tablesLoading = false;
  loadError = false;

  private destroy$ = new Subject<void>();

  constructor(private http: HttpClient, private router: Router, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.setDateRange(this.dateFilter);
    this.loadAdminDashboard();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  setDateRange(filter: string): void {
    const now = new Date();
    let from = new Date();
    let to = new Date();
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
      default: from = new Date(); to = new Date();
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

  loadAdminDashboard(): void {
    this.widgetsLoading = this.chartsLoading = this.tablesLoading = true;
    const api = `${environment.apiUrl}/${environment.apiVersion}`;
    const from = encodeURIComponent(this.fromDateStr);
    const to = encodeURIComponent(this.toDateStr);
    this.http.get<any>(`${api}/Dashboard/admin-summary?from=${from}&to=${to}`).pipe(
      timeout(30000),
      catchError((err: any) => { console.error(err); this.loadError = true; return of(null); }),
      takeUntil(this.destroy$)
    ).subscribe(res => {
      this.loadError = false;
      if (res?.success && res?.data) {
        const d = res.data;
        this.currencySymbol = d.currencySymbol ?? '';
        this.noofDecimal = d.noofDecimal ?? 2;
        this.widgets = {
          sales: d.salespurchase?.totalSale ?? 0,
          totalInvoice: d.viewbill?.salesBill ?? 0,
          soldQty: d.viewQty?.outwardQty ?? 0,
          totalCustomer: d.customer?.totalCustomer ?? 0,
          salesReturn: d.salespurchase?.salesReturn ?? 0,
          purchase: d.salespurchase?.totalPurchase ?? 0,
          totalBills: d.viewbillpurchase?.purchaseBill ?? 0,
          purchaseQty: d.viewQty?.inwardQty ?? 0,
          toReceive: (d.listReceiable ?? []).reduce((s: number, r: any) => s + (r.balanceDue ?? 0), 0),
          toPay: (d.listPayable ?? []).reduce((s: number, r: any) => s + (r.balanceDue ?? 0), 0),
          totalSupplier: d.supplier?.totalSupplier ?? 0,
          purchaseReturn: d.salespurchase?.purchaseReturn ?? 0,
          grossProfit: d.decGrossProfit ?? 0,
          cashInHands: d.viewcashbank?.cashBalance ?? 0,
          bankAccounts: d.viewcashbank?.bankBalance ?? 0,
          totalProducts: d.viewtotalproduct?.totalProducts ?? 0,
          stockQty: d.decStockQty ?? 0
        };

        this.toReceiveTable = d.listReceiable ?? [];
        this.toPayTable = d.listPayable ?? [];

        try {
          const sales = d.listSalesChart ?? [];
          const purchase = d.listPurchaseChart ?? [];
          const salesReturn = d.listSalesReturnChart ?? [];
          const purchaseReturn = d.listPurchaseReturnChart ?? [];
          const labels: string[] = sales.map((s: any) => s.month ?? s.Month ?? '');
          const getData = (arr: any[], lab: string) => {
            const it = arr.find((x: any) => (x.month ?? x.Month) === lab);
            return it ? (it.grandTotal ?? it.GrandTotal ?? 0) : 0;
          };
          this.chartDatasets = {
            labels,
            datasets: [
              { label: 'Sales', data: labels.map(l => getData(sales, l)), backgroundColor: '#FF9F43' },
              { label: 'Purchase', data: labels.map(l => getData(purchase, l)), backgroundColor: '#3B82F6' },
              { label: 'Sales Return', data: labels.map(l => getData(salesReturn, l)), backgroundColor: '#F97316' },
              { label: 'Purchase Return', data: labels.map(l => getData(purchaseReturn, l)), backgroundColor: '#10B981' }
            ]
          };
          const top = d.topProducts ?? [];
          this.pieData = {
            labels: top.map((t: any) => t.productName ?? t.ProductName ?? ''),
            datasets: [{ label: 'Quantity', data: top.map((t: any) => t.qty ?? t.Qty ?? 0), backgroundColor: top.map((_: any, i: number) => this.pieColors[i % this.pieColors.length]) }]
          };
        } catch (e) { console.warn('Chart build error', e); }
      } else if (!res) {
        this.loadError = true;
      }
      this.widgetsLoading = this.chartsLoading = this.tablesLoading = false;
      this.cdr.detectChanges();
    });
  }

  onBarChartClick(evt: any): void {
    this.router.navigate(['/app/sales/invoice'], { queryParams: { from: this.fromDateStr, to: this.toDateStr } });
  }

  onPieChartClick(evt: any): void {
    try {
      const active = evt?.active ?? [];
      if (active.length > 0) {
        const idx = active[0].index ?? 0;
        const label = this.pieData?.labels?.[idx] ?? null;
        if (label) {
          this.router.navigate(['/app/product'], { queryParams: { q: label } });
          return;
        }
      }
    } catch (e) { /* ignore */ }
    this.router.navigate(['/app/product']);
  }
}
