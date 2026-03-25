import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';
import {
  UserPartyMappingService,
  UserPartyMappingItem,
  UserItem,
  PartyItem
} from '../../services/user-party-mapping.service';

@Component({
  selector: 'app-user-party-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './user-party-mapping.component.html',
  styleUrls: ['./user-party-mapping.component.scss']
})
export class UserPartyMappingComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private gridApi!: GridApi;

  // Grid
  rowData: UserPartyMappingItem[] = [];
  isLoading = true;

  columnDefs: ColDef[] = [
    {
      headerName: 'Email', field: 'userEmail', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.id)
    },
    { headerName: 'Name', field: 'userName', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 140 },
    { headerName: 'Party Type', field: 'partyType', filter: 'agTextColumnFilter', sortable: true, width: 120 },
    { headerName: 'Party Name', field: 'partyName', filter: 'agTextColumnFilter', sortable: true, flex: 2, minWidth: 180 },
    { headerName: 'Added By', field: 'addedBy', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 150 },
    {
      headerName: 'Added Date', field: 'addedDate', filter: 'agDateColumnFilter', sortable: true, width: 150,
      cellStyle: { textAlign: 'center' },
      valueFormatter: (p: any) => p.value ? this.formatDateTime(p.value) : ''
    },
    { headerName: 'Modified By', field: 'modifyBy', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 150 },
    {
      headerName: 'Modified Date', field: 'modifyDate', filter: 'agDateColumnFilter', sortable: true, width: 150,
      cellStyle: { textAlign: 'center' },
      valueFormatter: (p: any) => p.value ? this.formatDateTime(p.value) : ''
    },
    {
      headerName: 'Active', field: 'isActive', filter: false, sortable: false, width: 100,
      cellRenderer: (p: any) => {
        const active = p.value;
        return active
          ? '<span class="status-badge active" style="cursor:pointer" data-action="toggle">Active</span>'
          : '<span class="status-badge inactive" style="cursor:pointer" data-action="toggle">Inactive</span>';
      },
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'toggle') this.toggleStatus(p.data);
      }
    },
    {
      headerName: 'Action', field: 'id', filter: false, sortable: false, width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns"><button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button><button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button></div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.id);
        if (a === 'delete') this.confirmDelete(p.data.id);
      }
    }
  ];

  defaultColDef: ColDef = { resizable: true, floatingFilter: true, filterParams: { buttons: ['reset'], debounceMs: 200 } };
  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No records found</p></div>'
  };

  // Filters
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterPartyType = '';
  filterPartyId = 0;
  filterEmail = '';
  filterIsActive: boolean | null = null;
  filterParties: PartyItem[] = [];

  // Lookups
  users: UserItem[] = [];
  userEmailOptions: { value: string; label: string }[] = [];
  partyTypeOptions = [
    { value: 'Vendor', label: 'Vendor' },
    { value: 'Customer', label: 'Customer' }
  ];
  activeOptions = [
    { value: true, label: 'Active' },
    { value: false, label: 'InActive' }
  ];
  filterPartyOptions: { value: number; label: string }[] = [];

  // Modal
  showModal = false;
  modalTitle = '';
  isSaving = false;
  isEditMode = false;

  // Modal form
  model = this.emptyModel();
  modalParties: PartyItem[] = [];
  modalPartyOptions: { value: number; label: string }[] = [];

  // Default dates for reset
  private defaultFromDate = '';
  private defaultToDate = '';

  constructor(
    private svc: UserPartyMappingService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {}

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadLookups();
  }

  // ── Lookups ──

  private loadLookups(): void {
    this.svc.getUsers().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.users = r.data;
          this.userEmailOptions = this.users.map(u => ({ value: u.email, label: u.email }));
        }
      }
    });
    this.svc.getDefaultDates().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.filterFromDate = r.data.fromDate;
          this.filterToDate = r.data.toDate;
          this.defaultFromDate = r.data.fromDate;
          this.defaultToDate = r.data.toDate;
        }
        this.loadData();
      },
      error: () => this.loadData()
    });
  }

  // ── Data ──

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const filter: any = {
      fromDate: this.filterFromDate || null,
      toDate: this.filterToDate || null,
      partyType: this.filterPartyType || null,
      partyId: this.filterPartyId || 0,
      userEmail: this.filterEmail || null,
      isActiveToSearch: this.filterIsActive
    };

    this.svc.getAll(filter).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) {
          this.gridApi?.showNoRowsOverlay();
        } else {
          this.gridApi?.hideOverlay();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  // ── Filters ──

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onFilterPartyTypeChange(val: string): void {
    this.filterPartyType = val;
    this.filterPartyId = 0;
    this.filterPartyOptions = [];
    this.filterParties = [];

    if (!val) return;

    this.svc.getParties(val).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.filterParties = r.data;
          this.filterPartyOptions = r.data.map((p: PartyItem) => ({ value: p.ledgerId, label: p.ledgerName }));
          this.cdr.detectChanges();
        }
      }
    });
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date');
      return;
    }
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const filter: any = {
      fromDate: this.filterFromDate || null,
      toDate: this.filterToDate || null,
      partyType: this.filterPartyType || null,
      partyId: this.filterPartyId || 0,
      userEmail: this.filterEmail || null,
      isActiveToSearch: this.filterIsActive
    };

    this.svc.getAll(filter).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.rowData = r.data ?? [];
        this.isLoading = false;
        if (!this.rowData.length) {
          this.gridApi?.showNoRowsOverlay();
          this.notify.info('No Data Found');
        } else {
          this.gridApi?.hideOverlay();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  onReset(): void {
    this.filterFromDate = this.defaultFromDate;
    this.filterToDate = this.defaultToDate;
    this.filterPartyType = '';
    this.filterPartyId = 0;
    this.filterEmail = '';
    this.filterIsActive = null;
    this.filterParties = [];
    this.filterPartyOptions = [];
    this.loadData();
  }

  // ── Modal ──

  openAdd(): void {
    this.model = this.emptyModel();
    this.isEditMode = false;
    this.modalTitle = 'Add Mapping';
    this.modalParties = [];
    this.modalPartyOptions = [];
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.svc.getById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = {
            id: r.data.id,
            userEmail: r.data.userEmail,
            userName: r.data.userName,
            userId: r.data.userId,
            partyType: r.data.partyType,
            partyId: r.data.partyId,
            partyName: r.data.partyName,
            isActive: r.data.isActive,
            accountGroupId: r.data.accountGroupId
          };
          this.isEditMode = true;
          this.modalTitle = 'Edit Mapping';
          // Load parties based on partyType
          this.onModalPartyTypeChange(this.model.partyType, false);
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  closeModal(): void {
    this.showModal = false;
  }

  onModalPartyTypeChange(val: string, resetParty = true): void {
    this.model.partyType = val;
    if (resetParty) {
      this.model.partyId = 0;
    }
    this.modalParties = [];
    this.modalPartyOptions = [];

    if (!val) return;

    this.svc.getParties(val).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.modalParties = r.data;
          this.modalPartyOptions = r.data.map((p: PartyItem) => ({ value: p.ledgerId, label: p.ledgerName }));
          this.cdr.detectChanges();
        }
      }
    });
  }

  async save(): Promise<void> {
    // Blazor validation order: user → partyType → party (with accountGroupId check)
    const selectedUser = this.users.find(u => u.email === this.model.userEmail);
    const selectedParty = this.modalParties.find(p => p.ledgerId === this.model.partyId);

    if (!this.model.userEmail || !selectedUser) {
      this.notify.error('Select User');
      return;
    }
    if (!this.model.partyType) {
      this.notify.error('Select Party Type');
      return;
    }
    if (!this.model.partyId || this.model.partyId <= 0 || !selectedParty || !selectedParty.accountGroupId) {
      this.notify.error('Select Party');
      return;
    }

    // Single Vendor mapping restriction based on UserTypeMaster.IsSingleVendorMappingOnly
    if (selectedUser.isSingleVendorMappingOnly && this.model.partyType === 'Vendor') {
      const canProceed = await this.checkVendorPortalLimit(this.model.userEmail, this.model.id);
      if (!canProceed) return;
    }

    this.model.userName = ((selectedUser.firstName ?? '') + ' ' + (selectedUser.lastName ?? '')).trim();
    this.model.accountGroupId = selectedParty.accountGroupId;
    this.model.partyName = selectedParty.ledgerName;

    this.isSaving = true;

    const payload: any = {
      id: this.model.id,
      userEmail: this.model.userEmail,
      userName: this.model.userName,
      partyType: this.model.partyType,
      partyId: this.model.partyId,
      partyName: this.model.partyName,
      isActive: this.model.isActive,
      accountGroupId: this.model.accountGroupId
    };

    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.svc.save(payload)
      : this.svc.update(payload);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) {
          this.notify.success(isNew ? 'Created Successfully' : 'Updated Successfully');
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(r.message || 'Operation failed');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSaving = false;
        this.notify.error(err?.error?.message || 'An error occurred');
        this.cdr.detectChanges();
      }
    });
  }

  private checkVendorPortalLimit(userEmail: string, currentId: number): Promise<boolean> {
    return new Promise<boolean>(resolve => {
      this.svc.getVendorMappingCount(userEmail).pipe(takeUntil(this.destroy$)).subscribe({
        next: r => {
          if (r.success && r.data) {
            const existingCount = r.data.count;
            // For new mapping, any existing vendor mapping blocks it
            // For edit, allow if only the current mapping exists
            const isEdit = currentId > 0;
            const limit = isEdit ? 1 : 0;
            if (existingCount > limit) {
              this.notify.warning('This user type allows only one Vendor mapping');
              resolve(false);
            } else {
              resolve(true);
            }
          } else {
            resolve(true);
          }
        },
        error: () => resolve(true)
      });
    });
  }

  // ── Toggle status ──

  toggleStatus(item: UserPartyMappingItem): void {
    this.svc.toggleStatus(item.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) {
          this.notify.success('Status updated successfully');
          this.loadData();
        } else {
          this.notify.error(r.message || 'Failed to update status');
        }
      }
    });
  }

  // ── Delete ──

  async confirmDelete(id: number): Promise<void> {
    const proceed = await this.notify.confirm('Are you sure you want to delete this mapping?', { title: 'Confirm Delete' });
    if (!proceed) return;

    this.svc.delete(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success) {
          this.notify.success('Deleted successfully');
          this.loadData();
        } else {
          this.notify.error(r.message || 'Failed to delete');
        }
      }
    });
  }

  // ── Helpers ──

  private emptyModel() {
    return {
      id: 0,
      userEmail: '',
      userName: '',
      userId: '',
      partyType: '',
      partyId: 0,
      partyName: '',
      isActive: true,
      accountGroupId: 0
    };
  }

  private formatDateTime(val: string): string {
    if (!val) return '';
    try {
      const d = new Date(val);
      const yyyy = d.getFullYear();
      const MM = String(d.getMonth() + 1).padStart(2, '0');
      const dd = String(d.getDate()).padStart(2, '0');
      const HH = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      return `${yyyy}-${MM}-${dd} ${HH}:${mm}`;
    } catch {
      return val.substring(0, 16);
    }
  }
}
