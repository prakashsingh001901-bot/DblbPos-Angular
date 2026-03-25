import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

@Component({
  selector: 'app-profit-loss-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './profit-loss-report.component.html',
  styleUrls: ['./profit-loss-report.component.scss']
})
export class ProfitLossReportComponent implements OnInit {
  fromDate = '';
  toDate = '';
  loading = false;
  searched = false;
  company: any = {};
  income: any[] = [];
  expenses: any[] = [];
  totalIncome = 0;
  totalExpenses = 0;

  constructor(private reportService: ReportService, private notify: NotificationService, public permissions: PermissionService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const now = new Date();
    this.fromDate = this.toISODate(new Date(now.getFullYear(), 0, 1));
    this.toDate = this.toISODate(now);
    this.reportService.getCompanyInfo().subscribe(r => { if (r?.success) this.company = r.data; });
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) { this.notify.warning('No permission'); return; }
    this.loading = true; this.searched = true;
    this.reportService.getProfitLoss(this.fromDate, this.toDate).subscribe({
      next: (r) => {
        if (r?.success) {
          this.income = r.income || [];
          this.expenses = r.expenses || [];
          this.totalIncome = this.income.reduce((s: number, i: any) => s + (i.credit || 0), 0);
          this.totalExpenses = this.expenses.reduce((s: number, i: any) => s + (i.debit || 0), 0);
        } else { this.income = []; this.expenses = []; }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => { this.loading = false; this.cdr.detectChanges(); this.notify.error('Failed to load report'); }
    });
  }

  get netProfitLoss(): number { return this.totalIncome - this.totalExpenses; }
  printReport(): void { window.print(); }
  private toISODate(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
}
