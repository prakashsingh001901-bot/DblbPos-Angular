import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { AuthService } from '@core/authentication/auth.service';

@Component({
  selector: 'app-force-change-password',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './force-change-password.component.html',
  styleUrls: ['./force-change-password.component.scss']
})
export class ForceChangePasswordComponent {
  isSaving = false;

  oldPassword = '';
  newPassword = '';
  confirmPassword = '';

  showOldPassword = false;
  showNewPassword = false;
  showConfirmPassword = false;

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private router: Router,
    private authService: AuthService
  ) {}

  save(): void {
    if (this.isSaving) return;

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
    if (this.newPassword !== this.confirmPassword) {
      this.notify.warning('The new password and confirmation password do not match');
      return;
    }
    if (this.oldPassword === this.newPassword) {
      this.notify.warning('New password must be different from the current temporary password');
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
          this.notify.success(res.message || 'Password changed successfully!');
          
          // Re-evaluate user role to redirect appropriately
          const user = this.authService.getCurrentUser();
          if (user?.roleName === 'SuperAdmin') {
            this.router.navigate(['/saas/dashboard']);
          } else {
            this.router.navigate(['/app/dashboard']);
          }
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

  logout(): void {
    this.authService.logout();
  }
}
