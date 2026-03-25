import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface UserView {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  fullName: string;
  roleName: string;
  phoneNumber: string;
  userType: string;
  isActive: boolean;
  addedDate: string;
}

interface EditUserForm {
  id: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string;
  roleName: string;
  userType: string;
  dashboardId: number;
  salesShortClose: boolean;
  salesReOpen: boolean;
  approveSalesForecast: boolean;
  budgetApproval: boolean;
  purchaseShortClose: boolean;
  purchaseReOpen: boolean;
  approvePurchaseForecast: boolean;
  approveProductionForecast: boolean;
  purchaseQuotationApproval: boolean;
  purchaseOrderApproval: boolean;
  purchaseOrderReOpen: boolean;
  purchaseQuotationReOpen: boolean;
  purchaseQuotationClose: boolean;
  mrsApproval: boolean;
}

interface AddUserForm {
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string;
  password: string;
  confirmPassword: string;
  roleName: string;
  userType: string;
  dashboardId: number;
}

interface ResetPasswordForm {
  userId: string;
  userName: string;
  newPassword: string;
  confirmPassword: string;
}

interface RoleLookup { id: string; name: string; moduleCount: number; }
interface UserTypeLookup { id: number; userType: string; isSingleVendorMappingOnly: boolean; }
interface DashboardLookup { dashboardId: number; dashboardName: string; }

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './user-list.component.html',
  styleUrls: ['./user-list.component.scss']
})
export class UserListComponent implements OnInit, OnDestroy {
  rowData: UserView[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // Lookups
  roles: RoleLookup[] = [];
  userTypes: UserTypeLookup[] = [];
  dashboards: DashboardLookup[] = [];
  roleOptions: { text: string; value: string }[] = [];
  userTypeOptions: { text: string; value: string }[] = [];
  dashboardOptions: { text: string; value: number }[] = [];

  // Edit modal
  showEditModal = false;
  editTitle = '';
  isSaving = false;
  editModel: EditUserForm = this.emptyEditModel();
  permissionsExpanded = true;

  // Add modal
  showAddModal = false;
  isRegistering = false;
  addModel: AddUserForm = this.emptyAddModel();
  showPassword = false;
  showConfirmPassword = false;

  // Reset password modal
  showResetModal = false;
  isResetting = false;
  resetModel: ResetPasswordForm = this.emptyResetModel();
  showNewPassword = false;
  showConfirmNewPassword = false;

  columnDefs: ColDef[] = [
    {
      headerName: 'Name', field: 'fullName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 160, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openEdit(params.data)
    },
    { headerName: 'Email', field: 'email', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 200, cellRendererParams: { priority: 2 } },
    { headerName: 'Role', field: 'roleName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 1 },
      valueFormatter: (p: any) => p.value === 'SuperAdmin' ? '' : p.value
    },
    { headerName: 'Phone', field: 'phoneNumber', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 130, cellRendererParams: { priority: 3 } },
    { headerName: 'User Type', field: 'userType', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 3 } },
    {
      headerName: 'Added', field: 'addedDate', filter: 'agDateColumnFilter',
      sortable: true, flex: 1, minWidth: 110, cellRendererParams: { priority: 4 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'Status', field: 'isActive', filter: false, sortable: true, width: 110, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => `<span class="status-badge ${params.value ? 'active' : 'inactive'}">${params.value ? 'Active' : 'Inactive'}</span>`
    },
    {
      headerName: 'Action', field: 'id', filter: false, sortable: false, width: 150, pinned: 'right', cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        if (params.data?.roleName === 'SuperAdmin') return '';
        const active = params.data?.isActive;
        return `<div class="action-btns">
          <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil-fill"></i></button>
          <button class="btn-icon key" data-action="resetpw" title="Reset Password"><i class="bi bi-key-fill"></i></button>
          <button class="btn-icon ${active ? 'delete' : 'edit'}" data-action="toggle" title="${active ? 'Deactivate' : 'Activate'}">
            <i class="bi bi-${active ? 'person-slash' : 'person-check-fill'}"></i>
          </button>
          <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash-fill"></i></button>
        </div>`;
      },
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(params.data);
        if (action === 'toggle') this.toggleStatus(params.data);
        if (action === 'delete') this.deleteUser(params.data);
        if (action === 'resetpw') this.openResetPassword(params.data);
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50],
    domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-person-lines-fill"></i></div><p>No users found</p></div>'
  };

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService
  ) {}

  ngOnInit(): void {
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
    this.loadData();
  }

  loadLookups(): void {
    this.api.get<any>('/Auth/user-lookups').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const data = res?.data ?? res;
        this.roles = data.roles ?? [];
        this.userTypes = data.userTypes ?? [];
        this.dashboards = data.dashboards ?? [];
        this.roleOptions = this.roles.map(r => ({ text: r.name, value: r.name }));
        this.userTypeOptions = this.userTypes.map(t => ({ text: t.userType, value: t.userType }));
        this.dashboardOptions = this.dashboards.map(d => ({ text: d.dashboardName, value: d.dashboardId }));
        this.cdr.detectChanges();
      }
    });
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<UserView[]>('/Auth/users/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = (res as any)?.data ?? res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  // ─── Edit ───
  openEdit(user: UserView): void {
    if (user.roleName === 'SuperAdmin') return;
    this.api.get<any>(`/Auth/users/${user.id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const d = res?.data ?? res;
        this.editModel = {
          id: d.id,
          firstName: d.firstName ?? '',
          lastName: d.lastName ?? '',
          phoneNumber: d.phoneNumber ?? '',
          email: d.email ?? '',
          roleName: d.roleName ?? '',
          userType: d.userType ?? 'Full User',
          dashboardId: d.dashboardId ?? 2,
          salesShortClose: d.salesShortClose ?? false,
          salesReOpen: d.salesReOpen ?? false,
          approveSalesForecast: d.approveSalesForecast ?? false,
          budgetApproval: d.budgetApproval ?? false,
          purchaseShortClose: d.purchaseShortClose ?? false,
          purchaseReOpen: d.purchaseReOpen ?? false,
          approvePurchaseForecast: d.approvePurchaseForecast ?? false,
          approveProductionForecast: d.approveProductionForecast ?? false,
          purchaseQuotationApproval: d.purchaseQuotationApproval ?? false,
          purchaseOrderApproval: d.purchaseOrderApproval ?? false,
          purchaseOrderReOpen: d.purchaseOrderReOpen ?? false,
          purchaseQuotationReOpen: d.purchaseQuotationReOpen ?? false,
          purchaseQuotationClose: d.purchaseQuotationClose ?? false,
          mrsApproval: d.mrsApproval ?? false
        };
        this.editTitle = `Edit — ${d.firstName ?? ''} ${d.lastName ?? ''}`.trim();
        this.permissionsExpanded = true;
        this.showEditModal = true;
        this.cdr.detectChanges();
      },
      error: () => this.notify.error('Failed to load user details')
    });
  }

  async saveEdit(): Promise<void> {
    if (!this.editModel.firstName?.trim()) { this.notify.warning('First name is required'); return; }
    if (!this.editModel.lastName?.trim()) { this.notify.warning('Last name is required'); return; }
    if (!this.editModel.roleName) { this.notify.warning('Role is required'); return; }
    if (!this.editModel.userType) { this.notify.warning('User type is required'); return; }
    if (!this.editModel.dashboardId || this.editModel.dashboardId <= 0) { this.notify.warning('Please select a valid User Dashboard'); return; }
    if (this.editModel.phoneNumber && !/^[\d\s\-\+\(\)]{7,20}$/.test(this.editModel.phoneNumber)) {
      this.notify.warning('Please enter a valid phone number'); return;
    }

    // Check if new UserType has IsSingleVendorMappingOnly restriction
    const selectedType = this.userTypes.find(t => t.userType === this.editModel.userType);
    if (selectedType?.isSingleVendorMappingOnly) {
      const canProceed = await this.checkVendorMappingForUserType(this.editModel.email);
      if (!canProceed) return;
    }

    this.isSaving = true;
    this.api.put<any>(`/Auth/users/${this.editModel.id}/full`, this.editModel).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) { this.notify.success(res.message ?? 'User updated'); this.showEditModal = false; this.loadData(); }
        else { this.notify.error(res.message ?? 'Operation failed'); }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  closeEditModal(): void { this.showEditModal = false; }

  private checkVendorMappingForUserType(userEmail: string): Promise<boolean> {
    return new Promise<boolean>(resolve => {
      this.api.get<any>(`/UserPartyMapping/vendor-mapping-count/${encodeURIComponent(userEmail)}`)
        .pipe(takeUntil(this.destroy$)).subscribe({
          next: r => {
            const count = r?.data?.count ?? 0;
            if (count > 1) {
              this.notify.warning(
                `Cannot change User Type — this user has ${count} Vendor mappings. ` +
                `Please remove extra Vendor mappings first, as this User Type allows only one.`
              );
              resolve(false);
            } else {
              resolve(true);
            }
          },
          error: () => resolve(true)
        });
    });
  }

  // ─── Add ───
  openAdd(): void {
    this.addModel = this.emptyAddModel();
    this.showPassword = false;
    this.showConfirmPassword = false;
    this.showAddModal = true;
  }

  saveAdd(): void {
    if (!this.addModel.firstName?.trim()) { this.notify.warning('First name is required'); return; }
    if (!this.addModel.lastName?.trim()) { this.notify.warning('Last name is required'); return; }
    if (!this.addModel.email?.trim()) { this.notify.warning('Email is required'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.addModel.email)) { this.notify.warning('Please enter a valid email'); return; }
    if (!this.addModel.password) { this.notify.warning('Password is required'); return; }
    if (this.addModel.password.length < 6) { this.notify.warning('Password must be at least 6 characters'); return; }
    if (this.addModel.password !== this.addModel.confirmPassword) { this.notify.warning('Passwords do not match'); return; }
    if (!this.addModel.roleName) { this.notify.warning('Role is required'); return; }
    if (!this.addModel.userType) { this.notify.warning('User type is required'); return; }
    if (!this.addModel.dashboardId || this.addModel.dashboardId <= 0) { this.notify.warning('Please select a valid User Dashboard'); return; }
    if (this.addModel.phoneNumber && !/^[\d\s\-\+\(\)]{7,20}$/.test(this.addModel.phoneNumber)) {
      this.notify.warning('Please enter a valid phone number'); return;
    }

    this.isRegistering = true;
    const payload = {
      firstName: this.addModel.firstName.trim(),
      lastName: this.addModel.lastName?.trim() ?? '',
      phoneNumber: this.addModel.phoneNumber?.trim() ?? '',
      email: this.addModel.email.trim(),
      password: this.addModel.password,
      roleName: this.addModel.roleName,
      userType: this.addModel.userType,
      dashboardId: this.addModel.dashboardId
    };

    this.api.post<any>('/Auth/users/register', payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isRegistering = false;
        if (res.success) { this.notify.success(res.message ?? 'User registered successfully'); this.showAddModal = false; this.loadData(); }
        else { this.notify.error(res.message ?? 'Registration failed'); }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isRegistering = false;
        this.cdr.detectChanges();
      }
    });
  }

  closeAddModal(): void { this.showAddModal = false; }

  // ─── Toggle Status ───
  async toggleStatus(user: UserView): Promise<void> {
    const action = user.isActive ? 'deactivate' : 'activate';
    const confirmed = await this.notify.confirm(`Are you sure you want to ${action} this user?`, { title: 'Confirm' });
    if (!confirmed) return;

    this.api.put<any>(`/Auth/users/${user.id}/toggle-status`, {}).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) { this.notify.success(res.message ?? 'Status updated'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Failed to update status'); }
      }
    });
  }

  // ─── Delete ───
  async deleteUser(user: UserView): Promise<void> {
    if (user.roleName === 'Admin' || user.roleName === 'SuperAdmin') {
      this.notify.error('Default value cannot be deleted');
      return;
    }

    const confirmed = await this.notify.confirm('Are you sure you want to delete this user?', { title: 'Delete User', type: 'danger' });
    if (!confirmed) return;

    this.api.delete<any>(`/Auth/users/${user.id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) { this.notify.success(res.message ?? 'User deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete because data is already in use'); }
      },
      error: (err) => this.notify.error(err?.error?.message ?? 'Failed to delete user')
    });
  }

  // ─── Reset Password ───
  openResetPassword(user: UserView): void {
    this.resetModel = { userId: user.id, userName: user.fullName || user.email, newPassword: '', confirmPassword: '' };
    this.showNewPassword = false;
    this.showConfirmNewPassword = false;
    this.showResetModal = true;
  }

  saveResetPassword(): void {
    if (!this.resetModel.newPassword) { this.notify.warning('New password is required'); return; }
    if (this.resetModel.newPassword.length < 6) { this.notify.warning('Password must be at least 6 characters'); return; }
    if (this.resetModel.newPassword !== this.resetModel.confirmPassword) { this.notify.warning('Passwords do not match'); return; }

    this.isResetting = true;
    this.api.put<any>(`/Auth/users/${this.resetModel.userId}/reset-password`, { newPassword: this.resetModel.newPassword })
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          this.isResetting = false;
          if (res.success) { this.notify.success(res.message ?? 'Password reset successfully'); this.showResetModal = false; }
          else { this.notify.error(res.message ?? 'Failed to reset password'); }
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.isResetting = false;
          this.notify.error(err?.error?.message ?? 'Failed to reset password');
          this.cdr.detectChanges();
        }
      });
  }

  closeResetModal(): void { this.showResetModal = false; }

  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  private emptyEditModel(): EditUserForm {
    return {
      id: '', firstName: '', lastName: '', phoneNumber: '', email: '',
      roleName: '', userType: 'Full User', dashboardId: 2,
      salesShortClose: false, salesReOpen: false, approveSalesForecast: false,
      budgetApproval: false, purchaseShortClose: false, purchaseReOpen: false,
      approvePurchaseForecast: false, approveProductionForecast: false,
      purchaseQuotationApproval: false, purchaseOrderApproval: false,
      purchaseOrderReOpen: false, purchaseQuotationReOpen: false,
      purchaseQuotationClose: false, mrsApproval: false
    };
  }

  private emptyAddModel(): AddUserForm {
    return { firstName: '', lastName: '', phoneNumber: '', email: '', password: '', confirmPassword: '', roleName: '', userType: 'Full User', dashboardId: 2 };
  }

  private emptyResetModel(): ResetPasswordForm {
    return { userId: '', userName: '', newPassword: '', confirmPassword: '' };
  }
}

