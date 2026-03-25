import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface UserEmail {
  email: string;
}

interface ReportItem {
  reportId: number;
  reportName: string;
  tenantId: string;
  active: boolean;
}

@Component({
  selector: 'app-user-report-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './user-report-mapping.component.html',
  styleUrls: ['./user-report-mapping.component.scss']
})
export class UserReportMappingComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  users: UserEmail[] = [];
  selectedEmail = '';

  allReports: ReportItem[] = [];
  selectedReports: ReportItem[] = [];

  isLoading = true;
  isSaving = false;

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadUsers();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadUsers(): void {
    this.isLoading = true;
    this.api.get<any>('/UserReportMapping/users')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.users = res.data || [];
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load users');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  onEmailChange(): void {
    this.allReports = [];
    this.selectedReports = [];

    if (!this.selectedEmail) {
      this.cdr.detectChanges();
      return;
    }

    this.isLoading = true;
    this.cdr.detectChanges();

    this.api.get<any>('/UserReportMapping/all-reports')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (allRes) => {
          const allItems: ReportItem[] = (allRes.data || []).map((r: any) => ({
            reportId: r.reportId,
            reportName: r.reportName,
            tenantId: r.tenantId,
            active: r.active ?? true
          }));

          this.api.get<any>(`/UserReportMapping/assigned/${encodeURIComponent(this.selectedEmail)}`)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: (assignedRes) => {
                if (assignedRes.success) {
                  this.selectedReports = (assignedRes.data || []).map((r: any) => ({
                    reportId: r.reportId,
                    reportName: r.reportName,
                    tenantId: r.tenantId,
                    active: r.active
                  }));
                }

                const assignedIds = new Set(this.selectedReports.map(r => r.reportId));
                this.allReports = allItems.filter(r => !assignedIds.has(r.reportId));

                this.isLoading = false;
                this.cdr.detectChanges();
              },
              error: () => {
                this.notify.error('Failed to load assigned reports');
                this.isLoading = false;
                this.cdr.detectChanges();
              }
            });
        },
        error: () => {
          this.notify.error('Failed to load reports');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  addReport(report: ReportItem): void {
    if (this.isSaving) return;
    this.isSaving = true;

    this.api.post<any>('/UserReportMapping/add', {
      email: this.selectedEmail,
      reportId: report.reportId
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.selectedReports.push({
              reportId: report.reportId,
              reportName: report.reportName,
              tenantId: report.tenantId,
              active: true
            });
            this.allReports = this.allReports.filter(r => r.reportId !== report.reportId);
            this.notify.success('Report added');
          } else {
            this.notify.error(res.message || 'Failed to add report');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'Failed to add report');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  async removeReport(report: ReportItem): Promise<void> {
    const yes = await this.notify.confirm('Are you sure you want to remove this report?', { title: 'Confirm Remove' });
    if (!yes) return;

    if (this.isSaving) return;
    this.isSaving = true;

    this.api.post<any>('/UserReportMapping/remove', {
      email: this.selectedEmail,
      reportId: report.reportId
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.allReports.push({
              reportId: report.reportId,
              reportName: report.reportName,
              tenantId: report.tenantId,
              active: report.active
            });
            this.selectedReports = this.selectedReports.filter(r => r.reportId !== report.reportId);
            this.notify.success('Report removed');
          } else {
            this.notify.error(res.message || 'Failed to remove report');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'Failed to remove report');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  toggleActive(report: ReportItem): void {
    if (this.isSaving) return;
    this.isSaving = true;

    const newActive = !report.active;

    this.api.post<any>('/UserReportMapping/toggle-active', {
      email: this.selectedEmail,
      reportId: report.reportId,
      active: newActive
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            report.active = newActive;
            this.notify.success(`Report ${newActive ? 'activated' : 'deactivated'}`);
          } else {
            this.notify.error(res.message || 'Failed to update status');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'Failed to update status');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }
}
