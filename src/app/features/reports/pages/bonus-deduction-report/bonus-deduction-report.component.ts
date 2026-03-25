import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ReportService } from '../../services/report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-bonus-deduction-report',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './bonus-deduction-report.component.html',
  styleUrls: ['./bonus-deduction-report.component.scss']
})
export class BonusDeductionReportComponent implements OnInit {
  fromDate = '';
  toDate = '';
  employeeId = 0;
  salaryMonth = '';
  loading = false;
  searched = false;
  company: any = {};
  employees: any[] = [];
  salaryMonths: any[] = [];
  reportData: any[] = [];

  constructor(private reportService: ReportService, private notify: NotificationService, public permissions: PermissionService, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    const now = new Date();
    this.fromDate = this.toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    this.toDate = this.toISODate(now);
    this.reportService.getCompanyInfo().subscribe(r => { if (r?.success) this.company = r.data; });
    this.reportService.getEmployees().subscribe(r => { if (r?.success) this.employees = r.data; });
    this.reportService.getSalaryMonths().subscribe(r => { if (r?.success) this.salaryMonths = r.data; });
  }

  search(): void {
    if (!this.permissions.canShow('Reports')) { this.notify.warning('No permission'); return; }
    this.loading = true; this.searched = true;
    this.reportService.getBonusDeduction(this.fromDate, this.toDate, this.employeeId, this.salaryMonth).subscribe({
      next: (r) => { this.reportData = r?.success ? r.data || [] : []; this.loading = false; this.cdr.detectChanges(); },
      error: () => { this.loading = false; this.cdr.detectChanges(); this.notify.error('Failed to load report'); }
    });
  }

  printReport(): void { window.print(); }
  private toISODate(d: Date): string { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
}
