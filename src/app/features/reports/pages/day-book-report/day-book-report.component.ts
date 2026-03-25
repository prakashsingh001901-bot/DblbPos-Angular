import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-day-book-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './day-book-report.component.html',
  styleUrls: ['./day-book-report.component.scss']
})
export class DayBookReportComponent implements OnInit {
  fromDate = '';
  toDate = '';
  ledgerId = 0;
  voucherTypeId = 0;
  isDetails = false;
  loading = false;
  searched = false;

  company: any = {};
  ledgers: any[] = [];
  voucherTypes: any[] = [];
  reportData: any[] = [];
  totalDebit = 0;
  totalCredit = 0;

  constructor(
    private reportService: ReportService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    this.fromDate = this.toISODate(yesterday);
    this.toDate = this.toISODate(now);
    this.loadLookups();
  }

  private loadLookups(): void {
    this.reportService.getCompanyInfo().subscribe(r => { if (r?.success) this.company = r.data; });
    this.reportService.getLedgers().subscribe(r => { if (r?.success) this.ledgers = r.data; });
    this.reportService.getVoucherTypes().subscribe(r => { if (r?.success) this.voucherTypes = r.data; });
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) {
      this.notify.warning('You do not have permission to view this report.');
      return;
    }
    this.loading = true;
    this.searched = true;
    this.reportService.getDayBook(this.fromDate, this.toDate, this.voucherTypeId, this.ledgerId, this.isDetails)
      .subscribe({
        next: (r) => {
          this.reportData = r?.success ? r.data || [] : [];
          this.totalDebit = this.reportData.reduce((s: number, i: any) => s + (i.debit || 0), 0);
          this.totalCredit = this.reportData.reduce((s: number, i: any) => s + (i.credit || 0), 0);
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: () => { this.loading = false; this.cdr.detectChanges(); this.notify.error('Failed to load report'); }
      });
  }

  printReport(): void {
    window.print();
  }

  getVoucherLink(item: any): string | null {
    const type = item.voucherTypeName;
    const id = item.masterId;
    if (!id) return null;
    if (type === 'Purchase Invoice') return `/app/purchase/invoice/view/${id}`;
    if (type === 'Purchase Return') return `/app/purchase/return/view/${id}`;
    if (type === 'Sales Invoice') return `/app/sales/invoice/view/${id}`;
    if (type === 'Sales Return') return `/app/sales/return/view/${id}`;
    if (type === 'Journal Voucher') return `/app/account/voucher/view/${id}`;
    return null;
  }

  private toISODate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}
