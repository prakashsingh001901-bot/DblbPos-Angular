import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { TenantStateService } from '@core/services/tenant-state.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface UserEmail {
  email: string;
}

interface WarehouseItem {
  warehouseId: number;
  name: string;
  isDefault?: boolean;
}

@Component({
  selector: 'app-user-warehouse-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchableSelectComponent],
  templateUrl: './user-warehouse-mapping.component.html',
  styleUrls: ['./user-warehouse-mapping.component.scss']
})
export class UserWarehouseMappingComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  users: UserEmail[] = [];
  selectedEmail = '';

  allWarehouses: WarehouseItem[] = [];
  selectedWarehouses: WarehouseItem[] = [];

  isLoading = true;
  isSaving = false;

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private tenantState: TenantStateService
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
    this.api.get<any>('/UserWarehouseMapping/users')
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
    this.allWarehouses = [];
    this.selectedWarehouses = [];

    if (!this.selectedEmail) {
      this.cdr.detectChanges();
      return;
    }

    this.isLoading = true;
    this.cdr.detectChanges();

    // Load all warehouses and assigned warehouses in parallel
    this.api.get<any>('/Warehouse/list')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (warehouseRes) => {
          const allWh: WarehouseItem[] = (warehouseRes.data || []).map((w: any) => ({
            warehouseId: w.warehouseId,
            name: w.name
          }));

          this.api.get<any>(`/UserWarehouseMapping/assigned/${encodeURIComponent(this.selectedEmail)}`)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: (assignedRes) => {
                if (assignedRes.success) {
                  this.selectedWarehouses = (assignedRes.data || []).map((w: any) => ({
                    warehouseId: w.warehouseId,
                    name: w.name,
                    isDefault: w.isDefault
                  }));
                }

                // Remove already-assigned warehouses from the "all" list
                const assignedIds = new Set(this.selectedWarehouses.map(w => w.warehouseId));
                this.allWarehouses = allWh.filter(w => !assignedIds.has(w.warehouseId));

                this.isLoading = false;
                this.cdr.detectChanges();
              },
              error: () => {
                this.notify.error('Failed to load assigned warehouses');
                this.isLoading = false;
                this.cdr.detectChanges();
              }
            });
        },
        error: () => {
          this.notify.error('Failed to load warehouses');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  addWarehouse(warehouse: WarehouseItem): void {
    if (this.isSaving) return;
    this.isSaving = true;

    this.api.post<any>('/UserWarehouseMapping/add', {
      email: this.selectedEmail,
      warehouseId: warehouse.warehouseId
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            // Move from allWarehouses to selectedWarehouses
            this.selectedWarehouses.push({
              warehouseId: warehouse.warehouseId,
              name: warehouse.name,
              isDefault: false
            });
            this.allWarehouses = this.allWarehouses.filter(w => w.warehouseId !== warehouse.warehouseId);
            this.notify.success('Warehouse added');
            this.tenantState.notifyWarehouseChanged();
          } else {
            this.notify.error(res.message || 'Failed to add warehouse');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to add warehouse');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  removeWarehouse(warehouse: WarehouseItem): void {
    if (this.isSaving) return;
    this.isSaving = true;

    this.api.post<any>('/UserWarehouseMapping/remove', {
      email: this.selectedEmail,
      warehouseId: warehouse.warehouseId
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            // Move from selectedWarehouses to allWarehouses
            this.allWarehouses.push({
              warehouseId: warehouse.warehouseId,
              name: warehouse.name
            });
            this.selectedWarehouses = this.selectedWarehouses.filter(w => w.warehouseId !== warehouse.warehouseId);
            this.notify.success('Warehouse removed');
            this.tenantState.notifyWarehouseChanged();
          } else {
            this.notify.error(res.message || 'Failed to remove warehouse');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to remove warehouse');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }

  setAsDefault(warehouse: WarehouseItem): void {
    if (this.isSaving) return;
    this.isSaving = true;

    this.api.post<any>('/UserWarehouseMapping/set-default', {
      email: this.selectedEmail,
      warehouseId: warehouse.warehouseId
    }).pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            // Update local isDefault flags
            for (const w of this.selectedWarehouses) {
              w.isDefault = (w.warehouseId === warehouse.warehouseId);
            }
            this.notify.success('Default warehouse updated');
            this.tenantState.notifyWarehouseChanged();
          } else {
            this.notify.error(res.message || 'Failed to set default');
          }
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to set default warehouse');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }
}
