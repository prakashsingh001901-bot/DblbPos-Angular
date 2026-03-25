import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions, CellClickedEvent } from 'ag-grid-community';
import { GateEntryService } from '../../services/gate-entry.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

interface PostedGrnRow {
  id: number;
  grnNo: string;
  sourceType: string;
  sourceNo: string;
  productName: string;
  qtyType: string;
  binCode: string;
  quantity: number;
  qcType: string;
  warehouseName: string;
  deviceName: string;
  barcodeNo: string;
  billNo: string;
  billDate: string;
  addedBy: string;
  addedDate: string;
  isRollback: boolean;
  rollbackRemarks: string;
}

interface LookupWarehouse { warehouseId: number; name: string; }

@Component({
  selector: 'app-posted-grn-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './posted-grn-list.component.html',
  styleUrls: ['./posted-grn-list.component.scss']
})
export class PostedGrnListComponent implements OnInit, OnDestroy {
  // ── Data ──
  allData: PostedGrnRow[] = [];
  rowData: PostedGrnRow[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Filters ──
  showFilters = false;
  filterFromDate = '';
  filterToDate = '';
  filterGateEntryNo = '';
  filterWarehouseId: number | null = null;
  filterSourceNo = '';

  // ── Lookup data ──
  warehouses: LookupWarehouse[] = [];
  defaultWarehouseId = 0;
  filterDateRange = 7;
  isAdmin = false;

  // ── Print receipt modal ──
  showReceiptModal = false;
  receiptHtml: SafeHtml = '';
  isLoadingReceipt = false;

  // ── Grid columns ──
  columnDefs: ColDef[] = [
    {
      headerName: 'GRN No', field: 'grnNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Source Type', field: 'sourceType', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Source No', field: 'sourceNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Product', field: 'productName', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 160, cellRendererParams: { priority: 1 }
    },
    {
      headerName: 'Type', field: 'qtyType', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 90, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Bin Code', field: 'binCode', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 100, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Quantity', field: 'quantity', filter: 'agNumberColumnFilter',
      sortable: true, minWidth: 100, type: 'numericColumn', cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => p.value != null ? (+p.value).toLocaleString('en-IN', { minimumFractionDigits: 2 }) : ''
    },
    {
      headerName: 'QC Type', field: 'qcType', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 90, cellRendererParams: { priority: 2 },
      cellRenderer: (params: any) => {
        const val = (params.value ?? '').toLowerCase();
        const cls = val === 'pass' ? 'active' : val === 'fail' ? 'inactive' : '';
        return `<span class="status-badge ${cls}">${params.value ?? ''}</span>`;
      },
      cellStyle: { textAlign: 'center' }
    },
    {
      headerName: 'Warehouse', field: 'warehouseName', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 140, cellRendererParams: { priority: 2 }
    },
    {
      headerName: 'Device Name', field: 'deviceName', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Barcode No', field: 'barcodeNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Bill No', field: 'billNo', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Bill Date', field: 'billDate', filter: 'agDateColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 3 },
      valueFormatter: (p: any) => this.fmtDate(p.value)
    },
    {
      headerName: 'Added By', field: 'addedBy', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 130, cellRendererParams: { priority: 3 }
    },
    {
      headerName: 'Added Date', field: 'addedDate', filter: 'agDateColumnFilter',
      sortable: true, minWidth: 140, cellRendererParams: { priority: 2 },
      valueFormatter: (p: any) => this.fmtDateTime(p.value)
    },
    {
      headerName: 'Reverse Entry', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 110, cellRendererParams: { priority: 4 },
      valueGetter: (params: any) => {
        const remarks = params.data?.rollbackRemarks ?? '';
        return remarks.toLowerCase().includes('reverse') ? 'Yes' : 'No';
      },
      cellRenderer: (params: any) => {
        const val = params.value;
        const cls = val === 'Yes' ? 'active' : 'inactive';
        return `<span class="status-badge ${cls}">${val}</span>`;
      },
      cellStyle: { textAlign: 'center' }
    },
    {
      headerName: 'Rollback Remarks', field: 'rollbackRemarks', filter: 'agTextColumnFilter',
      sortable: true, minWidth: 160, cellRendererParams: { priority: 4 }
    },
    {
      headerName: 'Actions', field: 'actions', sortable: false, filter: false,
      minWidth: 180, maxWidth: 200, cellRendererParams: { priority: 1 },
      cellRenderer: (params: any) => {
        const isRollback = params.data?.isRollback;
        const printBtn = !isRollback
          ? `<button class="action-btn print-btn" title="Print"><i class="bi bi-printer"></i> Print</button>`
          : '';
        const rollbackBtn = isRollback
          ? `<button class="action-btn rollback-btn" disabled title="Rollback"><i class="bi bi-arrow-counterclockwise"></i> Rollback</button>`
          : `<button class="action-btn rollback-btn" title="Rollback"><i class="bi bi-arrow-counterclockwise"></i> Rollback</button>`;
        return `${printBtn} ${rollbackBtn}`;
      },
      cellStyle: { display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '4px', gap: '4px' }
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
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No posted warehouse receipt entries found</p></div>'
  };

  constructor(
    private gateEntryService: GateEntryService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService,
    private sanitizer: DomSanitizer,
    public permissions: PermissionService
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
  }

  onCellClicked(event: CellClickedEvent): void {
    if (event.colDef.field !== 'actions' || !event.data) return;

    const target = event.event?.target as HTMLElement;
    const btn = target?.closest('button');
    if (!btn) return;

    if (btn.classList.contains('print-btn') && !event.data.isRollback) {
      this.onPrintReceipt(event.data);
    } else if (btn.classList.contains('rollback-btn') && !event.data.isRollback) {
      this.onRollback(event.data);
    }
  }

  // ── Lookup loading ──
  private loadLookups(): void {
    this.gateEntryService.getPostedGrnLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.warehouses = d.warehouses ?? [];
        this.defaultWarehouseId = d.defaultWarehouseId ?? 0;
        this.filterDateRange = d.filterDateRange ?? 7;
        this.isAdmin = d.isAdmin ?? false;
        this.resetFilterDefaults();
        this.searchEntries();
      },
      error: () => {
        this.resetFilterDefaults();
        this.searchEntries();
      }
    });
  }

  private resetFilterDefaults(): void {
    const now = new Date();
    this.filterToDate = this.toISODate(now);
    this.filterFromDate = this.toISODate(new Date(now.getTime() - this.filterDateRange * 86400000));
    this.filterWarehouseId = this.defaultWarehouseId || null;
    this.filterGateEntryNo = '';
    this.filterSourceNo = '';
  }

  // ── Search / Filters ──
  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  onSearch(): void {
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notify.error('From Date cannot be greater than To Date.');
      return;
    }
    this.searchEntries();
  }

  onReset(): void {
    this.resetFilterDefaults();
    this.searchEntries();
  }

  private searchEntries(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();

    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterGateEntryNo) params.gateEntryNo = this.filterGateEntryNo;
    if (this.filterWarehouseId) params.warehouseId = this.filterWarehouseId;
    if (this.filterSourceNo) params.sourceNo = this.filterSourceNo;

    this.gateEntryService.searchPostedGrn(params).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.allData = res?.data ?? [];
        this.rowData = [...this.allData];
        this.isLoading = false;
        if (this.allData.length === 0) {
          this.notify.info('No data found');
          this.gridApi?.showNoRowsOverlay();
        } else {
          this.gridApi?.hideOverlay();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.allData = [];
        this.rowData = [];
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  // ── Rollback ──
  async onRollback(row: PostedGrnRow): Promise<void> {
    if (!row || row.isRollback) return;

    const confirmed = await this.notify.confirm(
      'Are you sure you want to continue?',
      { title: 'Posted GRN', confirmText: 'Yes', cancelText: 'No', type: 'danger' }
    );
    if (!confirmed) return;

    this.gateEntryService.rollbackPostedGrn(row.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.notify.success(res.message || 'Rollback successful.');
          this.searchEntries();
        } else {
          this.notify.error(res?.message || 'Rollback failed.');
        }
      },
      error: () => {
        this.notify.error('An error occurred during rollback.');
      }
    });
  }

  // ── Print Receipt ──
  onPrintReceipt(row: PostedGrnRow): void {
    if (!row || row.isRollback) return;

    this.isLoadingReceipt = true;
    this.receiptHtml = '';
    this.showReceiptModal = true;
    this.cdr.detectChanges();

    this.gateEntryService.getPostedGrnReceipt(row.id, row.sourceType)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.isLoadingReceipt = false;
          if (res?.success && res.data?.htmlTemplate) {
            this.receiptHtml = this.sanitizer.bypassSecurityTrustHtml(res.data.htmlTemplate);
          } else {
            this.notify.warning(res?.message || 'Invoice Template not found');
            this.showReceiptModal = false;
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoadingReceipt = false;
          this.notify.error('Failed to load receipt.');
          this.showReceiptModal = false;
          this.cdr.detectChanges();
        }
      });
  }

  closeReceiptModal(): void {
    this.showReceiptModal = false;
    this.receiptHtml = '';
  }

  printReceipt(): void {
    const printArea = document.getElementById('posted-grn-receipt-area');
    if (!printArea) return;

    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
      <head>
        <title>Print Receipt</title>
        <style>
          * { box-sizing: border-box; }
          body { font-family: Arial, sans-serif; font-size: 10px; }
          table { width: 100%; border-collapse: collapse; font-size: 10px; }
          td, th { padding: 6px; vertical-align: top; font-size: 10px; }
          h4, h6 { margin: 0; text-align: center; font-weight: bold; font-size: 14px; }
          .text-center { text-align: center; }
          .text-end { text-align: right; }
          img { display: block; margin: 0 auto; max-width: 100%; }
        </style>
      </head>
      <body>${printArea.innerHTML}</body>
      </html>
    `);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
    printWindow.close();
  }

  // ── Excel Export ──
  exportExcel(): void {
    if (!this.allData.length) {
      this.notify.info('No data to export');
      return;
    }

    const headers = [
      'S.No', 'GRN No', 'Source Type', 'Source No', 'Product', 'Type',
      'Bin Code', 'Quantity', 'QC Type', 'Warehouse', 'Device Name',
      'Barcode No', 'Bill No', 'Bill Date', 'Added By', 'Added Date',
      'Is RollBack', 'Rollback Remarks', 'Is ReverseEntry'
    ];
    const rows = this.allData.map((item, i) => [
      i + 1,
      item.grnNo ?? '',
      item.sourceType ?? '',
      item.sourceNo ?? '',
      item.productName ?? '',
      item.qtyType ?? '',
      item.binCode ?? '',
      item.quantity ?? 0,
      item.qcType ?? '',
      item.warehouseName ?? '',
      item.deviceName ?? '',
      item.barcodeNo ?? '',
      item.billNo ?? '',
      this.fmtDate(item.billDate),
      item.addedBy ?? '',
      this.fmtDateTime(item.addedDate),
      item.isRollback ? 'Yes' : 'No',
      item.rollbackRemarks ?? '',
      (item.rollbackRemarks ?? '').toLowerCase().includes('reverse') ? 'Yes' : 'No'
    ]);

    let csv = headers.join(',') + '\n';
    rows.forEach(row => {
      csv += row.map(v => `"${v}"`).join(',') + '\n';
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'PostedReceiptGRN.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  // ── Utilities ──
  fmtDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
  }

  fmtDateTime(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    if (isNaN(d.getTime())) return val;
    const date = `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
    const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    return `${date} ${time}`;
  }

  private toISODate(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
