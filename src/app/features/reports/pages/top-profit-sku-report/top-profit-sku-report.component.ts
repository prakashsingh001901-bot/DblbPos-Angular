import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-top-profit-sku-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './top-profit-sku-report.component.html',
  styleUrls: ['./top-profit-sku-report.component.scss']
})
export class TopProfitSkuReportComponent implements OnInit {
  fromDate = '';
  toDate = '';
  productId = 0;
  warehouseId = 0;
  groupId = 0;
  brandId = 0;
  loading = false;
  searched = false;
  company: any = {};
  products: any[] = [];
  categories: any[] = [];
  reportData: any[] = [];
  columns: string[] = [];

  constructor(private reportService: ReportService, private notify: NotificationService, public permissions: PermissionService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const now = new Date();
    this.fromDate = this.toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 30));
    this.toDate = this.toISODate(now);
    this.reportService.getCompanyInfo().subscribe(r => { if (r?.success) this.company = r.data; });
    this.reportService.getProducts().subscribe(r => { if (r?.success) this.products = r.data; });
    this.reportService.getCategories().subscribe(r => { if (r?.success) this.categories = r.data; });
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) { this.notify.warning('No permission'); return; }
    this.loading = true; this.searched = true;
    this.reportService.getTopProfitSKUs(this.fromDate, this.toDate, this.productId, this.warehouseId, this.groupId, this.brandId).subscribe({
      next: (r) => {
        this.reportData = r?.success ? r.data || [] : [];
        this.columns = this.reportData.length > 0 ? Object.keys(this.reportData[0]) : [];
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); this.notify.error('Failed to load report'); }
    });
  }

  printReport(): void { window.print(); }
  private toISODate(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
}
