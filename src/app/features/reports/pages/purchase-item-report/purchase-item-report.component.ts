import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-purchase-item-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './purchase-item-report.component.html',
  styleUrls: ['./purchase-item-report.component.scss']
})
export class PurchaseItemReportComponent implements OnInit {
  fromDate = ''; toDate = ''; productId = 0; warehouseId = 0;
  loading = false; searched = false;
  company: any = {}; products: any[] = []; warehouses: any[] = [];
  reportData: any[] = [];

  constructor(private reportService: ReportService, private notify: NotificationService, public permissions: PermissionService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const now = new Date(); const y = new Date(now); y.setDate(now.getDate() - 30);
    this.fromDate = this.toISO(y); this.toDate = this.toISO(now);
    this.reportService.getCompanyInfo().subscribe(r => { if (r?.success) this.company = r.data; });
    this.reportService.getProducts().subscribe(r => { if (r?.success) this.products = r.data; });
    this.reportService.getLedgers().subscribe(r => {
      if (r?.success) this.warehouses = (r.data as any[]).filter((l: any) => l.accountGroupId === 0) || [];
    });
  }

  loadWarehouses(): void {
    this.reportService.getLedgers().subscribe(); // warehouses already loaded via lookups
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) { this.notify.warning('No permission'); return; }
    this.loading = true; this.searched = true;
    this.reportService.getPurchaseByItem(this.fromDate, this.toDate, this.productId, this.warehouseId).subscribe({
      next: (r) => { this.reportData = r?.success ? r.data || [] : []; this.loading = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.cdr.detectChanges(); this.notify.error('Failed to load report'); }
    });
  }

  get totalAmount(): number { return this.reportData.reduce((s, i) => s + (i.totalAmount || 0), 0); }

  printReport(): void { window.print(); }
  private toISO(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
}
