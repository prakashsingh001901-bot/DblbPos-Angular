import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '@app/core/services/api.service';
import { NotificationService } from '@app/core/services/notification.service';

@Component({
  selector: 'app-change-password',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './change-password.component.html',
  styleUrls: ['./change-password.component.scss']
})
export class ChangePasswordComponent {
  isSaving = false;

  oldPassword = '';
  newPassword = '';
  confirmPassword = '';

  showOldPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;

  constructor(
    private api: ApiService,
    private notify: NotificationService
  ) {}

  save(): void {
    if (this.isSaving) return;

    // Validations matching Blazor's InputModel attributes + common extras
    if (!this.oldPassword.trim()) {
      this.notify.warning('Current password is required');
      return;
    }
    if (!this.newPassword.trim()) {
      this.notify.warning('New password is required');
      return;
    }
    if (this.newPassword.length < 6) {
      this.notify.warning('New password must be at least 6 characters long');
      return;
    }
    if (this.newPassword.length > 100) {
      this.notify.warning('New password must be at most 100 characters long');
      return;
    }
    if (!this.confirmPassword.trim()) {
      this.notify.warning('Confirm password is required');
      return;
    }
    if (this.newPassword !== this.confirmPassword) {
      this.notify.warning('The new password and confirmation password do not match');
      return;
    }
    if (this.oldPassword === this.newPassword) {
      this.notify.warning('New password must be different from the current password');
      return;
    }

    this.isSaving = true;
    const payload = {
      oldPassword: this.oldPassword,
      newPassword: this.newPassword
    };

    this.api.post('/Auth/change-password', payload).subscribe({
      next: (res: any) => {
        if (res.success) {
          this.notify.success(res.message || 'Your password has been changed');
          this.oldPassword = '';
          this.newPassword = '';
          this.confirmPassword = '';
        } else {
          this.notify.error(res.message || 'Failed to change password');
        }
        this.isSaving = false;
      },
      error: (err: any) => {
        this.notify.error(err?.error?.message || 'Failed to change password');
        this.isSaving = false;
      }
    });
  }
}
