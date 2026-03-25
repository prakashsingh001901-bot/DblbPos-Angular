import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { SupplierService } from '../../services/supplier.service';

interface SupplierView {
  ledgerId: number;
  ledgerCode: string;
  ledgerName: string;
  email: string;
  phone: string;
}

interface StatusRow {
  statusId: number;
  statusName: string;
  sequenceNo: number;
  isActive: boolean;
}

/**
 * Supplier ASN Status List — matches Blazor SupplierASNStatusList.razor
 * Shows suppliers in a grid. Clicking supplier name opens modal to manage ASN statuses.
 */
@Component({
  selector: 'app-supplier-asn-status',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './supplier-asn-status.component.html',
  styleUrls: ['./supplier-asn-status.component.scss']
})
export class SupplierAsnStatusComponent implements OnInit, OnDestroy {
  rowData: SupplierView[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // Modal state
  showModal = false;
  selectedLedgerId = 0;
  selectedLedgerName = '';
  statusList: StatusRow[] = [];
  isSaving = false;

  columnDefs: ColDef[] = [
    {
      headerName: 'S.No', valueGetter: 'node.rowIndex + 1', filter: false,
      sortable: false, width: 70, pinned: 'left',
      cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Code', field: 'ledgerCode', filter: 'agTextColumnFilter',
      sortable: true, width: 120, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Supplier Name', field: 'ledgerName', filter: 'agTextColumnFilter',
      sortable: true, flex: 2, minWidth: 240,
      cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
      onCellClicked: (params: any) => this.openStatusModal(params.data.ledgerId, params.data.ledgerName),
      cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Email', field: 'email', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 160, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Phone', field: 'phone', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 140, cellRendererParams: { priority: 2 }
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
    paginationPageSize: 10,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-truck"></i></div><p>No suppliers found</p></div>'
  };

  constructor(
    private supplierService: SupplierService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
    this.loadData();
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.supplierService.getAll().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.rowData = res?.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => { this.isLoading = false; this.gridApi?.showNoRowsOverlay(); this.cdr.detectChanges(); }
    });
  }

  // ── Modal ──

  openStatusModal(ledgerId: number, ledgerName: string): void {
    this.selectedLedgerId = ledgerId;
    this.selectedLedgerName = ledgerName;
    this.statusList = [];
    if (ledgerId > 0) {
      this.supplierService.getAsnStatusList(ledgerId).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.statusList = (res?.data ?? []).map((s: any) => ({
            statusId: s.statusId,
            statusName: s.statusName ?? '',
            sequenceNo: s.sequenceNo ?? 0,
            isActive: s.isActive ?? true
          }));
          this.showModal = true;
          this.cdr.detectChanges();
        },
        error: () => {
          this.statusList = [];
          this.showModal = true;
          this.cdr.detectChanges();
        }
      });
    } else {
      this.showModal = true;
      this.cdr.detectChanges();
    }
  }

  closeModal(): void {
    this.showModal = false;
    this.selectedLedgerId = 0;
    this.selectedLedgerName = '';
    this.statusList = [];
  }

  addNewRow(): void {
    const maxSeq = this.statusList.length > 0
      ? Math.max(...this.statusList.map(s => s.sequenceNo))
      : 0;
    this.statusList.push({
      statusId: 0,
      statusName: '',
      sequenceNo: maxSeq + 1,
      isActive: true
    });
  }

  toggleActive(status: StatusRow): void {
    status.isActive = !status.isActive;
    if (status.statusId > 0) {
      this.supplierService.toggleAsnStatusActive({
        statusId: status.statusId,
        isActive: status.isActive
      }).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res.success) {
            this.notify.success('Updated successfully');
          } else {
            this.notify.error(res.message ?? 'Error occurred');
          }
        },
        error: () => this.notify.error('Error occurred')
      });
    }
  }

  saveStatus(): void {
    // Filter out empty names and trim
    const filtered = this.statusList
      .filter(s => s.statusName && s.statusName.trim().length > 0)
      .map(s => ({ ...s, statusName: s.statusName.trim() }));

    if (filtered.length === 0) {
      this.notify.error('Cannot save empty list');
      return;
    }

    // Check duplicates
    const names = filtered.map(s => s.statusName.toLowerCase());
    const hasDuplicates = new Set(names).size !== names.length;
    if (hasDuplicates) {
      this.notify.error('Duplicate Status Names');
      return;
    }

    this.isSaving = true;
    this.supplierService.saveAsnStatusList(this.selectedLedgerId, filtered)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res.success) {
            this.notify.success('Saved successfully');
            this.closeModal();
            this.loadData();
          } else {
            this.notify.error(res.message ?? 'Save failed');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isSaving = false;
          this.notify.error('Save failed');
          this.cdr.detectChanges();
        }
      });
  }
}
