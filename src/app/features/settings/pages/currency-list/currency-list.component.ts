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

/* ─── Interfaces ─── */
interface CurrencyView {
  currencyTenantMappingId: number;
  currencyId: number;
  currencySymbol: string;
  currencyName: string;
  isActive: boolean;
  noOfDecimalPlaces: number;
}

interface CurrencyForm {
  currencyTenantMappingId: number;
  currencyId: number;
  currencySymbol: string;
  currencyName: string;
  isActive: boolean;
  noOfDecimalPlaces: number;
}

interface ExchangeRate {
  currencyExchangeRateId: number;
  sourceCurrencyId: number;
  targetCurrencyId: number;
  exchangeRate: number;
  startDate: string;
}

@Component({
  selector: 'app-currency-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './currency-list.component.html',
  styleUrls: ['./currency-list.component.scss']
})
export class CurrencyListComponent implements OnInit, OnDestroy {
  /* ─── Grid state ─── */
  rowData: CurrencyView[] = [];
  isLoading = true;
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Name', field: 'currencyName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 200,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.currencyTenantMappingId)
    },
    { headerName: 'Symbol', field: 'currencySymbol', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120 },
    {
      headerName: 'Active', field: 'isActive', filter: false, sortable: false, width: 120,
      cellRenderer: (p: any) => {
        const active = p.value;
        return `<span class="status-badge ${active ? 'active' : 'inactive'}" style="cursor:pointer" data-action="toggle">${active ? 'Active' : 'Inactive'}</span>`;
      },
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'toggle') this.toggleActive(p.data);
      }
    },
    {
      headerName: 'Action', field: 'currencyTenantMappingId', filter: false, sortable: false, width: 130, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon info" data-action="exchange" title="Manage Exchange Rates"><i class="bi bi-currency-exchange"></i></button>
      </div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(p.data.currencyTenantMappingId);
        if (action === 'exchange') this.openExchangeRateModal(p.data.currencyId);
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true,
    floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy',
    animateRows: true,
    pagination: true,
    paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No currencies found</p></div>'
  };

  /* ─── Main Modal state ─── */
  showModal = false;
  modalTitle = 'Currency';
  isSaving = false;
  model: CurrencyForm = this.emptyModel();

  /* ─── Exchange Rate Modal state ─── */
  showExchangeModal = false;
  exchangeRates: ExchangeRate[] = [];
  currentSourceCurrencyId = 0;
  currentSourceCurrencyName = '';
  isSavingExchange = false;
  currencyOptions: { value: number; label: string }[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(e: GridReadyEvent): void { this.gridApi = e.api; this.loadData(); }

  /* ─── Data loading ─── */
  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<CurrencyView[]>('/Currency/list-tenant').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) this.gridApi?.showNoRowsOverlay(); else this.gridApi?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  /* ─── Main Modal: Add / Edit / Save ─── */
  openAdd(): void {
    this.model = this.emptyModel();
    this.modalTitle = 'Currency';
    this.showModal = true;
  }

  openEdit(currencyTenantMappingId: number): void {
    this.api.get<CurrencyForm>(`/Currency/tenant/${currencyTenantMappingId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data };
          this.modalTitle = 'Currency';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  save(): void {
    if (!this.model.currencyName?.trim()) { this.notify.warning('Currency name is required'); return; }
    if (!this.model.currencySymbol?.trim()) { this.notify.warning('Currency symbol is required'); return; }
    if (this.model.noOfDecimalPlaces < 0) { this.notify.warning('No. Of Decimal cannot be less than zero'); return; }

    this.model.currencyName = this.model.currencyName.trim().toUpperCase();
    this.model.currencySymbol = this.model.currencySymbol.trim();

    this.isSaving = true;
    this.api.post<any>('/Currency/save-new', this.model).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) {
          this.notify.success(res.message ?? 'Saved successfully');
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(res.message ?? 'Operation failed');
        }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  /* ─── Active Toggle ─── */
  toggleActive(row: CurrencyView): void {
    this.api.post<any>('/Currency/toggle-active', row).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) {
          this.notify.success(res.message ?? 'Updated successfully');
          this.loadData();
        } else {
          this.notify.error(res.message ?? 'Error occurred');
        }
        this.cdr.detectChanges();
      }
    });
  }

  /* ─── Exchange Rate Modal ─── */
  openExchangeRateModal(sourceCurrencyId: number): void {
    this.currentSourceCurrencyId = sourceCurrencyId;
    const source = this.rowData.find(r => r.currencyId === sourceCurrencyId);
    this.currentSourceCurrencyName = source?.currencyName ?? '';
    this.currencyOptions = this.rowData
      .filter(r => r.currencyId !== sourceCurrencyId)
      .map(r => ({ value: r.currencyId, label: r.currencyName }));
    this.exchangeRates = [];
    this.showExchangeModal = true;
    this.loadExchangeRates();
  }

  private loadExchangeRates(): void {
    this.api.get<ExchangeRate[]>(`/Currency/exchange-rates/${this.currentSourceCurrencyId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.exchangeRates = (res.data ?? []).map((r: ExchangeRate) => ({
          ...r,
          startDate: r.startDate ? r.startDate.substring(0, 10) : this.todayStr()
        }));
        this.cdr.detectChanges();
      }
    });
  }

  addExchangeRateRow(): void {
    if (this.exchangeRates.some(r => r.targetCurrencyId === 0)) {
      this.notify.warning('Please select To Currency for the existing row before adding a new one.');
      return;
    }
    this.exchangeRates.push({
      currencyExchangeRateId: 0,
      sourceCurrencyId: this.currentSourceCurrencyId,
      targetCurrencyId: 0,
      exchangeRate: 0,
      startDate: this.todayStr()
    });
  }

  removeExchangeRateRow(idx: number): void {
    this.exchangeRates.splice(idx, 1);
  }

  async saveExchangeRates(): Promise<void> {
    for (const r of this.exchangeRates) {
      if (r.targetCurrencyId <= 0) { this.notify.error('Select Currency.'); return; }
      if (r.targetCurrencyId === this.currentSourceCurrencyId) { this.notify.error('Exchange rate cannot be set to the same currency.'); return; }
      if (r.exchangeRate <= 0) { this.notify.error('Exchange rate must be greater than zero.'); return; }
    }

    this.isSavingExchange = true;
    this.api.post<any>(`/Currency/exchange-rates/save/${this.currentSourceCurrencyId}`, this.exchangeRates)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          this.isSavingExchange = false;
          if (res.success) {
            this.notify.success(res.message ?? 'Exchange rates saved successfully');
            this.closeExchangeModal();
          } else {
            this.notify.error(res.message ?? 'Failed to save exchange rates');
          }
          this.cdr.detectChanges();
        },
        error: () => { this.isSavingExchange = false; this.cdr.detectChanges(); }
      });
  }

  closeExchangeModal(): void {
    this.showExchangeModal = false;
    this.exchangeRates = [];
    this.currentSourceCurrencyId = 0;
  }

  getCurrencySymbol(currencyId: number): string {
    const c = this.rowData.find(r => r.currencyId === currencyId);
    return c?.currencySymbol ?? '';
  }

  /* ─── Helpers ─── */
  private emptyModel(): CurrencyForm {
    return { currencyTenantMappingId: 0, currencyId: 0, currencySymbol: '', currencyName: '', isActive: true, noOfDecimalPlaces: 0 };
  }

  private todayStr(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
