import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-stock-operation-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './stock-operation-report.component.html',
  styleUrls: ['./stock-operation-report.component.scss']
})
export class StockOperationReportComponent implements OnInit {
  fromDate = ''; toDate = ''; productId = 0; warehouseId = 0; categoryId = 0; brandId = 0;
  loading = false; searched = false;
  company: any = {}; products: any[] = []; categories: any[] = [];
  reportData: any[] = []; columns: string[] = [];

  constructor(private reportService: ReportService, private notify: NotificationService, public permissions: PermissionService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const now = new Date(); const y = new Date(now); y.setDate(now.getDate() - 30);
    this.fromDate = this.toISO(y); this.toDate = this.toISO(now);
    this.reportService.getCompanyInfo().subscribe(r => { if (r?.success) this.company = r.data; });
    this.reportService.getProducts().subscribe(r => { if (r?.success) this.products = r.data; });
    this.reportService.getCategories().subscribe(r => { if (r?.success) this.categories = r.data; });
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) { this.notify.warning('No permission'); return; }
    this.loading = true; this.searched = true;
    this.reportService.getStockOperation(this.fromDate, this.toDate, this.productId, this.warehouseId, this.categoryId, this.brandId).subscribe({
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
  private toISO(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
}
