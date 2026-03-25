import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { CompanyService } from '../../services/company.service';
import { NotificationService } from '@core/services/notification.service';

@Component({
  selector: 'app-email-whatsapp-settings',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './email-whatsapp-settings.component.html',
  styleUrls: ['./email-whatsapp-settings.component.scss']
})
export class EmailWhatsappSettingsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  isSaving = false;

  model: any = {
    emailSettingId: 0,
    mailHost: '',
    mailPort: 0,
    mailAddress: '',
    password: '',
    mailFromname: '',
    encryptionName: '',
    whatsAppApi: '',
    mobileNo: '',
    message: '',
    msDirectoryId: '',
    msClientId: '',
    msClientSecret: '',
    msFromEmail: ''
  };

  constructor(
    private companyService: CompanyService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    this.isLoading = true;
    this.companyService.getEmailSetting().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  save(): void {
    if (!this.model.mailHost?.trim()) {
      this.notify.error('Mail Host is required'); return;
    }
    if (!this.model.mailPort) {
      this.notify.error('Mail Port is required'); return;
    }
    if (!this.model.mailAddress?.trim()) {
      this.notify.error('Mail Address is required'); return;
    }
    const oauth2Configured = this.model.msDirectoryId?.trim()
      && this.model.msClientId?.trim()
      && this.model.msClientSecret?.trim();
    if (!this.model.password?.trim() && !oauth2Configured) {
      this.notify.error('Password is required unless all three Microsoft 365 OAuth2 fields are filled'); return;
    }

    this.isSaving = true;
    this.companyService.updateEmailSetting(this.model).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) {
          this.notify.success('Updated successfully');
        } else {
          this.notify.error(r.message || 'Update failed');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.notify.error('Error updating settings');
        this.cdr.detectChanges();
      }
    });
  }
}
