import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-stock-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './stock-report.component.html',
  styleUrls: ['./stock-report.component.scss']
})
export class StockReportComponent implements OnInit {
  groupId = 0; productId = 0; loading = false; searched = false;
  company: any = {}; groups: any[] = []; products: any[] = []; reportData: any[] = [];

  constructor(private reportService: ReportService, private notify: NotificationService, public permissions: PermissionService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.reportService.getCompanyInfo().subscribe(r => { if (r?.success) this.company = r.data; });
    this.reportService.getProducts().subscribe(r => { if (r?.success) this.products = r.data; });
    this.reportService.getCategories().subscribe(r => { if (r?.success) this.groups = r.data; });
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) { this.notify.warning('No permission'); return; }
    this.loading = true; this.searched = true;
    this.reportService.getStockReport(this.groupId, this.productId).subscribe({
      next: (r) => { this.reportData = r?.success ? r.data || [] : []; this.loading = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.cdr.detectChanges(); this.notify.error('Failed to load report'); }
    });
  }

  get totalStock(): number { return this.reportData.reduce((s, i) => s + (i.stock || 0), 0); }
  get totalStockValue(): number { return this.reportData.reduce((s, i) => s + (i.stockvalue || 0), 0); }

  printReport(): void { window.print(); }
}
