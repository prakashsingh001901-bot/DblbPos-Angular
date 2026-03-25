import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { RoleService, PrivilegeItem } from '../../services/role.service';

interface PrivilegeGroup {
  settingType: string;
  items: PrivilegeItem[];
}

@Component({
  selector: 'app-role-permission',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './role-permission.component.html',
  styleUrls: ['./role-permission.component.scss']
})
export class RolePermissionComponent implements OnInit, OnDestroy {
  roleName = '';
  roleId = '';
  privileges: PrivilegeItem[] = [];
  groups: PrivilegeGroup[] = [];
  isLoading = true;
  isSaving = false;
  isReadOnly = false;

  // Select-all checkboxes
  isCreateChecked = false;
  isEditChecked = false;
  isDeleteChecked = false;
  isViewChecked = false;

  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private roleService: RoleService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id') || '';
    if (!id) {
      this.notify.error('Invalid role');
      this.router.navigate(['/app/role']);
      return;
    }
    this.loadData(id);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(roleName: string): void {
    this.isLoading = true;
    this.roleService.getPermissions(roleName).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isLoading = false;
        if (r.success && r.data) {
          this.roleId = r.data.roleId;
          this.roleName = r.data.roleName;
          this.privileges = r.data.privileges || [];
          this.isReadOnly = this.roleName === 'SuperAdmin' || this.roleName === 'Admin';
          this.buildGroups();
        } else {
          this.notify.error(r.message || 'Error loading permissions');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isLoading = false;
        this.notify.error(err?.error?.message || 'Error loading permissions');
        this.cdr.detectChanges();
      }
    });
  }

  private buildGroups(): void {
    const map = new Map<string, PrivilegeItem[]>();
    for (const p of this.privileges) {
      const key = p.settingType || '';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(p);
    }
    this.groups = Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([settingType, items]) => ({
        settingType,
        items: items.sort((a, b) => a.formName.localeCompare(b.formName))
      }));
  }

  onCreateCheckAll(): void {
    this.isCreateChecked = !this.isCreateChecked;
    for (const p of this.privileges) {
      p.addAction = this.isCreateChecked;
    }
  }

  onEditCheckAll(): void {
    this.isEditChecked = !this.isEditChecked;
    for (const p of this.privileges) {
      p.editAction = this.isEditChecked;
    }
  }

  onDeleteCheckAll(): void {
    this.isDeleteChecked = !this.isDeleteChecked;
    for (const p of this.privileges) {
      p.deleteAction = this.isDeleteChecked;
    }
  }

  onViewCheckAll(): void {
    this.isViewChecked = !this.isViewChecked;
    for (const p of this.privileges) {
      p.showAction = this.isViewChecked;
    }
  }

  save(): void {
    if (!this.privileges.length) {
      this.notify.error('Privileges could not be loaded for the selected role');
      return;
    }
    if (!this.roleName) {
      this.notify.error('Please select a valid role before continuing');
      return;
    }

    this.isSaving = true;
    this.roleService.savePermissions(this.roleName, this.privileges)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: r => {
          this.isSaving = false;
          if (r.success) {
            this.notify.success(r.message || 'Updated successfully');
            this.router.navigate(['/app/role']);
          } else {
            this.notify.error(r.message || 'Error saving permissions');
          }
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.isSaving = false;
          this.notify.error(err?.error?.message || 'Error saving permissions');
          this.cdr.detectChanges();
        }
      });
  }

  cancel(): void {
    this.router.navigate(['/app/role']);
  }
}
