import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-cash-book-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './cash-book-report.component.html',
  styleUrls: ['./cash-book-report.component.scss']
})
export class CashBookReportComponent implements OnInit {
  fromDate = '';
  toDate = '';
  ledgerId = 0;
  loading = false;
  searched = false;

  company: any = {};
  ledgers: any[] = [];
  reportData: any[] = [];
  opening: any[] = [];
  openingBalance = 0;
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
    this.reportService.getLedgersByGroup(3).subscribe(r => { if (r?.success) this.ledgers = r.data; });
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) {
      this.notify.warning('You do not have permission to view this report.');
      return;
    }
    this.loading = true;
    this.searched = true;
    this.reportService.getCashBook(this.fromDate, this.toDate, this.ledgerId)
      .subscribe({
        next: (r) => {
          if (r?.success) {
            this.reportData = r.data || [];
            this.opening = r.opening || [];
            this.openingBalance = this.opening.reduce((s: number, o: any) => s + (o.debit || 0) - (o.credit || 0), 0);
            this.totalDebit = this.reportData.reduce((s: number, i: any) => s + (i.debit || 0), 0);
            this.totalCredit = this.reportData.reduce((s: number, i: any) => s + (i.credit || 0), 0);
          } else {
            this.reportData = [];
          }
          this.loading = false;
          this.cdr.detectChanges();
        },
        error: () => { this.loading = false; this.cdr.detectChanges(); this.notify.error('Failed to load report'); }
      });
  }

  printReport(): void { window.print(); }

  private toISODate(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
