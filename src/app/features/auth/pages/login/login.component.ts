import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute, RouterModule } from '@angular/router';
import { AuthService } from '@core/authentication/auth.service';
import { NotificationService } from '@core/services/notification.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss']
})
export class LoginComponent implements OnInit {
  email = '';
  password = '';
  rememberMe = false;
  showPassword = false;
  errorMessage = '';
  isLoading = false;
  returnUrl = '';

  constructor(
    private authService: AuthService,
    private router: Router,
    private route: ActivatedRoute,
    private notificationService: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    // If already logged in, redirect
    if (this.authService.isLoggedIn()) {
      const user = this.authService.getCurrentUser();
      if (user?.roleName === 'SuperAdmin') {
        this.router.navigate(['/saas/dashboard']);
      } else {
        this.router.navigate(['/app/dashboard']);
      }
    }
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '';

    // Show a message when force-logged-out due to session replacement
    const errorParam = this.route.snapshot.queryParams['error'];
    if (errorParam === 'session_replaced') {
      this.errorMessage = 'Your account was signed in from another device. Please log in again.';
    }
  }

  onSubmit(): void {
    this.errorMessage = '';

    if (!this.email || !this.password) {
      this.errorMessage = 'Email and password are required';
      return;
    }

    this.isLoading = true;

    this.authService.login({ email: this.email, password: this.password })
      .subscribe({
        next: (response) => {
          this.isLoading = false;
          if (response.success) {
            let target = response.user.roleName === 'SuperAdmin'
              ? '/saas/dashboard'
              : (this.returnUrl || '/app/dashboard');

            if (response.requiresPasswordReset) {
              target = '/force-change-password';
            }

            // Navigate first, show toast after navigation settles
            this.router.navigate([target]).then(() => {
              if (response.requiresPasswordReset) {
                this.notificationService.warning('Please change your temporary password to continue.');
              } else {
                this.notificationService.success('Login successful');
              }
            });
          } else {
            this.errorMessage = response.message || 'Login failed';
            this.cdr.detectChanges();
          }
        },
        error: (err) => {
          this.isLoading = false;
          this.errorMessage = err.error?.message || err.message || 'Login failed';
          this.cdr.detectChanges();
        }
      });
  }
}
