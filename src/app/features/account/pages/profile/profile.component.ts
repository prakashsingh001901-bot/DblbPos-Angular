import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '@app/core/services/api.service';
import { NotificationService } from '@app/core/services/notification.service';
import { AuthService } from '@app/core/authentication/auth.service';
import { TenantStateService } from '@app/core/services/tenant-state.service';
import { SearchableSelectComponent } from '@app/shared/components/searchable-select/searchable-select.component';

interface ProfileData {
  firstName: string;
  lastName: string;
  email: string;
  roleName: string;
  phoneNumber: string;
  defaultWarehouseId: number;
  warehouses: { warehouseId: number; name: string }[];
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './profile.component.html',
  styleUrls: ['./profile.component.scss']
})
export class ProfileComponent implements OnInit {
  isLoading = true;
  isSaving = false;

  firstName = '';
  lastName = '';
  email = '';
  roleName = '';
  phoneNumber = '';
  warehouseId = 0;
  private originalWarehouseId = 0;
  warehouses: { warehouseId: number; name: string }[] = [];
  warehouseOptions: { value: number; label: string }[] = [];

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private auth: AuthService,
    private tenantState: TenantStateService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadProfile();
  }

  loadProfile(): void {
    this.isLoading = true;
    this.api.get<ProfileData>('/Auth/profile/me').subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const d = res.data;
          this.firstName = d.firstName;
          this.lastName = d.lastName;
          this.email = d.email;
          this.roleName = d.roleName;
          this.phoneNumber = d.phoneNumber || '';
          this.warehouses = d.warehouses || [];
          this.warehouseId = d.defaultWarehouseId || 0;
          this.originalWarehouseId = this.warehouseId;

          this.warehouseOptions = this.warehouses
            .sort((a, b) => a.warehouseId - b.warehouseId)
            .map(w => ({ value: w.warehouseId, label: w.name }));

          if (this.warehouses.length > 0 && this.warehouseId === 0) {
            this.warehouseOptions.unshift({ value: 0, label: 'No Default Warehouse' });
          }
          if (this.warehouses.length === 0) {
            this.warehouseOptions = [{ value: 0, label: 'No Warehouse Allocated' }];
          }
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to load profile');
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  save(): void {
    if (this.isSaving) return;

    if (this.phoneNumber && !/^[\+]?[\d\s\-\(\)]{7,20}$/.test(this.phoneNumber)) {
      this.notify.warning('Please enter a valid phone number');
      return;
    }

    this.isSaving = true;
    const payload = {
      firstName: this.firstName,
      lastName: this.lastName,
      phoneNumber: this.phoneNumber,
      warehouseId: this.warehouseId
    };

    this.api.post('/Auth/profile/update', payload).subscribe({
      next: async (res: any) => {
        if (res.success) {
          this.notify.success(res.message || 'Your profile has been updated');
          // Update localStorage user object
          const user = this.auth.getCurrentUser();
          if (user) {
            user.firstName = this.firstName;
            user.lastName = this.lastName;
            user.phoneNumber = this.phoneNumber;
            localStorage.setItem('user', JSON.stringify(user));
          }
          // If warehouse changed, refresh JWT + notify header (same as header warehouse switch)
          if (this.warehouseId !== this.originalWarehouseId) {
            await this.auth.refreshTokenAsync();
            this.tenantState.notifyWarehouseChanged();
          }
          this.loadProfile();
        } else {
          this.notify.error(res.message || 'Failed to update profile');
        }
        this.isSaving = false;
        this.cdr.detectChanges();
      },
      error: (err: any) => {
        this.notify.error(err?.error?.message || 'Failed to update profile');
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }
}
