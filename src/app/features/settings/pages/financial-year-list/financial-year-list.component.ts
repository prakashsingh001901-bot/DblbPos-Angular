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
import { TenantStateService } from '@core/services/tenant-state.service';

interface FinancialYearView {
  financialYearId: number;
  fiscalYear: string;
  fromDate: string;
  toDate: string;
  q1StartDate: string;
  q2StartDate: string;
  q3StartDate: string;
  q4StartDate: string;
  halfYearStartDate: string;
}

interface FinancialYearForm {
  financialYearId: number;
  fiscalYear: string;
  fromDate: string;
  toDate: string;
  q1StartDate: string;
  q2StartDate: string;
  q3StartDate: string;
  q4StartDate: string;
  halfYearStartDate: string;
}

@Component({
  selector: 'app-financial-year-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './financial-year-list.component.html',
  styleUrls: ['./financial-year-list.component.scss']
})
export class FinancialYearListComponent implements OnInit, OnDestroy {
  /* ─── Grid state ─── */
  rowData: FinancialYearView[] = [];
  isLoading = true;
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'Fiscal Year', field: 'fiscalYear', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 140,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.financialYearId)
    },
    { headerName: 'From Date', field: 'fromDate', filter: 'agDateColumnFilter', sortable: true, flex: 1, minWidth: 110, valueFormatter: (p: any) => this.fmtDate(p.value) },
    { headerName: 'To Date', field: 'toDate', filter: 'agDateColumnFilter', sortable: true, flex: 1, minWidth: 110, valueFormatter: (p: any) => this.fmtDate(p.value) },
    { headerName: 'Q1 Start', field: 'q1StartDate', sortable: true, flex: 1, minWidth: 100, valueFormatter: (p: any) => this.fmtDate(p.value) },
    { headerName: 'Q2 Start', field: 'q2StartDate', sortable: true, flex: 1, minWidth: 100, valueFormatter: (p: any) => this.fmtDate(p.value) },
    { headerName: 'Q3 Start', field: 'q3StartDate', sortable: true, flex: 1, minWidth: 100, valueFormatter: (p: any) => this.fmtDate(p.value) },
    { headerName: 'Q4 Start', field: 'q4StartDate', sortable: true, flex: 1, minWidth: 100, valueFormatter: (p: any) => this.fmtDate(p.value) },
    { headerName: 'Half Year Start', field: 'halfYearStartDate', sortable: true, flex: 1, minWidth: 110, valueFormatter: (p: any) => this.fmtDate(p.value) },
    {
      headerName: 'Action', field: 'financialYearId', filter: false, sortable: false, width: 150, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="change" title="Change Financial Year"><i class="bi bi-arrow-repeat"></i></button>
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
      </div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'change') this.changeFinancialYear(p.data);
        if (action === 'edit') this.openEdit(p.data.financialYearId);
        if (action === 'delete') this.confirmDelete(p.data.financialYearId);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No financial years found</p></div>'
  };

  /* ─── Modal state ─── */
  showModal = false;
  modalTitle = 'Financial Year';
  isSaving = false;
  model: FinancialYearForm = this.emptyModel();

  private destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private tenantState: TenantStateService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  /* ─── Data loading ─── */
  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<FinancialYearView[]>('/FinancialYear/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) this.gridApi?.showNoRowsOverlay();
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

  /* ─── Modal: Add ─── */
  openAdd(): void {
    const today = this.todayStr();
    const nextYearMinusDay = this.addYearsStr(today, 1, -1);

    this.model = {
      financialYearId: 0,
      fiscalYear: '',
      fromDate: today,
      toDate: nextYearMinusDay,
      q1StartDate: '',
      q2StartDate: '',
      q3StartDate: '',
      q4StartDate: '',
      halfYearStartDate: ''
    };
    this.recalculatePeriods();
    this.modalTitle = 'Financial Year';
    this.showModal = true;
  }

  /* ─── Modal: Edit ─── */
  openEdit(id: number): void {
    this.api.get<FinancialYearForm>(`/FinancialYear/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const d = res.data;
          this.model = {
            financialYearId: d.financialYearId,
            fiscalYear: d.fiscalYear,
            fromDate: this.toInputDate(d.fromDate),
            toDate: this.toInputDate(d.toDate),
            q1StartDate: this.toInputDate(d.q1StartDate),
            q2StartDate: this.toInputDate(d.q2StartDate),
            q3StartDate: this.toInputDate(d.q3StartDate),
            q4StartDate: this.toInputDate(d.q4StartDate),
            halfYearStartDate: this.toInputDate(d.halfYearStartDate)
          };
          this.modalTitle = 'Financial Year';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  /* ─── Auto-calculate quarter & half-year periods from From/To ─── */
  onFromDateChange(): void { this.recalculatePeriods(); }
  onToDateChange(): void { this.recalculatePeriods(); }

  private recalculatePeriods(): void {
    if (!this.model.fromDate || !this.model.toDate) return;

    const from = new Date(this.model.fromDate);
    const to = new Date(this.model.toDate);
    if (to <= from) return;

    this.model.q1StartDate = this.model.fromDate;
    this.model.q2StartDate = this.addMonthsStr(this.model.fromDate, 3);
    this.model.q3StartDate = this.addMonthsStr(this.model.fromDate, 6);
    this.model.q4StartDate = this.addMonthsStr(this.model.fromDate, 9);
    this.model.halfYearStartDate = this.model.fromDate;
  }

  /* ─── Save with all Blazor validations ─── */
  save(): void {
    const m = this.model;
    if (!m.fiscalYear?.trim()) { this.notify.warning('Fiscal Year is required'); return; }
    if (!m.fromDate) { this.notify.warning('From Date is required'); return; }
    if (!m.toDate) { this.notify.warning('To Date is required'); return; }
    if (!m.q1StartDate) { this.notify.warning('Q1 Start Date is required'); return; }
    if (!m.q2StartDate) { this.notify.warning('Q2 Start Date is required'); return; }
    if (!m.q3StartDate) { this.notify.warning('Q3 Start Date is required'); return; }
    if (!m.q4StartDate) { this.notify.warning('Q4 Start Date is required'); return; }
    if (!m.halfYearStartDate) { this.notify.warning('Half Year Start Date is required'); return; }

    const from = new Date(m.fromDate);
    const to = new Date(m.toDate);
    const q1 = new Date(m.q1StartDate);
    const q2 = new Date(m.q2StartDate);
    const q3 = new Date(m.q3StartDate);
    const q4 = new Date(m.q4StartDate);
    const half = new Date(m.halfYearStartDate);

    // 1) From <= To
    if (from > to) { this.notify.error('From Date cannot be after To Date.'); return; }

    // 2) Quarter dates inside FY range
    const quarters = [q1, q2, q3, q4];
    if (quarters.some(q => q < from || q > to)) {
      this.notify.error('All quarter start dates must be between From Date and To Date.');
      return;
    }

    // 3) Quarters in ascending order
    for (let i = 1; i < quarters.length; i++) {
      if (quarters[i] < quarters[i - 1]) {
        this.notify.error('Quarter start dates must be in ascending order (Q1 ≤ Q2 ≤ Q3 ≤ Q4).');
        return;
      }
    }

    // 4) Q1 must be FY start
    if (q1.getTime() !== from.getTime()) {
      this.notify.error('Q1 Start Date must be same as From Date.');
      return;
    }

    // 5) Half-year start inside FY range
    if (half < from || half > to) {
      this.notify.error('Half Year Start Date must be between From Date and To Date.');
      return;
    }

    // 6) Half-year start = FY start
    if (half.getTime() !== from.getTime()) {
      this.notify.error('Half Year Start Date must be same as Financial Year Start Date.');
      return;
    }

    this.isSaving = true;
    m.fiscalYear = m.fiscalYear.trim();

    const isNew = m.financialYearId === 0;
    const req$ = isNew
      ? this.api.post<any>('/FinancialYear', m)
      : this.api.put<any>('/FinancialYear', m);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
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

  /* ─── Change Financial Year (Blazor: confirms then sets active) ─── */
  async changeFinancialYear(row: FinancialYearView): Promise<void> {
    const confirmed = await this.notify.confirm(
      `Do you want to change financial year to "${row.fiscalYear}"?`,
      { title: 'Financial Year', confirmText: 'Yes', cancelText: 'No', type: 'warning' }
    );
    if (!confirmed) return;

    this.api.put<any>('/FinancialYear', {
      ...row,
      fromDate: row.fromDate,
      toDate: row.toDate,
      q1StartDate: row.q1StartDate,
      q2StartDate: row.q2StartDate,
      q3StartDate: row.q3StartDate,
      q4StartDate: row.q4StartDate,
      halfYearStartDate: row.halfYearStartDate
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) {
          this.notify.success('Successfully changed financial year');
          this.tenantState.notifyFinancialYearChanged();
          this.loadData();
        } else {
          this.notify.error(res.message ?? 'Transaction failed');
        }
        this.cdr.detectChanges();
      }
    });
  }

  /* ─── Delete ─── */
  async confirmDelete(id: number): Promise<void> {
    const confirmed = await this.notify.confirm(
      'Are you sure you want to delete this financial year?',
      { title: 'Confirm Delete', confirmText: 'Yes, Delete', cancelText: 'No', type: 'danger' }
    );
    if (!confirmed) return;

    this.api.delete<any>(`/FinancialYear/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  /* ─── Helpers ─── */
  private fmtDate(val: string): string {
    if (!val) return '';
    try { return new Date(val).toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' }); }
    catch { return val; }
  }

  private toInputDate(val: string): string {
    if (!val) return '';
    try { return new Date(val).toISOString().substring(0, 10); }
    catch { return ''; }
  }

  private todayStr(): string {
    return new Date().toISOString().substring(0, 10);
  }

  private addYearsStr(dateStr: string, years: number, dayOffset: number): string {
    const d = new Date(dateStr);
    d.setFullYear(d.getFullYear() + years);
    d.setDate(d.getDate() + dayOffset);
    return d.toISOString().substring(0, 10);
  }

  private addMonthsStr(dateStr: string, months: number): string {
    const d = new Date(dateStr);
    d.setMonth(d.getMonth() + months);
    return d.toISOString().substring(0, 10);
  }

  private emptyModel(): FinancialYearForm {
    return {
      financialYearId: 0, fiscalYear: '',
      fromDate: '', toDate: '',
      q1StartDate: '', q2StartDate: '', q3StartDate: '', q4StartDate: '',
      halfYearStartDate: ''
    };
  }
}
