import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-sales-customer-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './sales-customer-report.component.html',
  styleUrls: ['./sales-customer-report.component.scss']
})
export class SalesCustomerReportComponent implements OnInit {
  fromDate = ''; toDate = ''; ledgerId = 0; loading = false; searched = false;
  company: any = {}; ledgers: any[] = []; reportData: any[] = [];

  constructor(private reportService: ReportService, private notify: NotificationService, public permissions: PermissionService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const now = new Date(); const y = new Date(now); y.setDate(now.getDate() - 30);
    this.fromDate = this.toISO(y); this.toDate = this.toISO(now);
    this.reportService.getCompanyInfo().subscribe(r => { if (r?.success) this.company = r.data; });
    this.reportService.getLedgersByGroup(26).subscribe(r => { if (r?.success) this.ledgers = r.data; });
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) { this.notify.warning('No permission'); return; }
    this.loading = true; this.searched = true;
    this.reportService.getSalesByCustomer(this.fromDate, this.toDate, this.ledgerId).subscribe({
      next: (r) => { this.reportData = r?.success ? r.data || [] : []; this.loading = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.cdr.detectChanges(); this.notify.error('Failed to load report'); }
    });
  }

  get totalGrand(): number { return this.reportData.reduce((s, i) => s + (i.grandTotal || 0), 0); }

  printReport(): void { window.print(); }
  private toISO(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
}
