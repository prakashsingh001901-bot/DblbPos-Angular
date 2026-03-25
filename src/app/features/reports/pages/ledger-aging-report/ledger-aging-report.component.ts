import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-ledger-aging-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './ledger-aging-report.component.html',
  styleUrls: ['./ledger-aging-report.component.scss']
})
export class LedgerAgingReportComponent implements OnInit {
  toDate = '';
  agingInterval = 30;
  numberOfBuckets = 4;
  ledgerId = 0;
  accountGroupId = 0;
  loading = false;
  searched = false;
  company: any = {};
  ledgers: any[] = [];
  accountGroups: any[] = [];
  reportData: any[] = [];
  columns: string[] = [];

  constructor(private reportService: ReportService, private notify: NotificationService, public permissions: PermissionService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.toDate = this.toISODate(new Date());
    this.reportService.getCompanyInfo().subscribe(r => { if (r?.success) this.company = r.data; });
    this.reportService.getLedgers().subscribe(r => { if (r?.success) this.ledgers = r.data; });
    this.reportService.getAccountGroups().subscribe(r => { if (r?.success) this.accountGroups = r.data; });
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) { this.notify.warning('No permission'); return; }
    this.loading = true; this.searched = true;
    this.reportService.getLedgerAging(this.toDate, this.agingInterval, this.numberOfBuckets, this.ledgerId, this.accountGroupId).subscribe({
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
