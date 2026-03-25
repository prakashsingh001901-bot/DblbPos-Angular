import { Component, OnInit, OnDestroy, ChangeDetectorRef, Input } from '@angular/core';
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

interface InvoiceSettingView {
  voucherTypeId: number;
  voucherTypeName: string;
  prefix: string;
  suffix: string;
  startIndex: number;
  length: number;
  startDate: string;
  lastNoUsed: string;
  isSystemCreated: boolean;
  isActive: boolean;
  narration: string;
  companyLogo: boolean;
  companyAddress: boolean;
  qrCode: boolean;
  barcode: boolean;
  invoiceName: string;
  phone: boolean;
  taxRegno: boolean;
  billTo: string;
  billAddress: boolean;
  customerRegNo: boolean;
  itemDescription: boolean;
  itemDescriptionDesc: string;
  batch: boolean;
  batchDesc: string;
  unit: boolean;
  unitDesc: string;
  unitPrice: boolean;
  unitPriceDesc: string;
  total: boolean;
  totalDesc: string;
  subTotal: boolean;
  subTotalDesc: boolean;
  netAmount: boolean;
  netAmountDesc: string;
  tax: boolean;
  taxDesc: string;
  grandTotal: boolean;
  grandTotalDesc: string;
  signature: boolean;
  termCondition: boolean;
  theme: string;
  color: string;
  tenantId?: string;
}

interface VoucherTypeOption {
  voucherTypeName: string;
}

@Component({
  selector: 'app-invoice-setting-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './invoice-setting-list.component.html',
  styleUrls: ['./invoice-setting-list.component.scss']
})
export class InvoiceSettingListComponent implements OnInit, OnDestroy {
  @Input() embeddedMode = false;

  rowData: InvoiceSettingView[] = [];
  isLoading = true;
  private gridApi!: GridApi;

