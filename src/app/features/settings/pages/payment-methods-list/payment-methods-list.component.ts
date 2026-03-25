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
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface PaymentMethodItem {
  id: number;
  name: string;
  active: boolean;
  ledgerId: number;
  treatAsButton: boolean;
  accountGroupId: string;
  ledgerName?: string;
}

interface LedgerOption {
  ledgerId: number;
  ledgerName: string;
  accountGroupId: number;
}

@Component({
  selector: 'app-payment-methods-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './payment-methods-list.component.html',
  styleUrls: ['./payment-methods-list.component.scss']
})
export class PaymentMethodsListComponent implements OnInit, OnDestroy {
  rowData: PaymentMethodItem[] = [];
  isLoading = true;
  private gridApi!: GridApi;

  // All ledgers from API + filtered subset for modal dropdown
  allLedgers: LedgerOption[] = [];
  filteredLedgers: LedgerOption[] = [];

  columnDefs: ColDef[] = [
    {
      headerName: 'Name', field: 'name', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.id)
    },
    {
      headerName: 'Is Active', field: 'active', filter: false, sortable: true, width: 100,
      cellRenderer: (p: any) => p.value
        ? '<span class="status-badge active">Yes</span>'
        : '<span class="status-badge inactive">No</span>'
    },
    {
      headerName: 'Ledger Id', field: 'ledgerId', filter: 'agNumberColumnFilter',
      sortable: true, width: 110
    },
    {
      headerName: 'Ledger Name', field: 'ledgerId', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 150,
      valueGetter: (params: any) => {
        const ledger = this.allLedgers.find(l => l.ledgerId === params.data?.ledgerId);
        return ledger?.ledgerName ?? '';
      }
    },
    {
      headerName: 'Is Full Payment', field: 'treatAsButton', filter: false,
      sortable: true, width: 130,
      cellRenderer: (p: any) => p.value
        ? '<span class="status-badge active">Yes</span>'
        : '<span class="status-badge inactive">No</span>'
    },
    {
      headerName: 'Action', field: 'id', filter: false, sortable: false,
      width: 110, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (p: any) => {
        const a = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (a === 'edit') this.openEdit(p.data.id);
        if (a === 'delete') this.confirmDelete(p.data.id);
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true, paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100], domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No payment methods found</p></div>'
  };

  showModal = false;
  modalTitle = '';
  isSaving = false;
  model: PaymentMethodItem = this.emptyModel();
  private destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadLedgers();
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<PaymentMethodItem[]>('/PaymentMethods/list')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: r => {
          this.rowData = r.data ?? [];
          this.isLoading = false;
          if (!this.rowData.length) this.gridApi?.showNoRowsOverlay();
          else this.gridApi?.hideOverlay();
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          this.gridApi?.showNoRowsOverlay();
          this.cdr.detectChanges();
        }
      });
  }

  private loadLedgers(): void {
    this.api.get<LedgerOption[]>('/PaymentMethods/ledgers')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: r => {
          this.allLedgers = r.data ?? [];
          this.gridApi?.refreshCells({ force: true });
          this.cdr.detectChanges();
        }
      });
  }

  onTypeChange(): void {
    const groupId = this.model.accountGroupId;
    if (groupId) {
      this.filteredLedgers = this.allLedgers.filter(
        l => l.accountGroupId === parseInt(groupId, 10)
      );
    } else {
      this.filteredLedgers = [];
    }
    this.model.ledgerId = 0;
    this.cdr.detectChanges();
  }

  onLedgerSelected(val: any): void {
    this.model.ledgerId = val || 0;
  }

  openAdd(): void {
    this.model = this.emptyModel();
    this.filteredLedgers = [];
    this.modalTitle = 'Add Payment Method';
    this.showModal = true;
  }

  openEdit(id: number): void {
    this.api.get<PaymentMethodItem>(`/PaymentMethods/${id}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: r => {
          if (r.success && r.data) {
            this.model = { ...r.data };
            // Pre-filter ledgers based on existing accountGroupId
            if (this.model.accountGroupId) {
              this.filteredLedgers = this.allLedgers.filter(
                l => l.accountGroupId === parseInt(this.model.accountGroupId, 10)
              );
            } else {
              this.filteredLedgers = [];
            }
            this.modalTitle = 'Edit Payment Method';
            this.showModal = true;
            this.cdr.detectChanges();
          }
        }
      });
  }

  save(): void {
    if (!this.model.accountGroupId) {
      this.notify.warning('Please choose a Type (Cash/Bank)');
      return;
    }
    if (!this.model.name?.trim()) {
      this.notify.warning('Name is required');
      return;
    }
    if (!this.model.ledgerId || this.model.ledgerId === 0) {
      this.notify.warning('Please select a Ledger');
      return;
    }

    this.isSaving = true;
    const isNew = this.model.id === 0;
    const req$ = isNew
      ? this.api.post<any>('/PaymentMethods', this.model)
      : this.api.put<any>('/PaymentMethods', this.model);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) {
          this.notify.success(r.message);
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(r.message);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  async confirmDelete(id: number): Promise<void> {
    const confirmed = await this.notify.confirm('Are you sure you want to delete this payment method?', {
      title: 'Confirm Delete', confirmText: 'Yes, Delete', cancelText: 'No', type: 'danger'
    });
    if (!confirmed) return;

    this.api.delete<any>(`/PaymentMethods/${id}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: r => {
          if (r.success) { this.notify.success('Deleted successfully'); this.loadData(); }
          else { this.notify.error(r.message ?? 'Cannot delete'); }
          this.cdr.detectChanges();
        },
        error: () => { this.cdr.detectChanges(); }
      });
  }

  closeModal(): void { this.showModal = false; }

  private emptyModel(): PaymentMethodItem {
    return { id: 0, name: '', active: true, ledgerId: 0, treatAsButton: false, accountGroupId: '' };
  }
}
