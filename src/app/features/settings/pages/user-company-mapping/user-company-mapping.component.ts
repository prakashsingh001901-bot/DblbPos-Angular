import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { AuthService } from '@core/authentication/auth.service';
import { TenantStateService } from '@core/services/tenant-state.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface UserEmail {
  email: string;
}

interface CompanyItem {
  companyId: number;
  companyName: string;
  isDefault?: boolean;
}

@Component({
  selector: 'app-user-company-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './user-company-mapping.component.html',
  styleUrls: ['./user-company-mapping.component.scss']
})
export class UserCompanyMappingComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  users: UserEmail[] = [];
  selectedEmail = '';

  allCompanies: CompanyItem[] = [];
  selectedCompanies: CompanyItem[] = [];

  isLoading = true;
  isSaving = false;

  // Permissions
  canShow = false;
  canAdd = false;
  canEdit = false;
  canDelete = false;

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private permissions: PermissionService,
    private authService: AuthService,
    private tenantState: TenantStateService
  ) {}

  ngOnInit(): void {
    this.canShow = this.permissions.canShow('User Company Mapping');
    this.canAdd = this.permissions.canAdd('User Company Mapping');
    this.canEdit = this.permissions.canEdit('User Company Mapping');
    this.canDelete = this.permissions.canDelete('User Company Mapping');

    if (!this.canShow) {
      this.notify.info("You don't have permission to view this page");
      this.isLoading = false;
      return;
    }
    this.loadUsers();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadUsers(): void {
    this.isLoading = true;
    this.api.get<any>('/UserCompanyMapping/users')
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
    this.allCompanies = [];
    this.selectedCompanies = [];

    if (!this.selectedEmail) {
      this.cdr.detectChanges();
      return;
    }

    this.isLoading = true;
    this.cdr.detectChanges();

    // Load all companies
    this.api.get<any>('/UserCompanyMapping/all-companies')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (companyRes) => {
          const allCo: CompanyItem[] = (companyRes.data || []).map((c: any) => ({
            companyId: c.companyId,
            companyName: c.companyName
          }));

          // Load assigned companies
          this.api.get<any>(`/UserCompanyMapping/assigned/${encodeURIComponent(this.selectedEmail)}`)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: (assignedRes) => {
                if (assignedRes.success) {
                  this.selectedCompanies = (assignedRes.data || []).map((c: any) => ({
                    companyId: c.companyId,
                    companyName: c.companyName,
                    isDefault: c.isDefault
                  }));
                }

                // Remove already-assigned companies from the "all" list
                const assignedIds = new Set(this.selectedCompanies.map(c => c.companyId));
                this.allCompanies = allCo.filter(c => !assignedIds.has(c.companyId));

                this.isLoading = false;
                this.cdr.detectChanges();
              },
              error: () => {
                this.notify.error('Failed to load assigned companies');
                this.isLoading = false;
                this.cdr.detectChanges();
              }
            });
        },
        error: () => {
          this.notify.error('Failed to load companies');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  addCompany(company: CompanyItem): void {
    if (!this.canAdd) {
      this.notify.info("You don't have permission to add");
      return;
    }
    if (this.isSaving) return;
    this.isSaving = true;

    this.api.post<any>('/UserCompanyMapping/add', {
      email: this.selectedEmail,
      companyId: company.companyId
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.selectedCompanies.push({
              companyId: company.companyId,
              companyName: company.companyName,
              isDefault: false
            });
            this.allCompanies = this.allCompanies.filter(c => c.companyId !== company.companyId);
            this.notify.success('Company added');
          } else {
            this.notify.error(res.message || 'Failed to add company');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'Failed to add company');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  removeCompany(company: CompanyItem): void {
    if (!this.canDelete) {
      this.notify.info("You don't have permission to delete");
      return;
    }
    if (this.isSaving) return;
    this.isSaving = true;

    this.api.post<any>('/UserCompanyMapping/remove', {
      email: this.selectedEmail,
      companyId: company.companyId
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.allCompanies.push({
              companyId: company.companyId,
              companyName: company.companyName
            });
            this.selectedCompanies = this.selectedCompanies.filter(c => c.companyId !== company.companyId);
            this.notify.success('Company removed');
          } else {
            this.notify.error(res.message || 'Failed to remove company');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'Failed to remove company');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  setAsDefault(company: CompanyItem): void {
    if (!this.canEdit) {
      this.notify.info("You don't have permission to edit");
      return;
    }
    if (this.isSaving) return;
    this.isSaving = true;

    this.api.post<any>('/UserCompanyMapping/set-default', {
      email: this.selectedEmail,
      companyId: company.companyId
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            for (const c of this.selectedCompanies) {
              c.isDefault = (c.companyId === company.companyId);
            }
            const currentUser = this.authService.getCurrentUser();
            if (currentUser && currentUser.email.toLowerCase() === this.selectedEmail.toLowerCase()) {
              this.tenantState.notifyCompanyChanged();
              this.notify.success('Default company updated. Refreshing your session...');
            } else {
              this.notify.success('Default company updated. The user needs to logout and login for changes to take effect.');
            }
          } else {
            this.notify.error(res.message || 'Failed to set default');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.notify.error(err?.error?.message || 'Failed to set default company');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }
}