  columnDefs: ColDef[] = [
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1',
      filter: false, sortable: false, width: 70, minWidth: 70
    },
    {
      headerName: 'Voucher Type Name', field: 'voucherTypeName',
      filter: 'agTextColumnFilter', sortable: true, flex: 3, minWidth: 250,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openDetailModal(params.data.voucherTypeName)
    },
    {
      headerName: 'Action', field: 'voucherTypeName', filter: false, sortable: false,
      width: 80, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
      </div>`,
      onCellClicked: (params: any) => {
        const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openDetailModal(params.data.voucherTypeName);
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No invoice settings found</p></div>'
  };

  // Detail modal
  showDetailModal = false;
  detailTitle = '';
  detailRows: InvoiceSettingView[] = [];
  isSavingDetail = false;
  detailFilters: { [key: string]: string } = {};

  // Add modal
  showAddModal = false;
  addTitle = 'Add Invoice Setting';
  isSavingAdd = false;
  addModel: InvoiceSettingView = this.emptyModel();

  // Voucher type options for add modal dropdown
  voucherTypeOptions: VoucherTypeOption[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<InvoiceSettingView[]>('/InvoiceSetting/voucher-types')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.rowData = res.data ?? [];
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

  // ──────────────── DETAIL MODAL ────────────────

  openDetailModal(voucherTypeName: string): void {
    this.detailTitle = `Invoice Settings — ${voucherTypeName}`;
    this.detailFilters = {};
    this.api.get<InvoiceSettingView[]>(`/InvoiceSetting/by-voucher-type?name=${encodeURIComponent(voucherTypeName)}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.detailRows = (res.data ?? []).map(d => ({
              ...d,
              startDate: this.toInputDate(d.startDate)
            }));
            this.showDetailModal = true;
            this.cdr.detectChanges();
          }
        }
      });
  }

  get filteredDetailRows(): InvoiceSettingView[] {
    let rows = this.detailRows;
    const f = this.detailFilters;
    if (f['voucherTypeName']) rows = rows.filter(r => r.voucherTypeName?.toLowerCase().includes(f['voucherTypeName'].toLowerCase()));
    if (f['prefix']) rows = rows.filter(r => r.prefix?.toLowerCase().includes(f['prefix'].toLowerCase()));
    if (f['suffix']) rows = rows.filter(r => r.suffix?.toLowerCase().includes(f['suffix'].toLowerCase()));
    if (f['startIndex']) rows = rows.filter(r => String(r.startIndex).includes(f['startIndex']));
    if (f['length']) rows = rows.filter(r => String(r.length).includes(f['length']));
    if (f['startDate']) rows = rows.filter(r => r.startDate?.includes(f['startDate']));
    if (f['lastNoUsed']) rows = rows.filter(r => r.lastNoUsed?.toLowerCase().includes(f['lastNoUsed'].toLowerCase()));
    return rows;
  }

  addDetailRow(): void {
    const typeName = this.detailRows.length > 0 ? this.detailRows[0].voucherTypeName : '';
    const newRow = this.emptyModel();
    newRow.voucherTypeName = typeName;
    this.detailRows = [...this.detailRows, newRow];
    this.cdr.detectChanges();
  }

  async toggleStatus(row: InvoiceSettingView): Promise<void> {
    if (row.voucherTypeId > 0 && row.isSystemCreated && row.isActive) {
      this.notify.error('Cannot mark system-created setting as inactive');
      return;
    }

    const newStatus = !row.isActive;

    if (row.voucherTypeId === 0) {
      row.isActive = newStatus;
      this.cdr.detectChanges();
      return;
    }

    if (newStatus) {
      // Toggling to active — check duplicate date
      this.api.post<boolean>('/InvoiceSetting/check-date-exists', { ...row, isActive: true })
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            if (res.data) {
              this.notify.error('An active setting with the same start date already exists');
              return;
            }
            this.updateRowStatus(row, newStatus);
          }
        });
    } else {
      this.updateRowStatus(row, newStatus);
    }
  }

  private updateRowStatus(row: InvoiceSettingView, newStatus: boolean): void {
    const payload = { ...row, isActive: newStatus, startDate: this.toApiDate(row.startDate) };
    this.api.put<any>('/InvoiceSetting', payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            row.isActive = newStatus;
            this.notify.success('Status updated');
          } else {
            this.notify.error(res.message || 'Failed to update status');
          }
          this.cdr.detectChanges();
        }
      });
  }

  async deleteDetailRow(row: InvoiceSettingView, index: number): Promise<void> {
    if (row.voucherTypeId === 0) {
      this.detailRows = this.detailRows.filter((_, i) => i !== index);
      this.cdr.detectChanges();
      return;
    }

    if (row.isSystemCreated) {
      this.notify.error('Cannot delete — this is a system-created record');
      return;
    }

    const lastNo = (row.lastNoUsed ?? '').trim();
    const lastNoNum = parseInt(lastNo, 10);
    if (lastNo && !isNaN(lastNoNum) && lastNoNum > 0) {
      this.notify.error('Cannot delete — this setting is already in use');
      return;
    }

    if (row.isActive) {
      this.notify.error('Cannot delete — please mark the record as inactive first');
      return;
    }

    const confirmed = await this.notify.confirm('Are you sure you want to delete this row?', {
      title: 'Confirm Delete', confirmText: 'Yes, Delete', cancelText: 'No', type: 'danger'
    });
    if (!confirmed) return;

    this.api.delete<any>(`/InvoiceSetting/by-type/${row.voucherTypeId}`)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (delRes) => {
          if (delRes.success) {
            this.detailRows = this.detailRows.filter((_, i) => i !== index);
            this.notify.success('Deleted successfully');
          } else {
            this.notify.error(delRes.message || 'Cannot delete');
          }
          this.cdr.detectChanges();
        }
      });
  }

  saveDetailList(): void {
    // Validate length
    for (const row of this.detailRows) {
      if (!row.length || row.length <= 0) {
        this.notify.warning('Length must be greater than 0 for all rows');
        return;
      }
      if (row.length > 20) {
        this.notify.warning('Length cannot exceed 20 for any row');
        return;
      }
    }

    // Check duplicate active dates
    const activeRows = this.detailRows.filter(r => r.isActive);
    const dateGroups: { [key: string]: number } = {};
    for (const r of activeRows) {
      const dateKey = r.startDate || 'empty';
      dateGroups[dateKey] = (dateGroups[dateKey] || 0) + 1;
      if (dateGroups[dateKey] > 1) {
        this.notify.warning('Duplicate active start dates found. Each active setting must have a unique start date.');
        return;
      }
    }

    this.isSavingDetail = true;
    const payload = this.detailRows.map(r => ({
      ...r,
      startDate: this.toApiDate(r.startDate)
    }));

    this.api.put<any>('/InvoiceSetting/update-list', payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSavingDetail = false;
          if (res.success) {
            this.notify.success(res.message || 'Saved successfully');
            this.showDetailModal = false;
            this.loadData();
          } else {
            this.notify.error(res.message || 'Failed to save');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isSavingDetail = false;
          this.cdr.detectChanges();
        }
      });
  }

  closeDetailModal(): void { this.showDetailModal = false; }

  // ──────────────── ADD MODAL ────────────────

  openAddModal(): void {
    this.addModel = this.emptyModel();
    this.addTitle = 'Add Invoice Setting';
    this.loadVoucherTypes();
    this.showAddModal = true;
  }

  private loadVoucherTypes(): void {
    this.api.get<InvoiceSettingView[]>('/InvoiceSetting/voucher-types')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.voucherTypeOptions = (res.data ?? []).map(d => ({ voucherTypeName: d.voucherTypeName }));
          this.cdr.detectChanges();
        }
      });
  }

  onVoucherTypeSelected(val: any): void {
    this.addModel.voucherTypeName = val || '';
  }

  saveAdd(): void {
    if (!this.addModel.voucherTypeName?.trim()) {
      this.notify.warning('Voucher Type Name is required');
      return;
    }
    if (!this.addModel.length || this.addModel.length <= 0) {
      this.notify.warning('Length must be greater than 0');
      return;
    }
    if (this.addModel.length > 20) {
      this.notify.warning('Length cannot exceed 20');
      return;
    }
    if (!this.addModel.startDate) {
      this.notify.warning('Start Date is required');
      return;
    }

    this.isSavingAdd = true;
    const payload = { ...this.addModel, startDate: this.toApiDate(this.addModel.startDate) };

    // Check if date already exists for this voucher type
    this.api.post<boolean>('/InvoiceSetting/check-date-exists', payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.data) {
            this.isSavingAdd = false;
            this.notify.error('An active setting with this start date already exists for this voucher type');
            this.cdr.detectChanges();
            return;
          }
          // Save
          this.api.put<any>('/InvoiceSetting', payload)
            .pipe(takeUntil(this.destroy$))
            .subscribe({
              next: (saveRes) => {
                this.isSavingAdd = false;
                if (saveRes.success) {
                  this.notify.success(saveRes.message || 'Saved successfully');
                  this.showAddModal = false;
                  this.loadData();
                } else {
                  this.notify.error(saveRes.message || 'Failed to save');
                }
                this.cdr.detectChanges();
              },
              error: () => {
                this.isSavingAdd = false;
                this.cdr.detectChanges();
              }
            });
        },
        error: () => {
          this.isSavingAdd = false;
          this.cdr.detectChanges();
        }
      });
  }

  closeAddModal(): void { this.showAddModal = false; }

  // ──────────────── HELPERS ────────────────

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

  private toApiDate(val: string): string {
    if (!val) return '';
    try { return new Date(val).toISOString(); }
    catch { return val; }
  }

  private emptyModel(): InvoiceSettingView {
    const today = new Date().toISOString().substring(0, 10);
    return {
      voucherTypeId: 0, voucherTypeName: '', prefix: '', suffix: '',
      startIndex: 1, length: 5, startDate: today, lastNoUsed: '',
      isSystemCreated: false, isActive: true, narration: '',
      companyLogo: true, companyAddress: true, qrCode: true, barcode: true,
      invoiceName: '', phone: true, taxRegno: true, billTo: '',
      billAddress: true, customerRegNo: true, itemDescription: true,
      itemDescriptionDesc: '', batch: true, batchDesc: '', unit: true,
      unitDesc: '', unitPrice: true, unitPriceDesc: '', total: true,
      totalDesc: '', subTotal: true, subTotalDesc: true, netAmount: true,
      netAmountDesc: '', tax: true, taxDesc: '', grandTotal: true,
      grandTotalDesc: '', signature: true, termCondition: true,
      theme: 'Default', color: '#ffffff'
    };
  }
}
