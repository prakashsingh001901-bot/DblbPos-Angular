import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { IndentService } from '../../services/indent.service';
import { NotificationService } from '@core/services/notification.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface ProcurementRow {
  requestId: number;
  requestHeaderId: number;
  requestNo: string;
  serialNo: string;
  voucherTypeId: number;
  mrsNo: string;
  vendorName: string;
  productName: string;
  productType: string;
  categoryName: string;
  unitName: string;
  totalQuantity: number;
  finalQuantity: number;
  finalPrice: number;
  ledgerId: number;
  productId: number;
  categoryId: number;
  unitId: number;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalPlaces: number;
  mrsDetailsId: number;
  mrsHeaderId: number;
  financialYearId: number;
  requestDate: string;
  requiredByDate: string;
  requestType: string;
  proposedVendorId: number;
  proposedVendorRate: number;
  fromLocationId: number;
  toLocationId: number;
}

@Component({
  selector: 'app-procurement-request-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent],
  templateUrl: './procurement-request-list.component.html',
  styleUrls: ['./procurement-request-list.component.scss']
})
export class ProcurementRequestListComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private gridApi!: GridApi;

  // Page state
  isLoading = true;
  showFilters = false;

  // Filter state
  filterLedgerId = 0;
  filterFromDate = '';
  filterToDate = '';
  filterWarehouseId = 0;

  // Lookup data
  ledgers: any[] = [];

  // Grid data
  rowData: ProcurementRow[] = [];

  // Permissions
  canShow = false;

  // Grid options
  gridOptions: GridOptions = {
    theme: 'legacy',
    overlayLoadingTemplate: '<div class="grid-loading"><i class="bi bi-arrow-repeat spin"></i> Loading…</div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><i class="bi bi-inbox"></i><span>No procurement requests found</span></div>',
    defaultColDef: {
      sortable: true,
      filter: true,
      resizable: true,
      floatingFilter: true,
      suppressHeaderMenuButton: true,
      minWidth: 80
    },
    animateRows: true,
    pagination: true,
    paginationPageSize: 20,
    paginationPageSizeSelector: [10, 20, 50, 100],
    rowSelection: 'multiple' as any,
    suppressRowClickSelection: true,
    getRowId: (params: any) => String(params.data.requestId)
  };

  columnDefs: ColDef[] = [
    {
      headerName: 'Request No',
      field: 'requestNo',
      flex: 1,
      minWidth: 120,
      cellClass: 'cell-link',
      floatingFilterComponentParams: { suppressFilterButton: true }
    },
    {
      headerName: 'MRS No',
      field: 'mrsNo',
      flex: 1,
      minWidth: 120,
      floatingFilterComponentParams: { suppressFilterButton: true }
    },
    {
      headerName: 'Vendor',
      field: 'vendorName',
      flex: 1.2,
      minWidth: 130,
      floatingFilterComponentParams: { suppressFilterButton: true }
    },
    {
      headerName: 'Product',
      field: 'productName',
      flex: 1.5,
      minWidth: 140,
      floatingFilterComponentParams: { suppressFilterButton: true }
    },
    {
      headerName: 'Type',
      field: 'productType',
      flex: 0.7,
      minWidth: 85,
      floatingFilterComponentParams: { suppressFilterButton: true }
    },
    {
      headerName: 'Category',
      field: 'categoryName',
      flex: 0.8,
      minWidth: 90,
      floatingFilterComponentParams: { suppressFilterButton: true }
    },
    {
      headerName: 'Unit',
      field: 'unitName',
      flex: 0.6,
      minWidth: 75,
      floatingFilterComponentParams: { suppressFilterButton: true }
    },
    {
      headerName: 'Required Qty',
      field: 'totalQuantity',
      flex: 0.8,
      minWidth: 110,
      type: 'numericColumn',
      filter: 'agNumberColumnFilter',
      floatingFilterComponentParams: { suppressFilterButton: true },
      valueFormatter: (p: any) => p.value != null ? Number(p.value).toFixed(2) : ''
    },
    {
      headerName: 'Final Qty',
      field: 'finalQuantity',
      flex: 0.9,
      minWidth: 120,
      filter: false,
      sortable: false,
      floatingFilter: false,
      cellRenderer: (params: any) => {
        const input = document.createElement('input');
        input.type = 'number';
        input.className = 'grid-inline-input';
        input.value = params.value != null ? Number(params.value).toFixed(2) : '0.00';
        input.min = '0';
        input.step = 'any';
        input.addEventListener('change', (e: any) => {
          const val = parseFloat(e.target.value);
          if (!isNaN(val) && val >= 0) {
            params.data.finalQuantity = val;
          } else {
            e.target.value = Number(params.data.finalQuantity || 0).toFixed(2);
          }
        });
        return input;
      }
    },
    {
      headerName: 'Final Price',
      field: 'finalPrice',
      flex: 0.9,
      minWidth: 120,
      filter: false,
      sortable: false,
      floatingFilter: false,
      cellRenderer: (params: any) => {
        const input = document.createElement('input');
        input.type = 'number';
        input.className = 'grid-inline-input';
        input.value = params.value != null ? Number(params.value).toFixed(2) : '0.00';
        input.min = '0';
        input.step = 'any';
        input.addEventListener('change', (e: any) => {
          const val = parseFloat(e.target.value);
          if (!isNaN(val) && val >= 0) {
            params.data.finalPrice = val;
          } else {
            e.target.value = Number(params.data.finalPrice || 0).toFixed(2);
          }
        });
        return input;
      }
    }
  ];

  // Supplier searchable-select columns
  supplierColumns = [
    { field: 'ledgerName', header: 'Supplier', width: '250px' }
  ];

  constructor(
    private indentService: IndentService,
    private notification: NotificationService,
    private gridResponsive: GridResponsiveService,
    private permission: PermissionService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(event: GridReadyEvent): void {
    this.gridApi = event.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
  }

  toggleFilters(): void {
    this.showFilters = !this.showFilters;
  }

  private loadLookups(): void {
    this.isLoading = true;
    this.indentService.getProcurementVendorLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.ledgers = res.ledgers || [];
          this.filterLedgerId = res.defaultLedgerId || 0;
          this.filterWarehouseId = res.defaultWarehouseId || 0;

          const range = res.filterDateRange || 7;
          const now = new Date();
          const from = new Date(now);
          from.setDate(from.getDate() - range);
          this.filterFromDate = this.toDateStr(from);
          this.filterToDate = this.toDateStr(now);

          this.canShow = this.permission.require('Procurement Details');
          if (this.canShow) {
            this.doSearch();
          } else {
            this.isLoading = false;
            this.cdr.detectChanges();
          }
        },
        error: () => {
          this.notification.error('Failed to load page data.');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  onSearch(): void {
    if (!this.canShow) {
      this.notification.warning('You do not have permission.');
      return;
    }
    if (this.filterFromDate && this.filterToDate && this.filterFromDate > this.filterToDate) {
      this.notification.error('From Date cannot be greater than To Date.');
      return;
    }
    this.doSearch();
  }

  onReset(): void {
    this.indentService.getProcurementVendorLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const range = res.filterDateRange || 7;
          const now = new Date();
          const from = new Date(now);
          from.setDate(from.getDate() - range);
          this.filterFromDate = this.toDateStr(from);
          this.filterToDate = this.toDateStr(now);
          this.filterWarehouseId = res.defaultWarehouseId || 0;
          this.filterLedgerId = res.defaultLedgerId || 0;
          this.doSearch();
        }
      });
  }

  private doSearch(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    const params: any = {};
    if (this.filterFromDate) params.fromDate = this.filterFromDate;
    if (this.filterToDate) params.toDate = this.filterToDate;
    if (this.filterWarehouseId) params.warehouseId = this.filterWarehouseId;
    if (this.filterLedgerId) params.ledgerId = this.filterLedgerId;

    this.indentService.procurementVendorSearch(params)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.rowData = (res || []).map((r: any) => ({
            ...r,
            finalQuantity: r.finalQuantity ?? 0,
            finalPrice: r.finalPrice ?? 0
          }));
          this.isLoading = false;
          if (this.rowData.length === 0) {
            this.gridApi?.showNoRowsOverlay();
          } else {
            this.gridApi?.hideOverlay();
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load procurement requests.');
          this.rowData = [];
          this.isLoading = false;
          this.gridApi?.showNoRowsOverlay();
          this.cdr.detectChanges();
        }
      });
  }

  private toDateStr(d: Date): string {
    return d.toISOString().slice(0, 10);
  }

  onCreateQuotation(): void {
    if (!this.rowData || this.rowData.length === 0) {
      this.notification.error('List is empty.');
      return;
    }

    const itemsWithQty = this.rowData.filter(r => r.finalQuantity > 0);

    if (itemsWithQty.length === 0) {
      this.notification.error('Enter final quantity in at least one line.');
      return;
    }

    // Validate: single vendor
    const distinctVendors = [...new Set(itemsWithQty.map(x => x.ledgerId))];
    if (distinctVendors.length > 1) {
      this.notification.error('You can only submit items for one vendor at a time.');
      return;
    }

    // Validate: single request no + voucher type
    const distinctRequests = new Set(itemsWithQty.map(x => `${x.requestNo}_${x.voucherTypeId}`));
    if (distinctRequests.size > 1) {
      this.notification.error('You can only submit items for one Request at a time.');
      return;
    }

    // Navigate to quotation add page with procurement data
    this.notification.success('Redirecting to Purchase Quotation.');
    this.router.navigate(['/app/vendor/purchase/quotation/add'], {
      state: { procurementItems: itemsWithQty }
    });
  }
}
