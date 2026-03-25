import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { GridResponsiveService } from '@core/services/grid-responsive.service';

// ── Interfaces matching Blazor WarehouseView / Warehouse models ──
interface WarehouseView {
  warehouseId: number;
  name: string;
  mobile: string;
  country: string;
  city: string;
  email: string;
  isDirectPrint: boolean;
  defaultCashLedgerId: number;
  dutiesTaxes: number;
  advancePaymentAccount: number;
  salaryAccount: number;
  salesAccount: number;
  purchaseAccount: number;
  taxAreaId: number;
  taxAreaName: string;
  taxRegNo: string;
  referenceNo1: string;
  referenceNo2: string;
  showInventoryForServiceItem: boolean;
  defaultCustomerLedgerId: number;
}

interface WarehouseForm {
  warehouseId: number;
  name: string;
  mobile: string;
  email: string;
  country: string;
  city: string;
  address: string;
  parentWarehouseId: number;
  // Lat/Long
  latitude: number;
  longitude: number;
  latLongLocation: string;
  // Finance
  defaultCustomerLedgerId: number;
  defaultCashLedgerId: number;
  dutiesTaxes: number;
  advancePaymentAccount: number;
  salaryAccount: number;
  salesAccount: number;
  purchaseAccount: number;
  roundOffLedgerId: number;
  tdsLedgerId: number;
  tcsLedgerId: number;
  taxAreaId: number;
  taxAreaName: string;
  taxRegNo: string;
  referenceNo1: string;
  referenceNo2: string;
  taxChargeLedgerId: number;
  tdsChargeLedgerId: number;
  tcsChargeLedgerId: number;
  transferReceiveLedgerId: number;
  transferShipLedgerId: number;
  enableTransferLedger: boolean;
  isDirectPrint: boolean;
  isAdvanceTax: boolean;
  isSalesAnnexurePrint: boolean;
  isPurchaseTolerance: boolean;
  isContractApplicable: boolean;
  enableFinancialProductPosting: boolean;
  // Warehouse Policy
  defaultLeadFlowId: number;
  defaultSalesTeamId: number;
  defaultSalePersonId: number;
  defaultPurchasePersonId: number;
  enableSalesBillShipAddress: boolean;
  salesTaxCalculation: string;
  enablePurchaseBillShipAddress: boolean;
  purchaseTaxCalculation: string;
  showInventoryForServiceItem: boolean;
  approvalWorkflow: boolean;
  autoMergeMRS: boolean;
  enableTesterQty: boolean;
  enableFOCQty: boolean;
  // Warehouse Operation
  warehouseMethod: string;
  gateEntryRequired: string;
  qcRequired: string;
  qcThresholdDays: number;
  separator: string;
  transitBinId: number;
  purchaseReceiptBinId: number;
  purchaseReceiptFailBinId: number;
  purchaseShipBinId: number;
  purchaseReceiptBinQcId: number;
  purchaseReceiptFailBinQcId: number;
  salesReceiptBinId: number;
  salesReceiptFailBinId: number;
  saleShipBinId: number;
  salesReceiptBinQcId: number;
  salesReceiptFailBinQcId: number;
  toReceiptBinId: number;
  toReceiptFailBinId: number;
  transferShipBinId: number;
  toReceiptBinQcId: number;
  toReceiptFailBinQcId: number;
  defaultOutputBinId: number;
  defaultConsumptionBinId: number;
  defaultAssemblyIssueBinId: number;
  // Dimension
  enablePurchaseDimension: boolean;
  purchaseDimensionCategoryNameId: number;
  enableSalesDimension: boolean;
  salesDimensionCategoryNameId: number;
  // Misc
  tenantId: string;
  addedDate: string | null;
  modifyDate: string | null;
  isDefault: boolean;
}

interface LedgerOption { ledgerId: number; ledgerName: string; accountGroupId: number; }
interface TaxAreaOption { id: number; taxArea: string; taxRegNo: string; referenceNo1: string; referenceNo2: string; }
interface LedgerViewOption { ledgerId: number; ledgerName: string; }
interface FlowOption { id: number; code: string; }
interface SalesTeamOption { id: number; name: string; }
interface PersonOption { id: number; name: string; }
interface BinOption { binId: number; code: string; }
interface DimensionOption { attributeCategoryNameID: number; attributeCategoryName: string; }

@Component({
  selector: 'app-warehouse-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './warehouse-list.component.html',
  styleUrls: ['./warehouse-list.component.scss']
})
export class WarehouseListComponent implements OnInit, OnDestroy {
  rowData: WarehouseView[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // Lookups
  cashLedgers: LedgerOption[] = [];
  dutiesAndTaxesLedgers: LedgerOption[] = [];
  advancePaymentLedgers: LedgerOption[] = [];
  salaryLedgers: LedgerOption[] = [];
  salesAccountLedgers: LedgerOption[] = [];
  purchaseAccountLedgers: LedgerOption[] = [];
  roundOffLedgers: LedgerOption[] = [];
  taxAreaList: TaxAreaOption[] = [];
  customerLedgers: LedgerViewOption[] = [];
  flowDetails: FlowOption[] = [];
  activeSalesTeams: SalesTeamOption[] = [];
  purchasePersons: PersonOption[] = [];
  salePersons: PersonOption[] = [];
  dimensionCategories: DimensionOption[] = [];
  binList: BinOption[] = [];
  assemblyBins: BinOption[] = [];
  assemblyReceivePickBins: BinOption[] = [];
  isWarehouseMethodRequired = false;
  companyDefaults: any = {};

  // Lookup name resolvers for grid display
  getLedgerName(list: LedgerOption[], id: number): string { return list.find(l => l.ledgerId === id)?.ledgerName ?? ''; }
  getCustomerName(id: number): string { return this.customerLedgers.find(l => l.ledgerId === id)?.ledgerName ?? ''; }

  columnDefs: ColDef[] = [];

  private buildColumns(): void {
    this.columnDefs = [
      { headerName: 'ID', field: 'warehouseId', filter: 'agNumberColumnFilter', sortable: true, width: 90, cellRendererParams: { priority: 2 } },
      {
        headerName: 'Name', field: 'name', filter: 'agTextColumnFilter',
        sortable: true, flex: 2, minWidth: 180, cellRendererParams: { priority: 1 },
        cellRenderer: (params: any) => `<a class="cell-link">${params.value ?? ''}</a>`,
        onCellClicked: (params: any) => this.openEdit(params.data.warehouseId)
      },
      { headerName: 'Country', field: 'country', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 3 } },
      { headerName: 'City', field: 'city', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 2 } },
      { headerName: 'Mobile', field: 'mobile', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 120, cellRendererParams: { priority: 3 } },
      { headerName: 'Email', field: 'email', filter: 'agTextColumnFilter', sortable: true, flex: 1, minWidth: 160, cellRendererParams: { priority: 4 } },
      { headerName: 'Tax Area', field: 'taxAreaName', filter: 'agTextColumnFilter', sortable: true, width: 140, cellRendererParams: { priority: 4 } },
      { headerName: 'Tax Reg No', field: 'taxRegNo', filter: 'agTextColumnFilter', sortable: true, width: 140, cellRendererParams: { priority: 4 } },
      { headerName: 'Ref No 1', field: 'referenceNo1', filter: 'agTextColumnFilter', sortable: true, width: 140, cellRendererParams: { priority: 5 } },
      { headerName: 'Ref No 2', field: 'referenceNo2', filter: 'agTextColumnFilter', sortable: true, width: 140, cellRendererParams: { priority: 5 } },
      {
        headerName: 'Default Customer (POS)', width: 170, cellRendererParams: { priority: 5 },
        valueGetter: (params: any) => this.getCustomerName(params.data?.defaultCustomerLedgerId)
      },
      {
        headerName: 'Default Cash Ledger', width: 170, cellRendererParams: { priority: 5 },
        valueGetter: (params: any) => this.getLedgerName(this.cashLedgers, params.data?.defaultCashLedgerId)
      },
      {
        headerName: 'Duties & Taxes', width: 150, cellRendererParams: { priority: 5 },
        valueGetter: (params: any) => this.getLedgerName(this.dutiesAndTaxesLedgers, params.data?.dutiesTaxes)
      },
      {
        headerName: 'Advance Payment', width: 160, cellRendererParams: { priority: 5 },
        valueGetter: (params: any) => this.getLedgerName(this.advancePaymentLedgers, params.data?.advancePaymentAccount)
      },
      {
        headerName: 'Salary Account', width: 150, cellRendererParams: { priority: 5 },
        valueGetter: (params: any) => this.getLedgerName(this.salaryLedgers, params.data?.salaryAccount)
      },
      {
        headerName: 'Sales Account', width: 150, cellRendererParams: { priority: 5 },
        valueGetter: (params: any) => this.getLedgerName(this.salesAccountLedgers, params.data?.salesAccount)
      },
      {
        headerName: 'Purchase Account', width: 160, cellRendererParams: { priority: 5 },
        valueGetter: (params: any) => this.getLedgerName(this.purchaseAccountLedgers, params.data?.purchaseAccount)
      },
      {
        headerName: 'Direct Print', field: 'isDirectPrint', width: 110, cellRendererParams: { priority: 5 },
        cellRenderer: (params: any) => params.value ? 'Yes' : 'No'
      },
      {
        headerName: 'Show Inventory For Service', field: 'showInventoryForServiceItem', width: 160, cellRendererParams: { priority: 5 },
        cellRenderer: (params: any) => params.value ? 'Yes' : 'No'
      },
      {
        headerName: 'Action', field: 'warehouseId', filter: false, sortable: false, width: 110, pinned: 'right', cellRendererParams: { priority: 1 },
        cellRenderer: () => `<div class="action-btns">
          <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
          <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash3"></i></button>
        </div>`,
        onCellClicked: (params: any) => {
          const action = (params.event?.target as HTMLElement).closest('[data-action]')?.getAttribute('data-action');
          if (action === 'edit') this.openEdit(params.data.warehouseId);
          if (action === 'delete') this.confirmDelete(params.data.warehouseId);
        }
      }
    ];
  }

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50],
    domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-building"></i></div><p>No warehouses found</p></div>'
  };

  showModal = false;
  modalTitle = 'Warehouse';
  isSaving = false;
  model: WarehouseForm = this.emptyModel();
  selectedTaxAreaId = 0;
  showDeleteConfirm = false;
  deleteId = 0;
  isDeleting = false;

  // Accordion state
  accordionState: { [key: string]: boolean } = {
    general: true,
    latlong: false,
    finance: false,
    policy: false,
    operation: false,
    dimension: false
  };

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private gridResponsive: GridResponsiveService,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.buildColumns();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  toggleAccordion(key: string): void {
    this.accordionState[key] = !this.accordionState[key];
  }

  onGridReady(params: GridReadyEvent): void {
    this.gridApi = params.api;
    this.gridResponsive.applyResponsiveColumns(this.gridApi, this.columnDefs, this.destroy$);
    this.loadFormData();
  }

  /** Load all form lookup data + warehouse list */
  loadFormData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<any>('/warehouse/form-data').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          const d = res.data;
          this.companyDefaults = d.company ?? {};
          this.isWarehouseMethodRequired = d.isWarehouseMethodRequired ?? false;
          this.cashLedgers = d.cashLedgers ?? [];
          this.dutiesAndTaxesLedgers = d.dutiesAndTaxesLedgers ?? [];
          this.advancePaymentLedgers = d.advancePaymentLedgers ?? [];
          this.salaryLedgers = d.salaryLedgers ?? [];
          this.salesAccountLedgers = d.salesAccountLedgers ?? [];
          this.purchaseAccountLedgers = d.purchaseAccountLedgers ?? [];
          this.roundOffLedgers = d.roundOffLedgers ?? [];
          this.taxAreaList = d.taxAreaList ?? [];
          this.customerLedgers = d.customerLedgers ?? [];
          this.flowDetails = d.flowDetails ?? [];
          this.activeSalesTeams = d.activeSalesTeams ?? [];
          this.purchasePersons = d.purchasePersons ?? [];
          this.salePersons = d.salePersons ?? [];
          this.dimensionCategories = d.dimensionCategories ?? [];
        }
        this.loadData();
      },
      error: () => { this.loadData(); }
    });
  }

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.api.get<WarehouseView[]>('/warehouse/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.rowData = res.data ?? [];
        this.isLoading = false;
        if (this.rowData.length === 0) { this.gridApi?.showNoRowsOverlay(); } else { this.gridApi?.hideOverlay(); }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  openAdd(): void {
    if (!this.permissions.require('Warehouse', 'add')) return;
    this.model = this.emptyModel();
    this.applyCompanyDefaults();
    this.selectedTaxAreaId = 0;
    this.binList = [];
    this.assemblyBins = [];
    this.assemblyReceivePickBins = [];
    this.accordionState = { general: true, latlong: false, finance: false, policy: false, operation: false, dimension: false };
    this.modalTitle = 'Warehouse';
    this.showModal = true;
  }

  openEdit(id: number): void {
    if (!this.permissions.require('Warehouse', 'edit')) return;
    this.api.get<WarehouseForm>(`/warehouse/${id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success && res.data) {
          this.model = { ...res.data };
          this.selectedTaxAreaId = this.model.taxAreaId ?? 0;
          // Apply company defaults for zero ledger values (matches Blazor Edit)
          const c = this.companyDefaults;
          if (this.model.defaultCashLedgerId === 0) this.model.defaultCashLedgerId = c.defaultCashLedgerId ?? 0;
          if (this.model.dutiesTaxes === 0) this.model.dutiesTaxes = c.dutiesTaxes ?? 0;
          if (this.model.advancePaymentAccount === 0) this.model.advancePaymentAccount = c.advancePaymentAccount ?? 0;
          if (this.model.salaryAccount === 0) this.model.salaryAccount = c.salaryAccount ?? 0;
          if (this.model.salesAccount === 0) this.model.salesAccount = c.salesAccount ?? 0;
          if (this.model.purchaseAccount === 0) this.model.purchaseAccount = c.purchaseAccount ?? 0;
          this.loadBinsByWarehouse();
          this.accordionState = { general: true, latlong: false, finance: false, policy: false, operation: false, dimension: false };
          this.modalTitle = 'Warehouse';
          this.showModal = true;
          this.cdr.detectChanges();
        }
      }
    });
  }

  private applyCompanyDefaults(): void {
    const c = this.companyDefaults;
    this.model.defaultCashLedgerId = c.defaultCashLedgerId ?? 0;
    this.model.dutiesTaxes = c.dutiesTaxes ?? 0;
    this.model.advancePaymentAccount = c.advancePaymentAccount ?? 0;
    this.model.salaryAccount = c.salaryAccount ?? 0;
    this.model.salesAccount = c.salesAccount ?? 0;
    this.model.purchaseAccount = c.purchaseAccount ?? 0;
    this.model.isAdvanceTax = c.isAdvanceTax ?? false;
    this.model.approvalWorkflow = c.approvalWorkflow ?? false;
    this.model.tdsLedgerId = c.tdsLedgerId ?? 0;
    this.model.tcsLedgerId = c.tcsLedgerId ?? 0;
    this.model.taxChargeLedgerId = c.taxChargeLedgerId ?? 0;
    this.model.tdsChargeLedgerId = c.tdsChargeLedgerId ?? 0;
    this.model.tcsChargeLedgerId = c.tcsChargeLedgerId ?? 0;
    this.model.enableSalesBillShipAddress = c.enableSalesBillShipAddress ?? false;
    this.model.salesTaxCalculation = c.salesTaxCalculation ?? '';
    this.model.enablePurchaseBillShipAddress = c.enablePurchaseBillShipAddress ?? false;
    this.model.purchaseTaxCalculation = c.purchaseTaxCalculation ?? '';
    this.model.isPurchaseTolerance = c.isPurchaseTolerance ?? false;
    this.model.isContractApplicable = c.isContractApplicable ?? false;
    this.model.enableFinancialProductPosting = c.enableFinancialProductPosting ?? false;
  }

  loadBinsByWarehouse(): void {
    if (this.model.warehouseId > 0) {
      this.api.get<any>(`/warehouse/bins/${this.model.warehouseId}`).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res) => {
          if (res.success && res.data) {
            this.binList = res.data.binList ?? [];
            this.assemblyBins = res.data.assemblyBins ?? [];
            this.assemblyReceivePickBins = res.data.assemblyReceivePickBins ?? [];
            this.cdr.detectChanges();
          }
        }
      });
    } else {
      this.binList = [];
      this.assemblyBins = [];
      this.assemblyReceivePickBins = [];
    }
  }

  onTaxAreaChanged(): void {
    this.model.taxAreaId = 0;
    this.model.taxAreaName = '';
    this.model.taxRegNo = '';
    this.model.referenceNo1 = '';
    this.model.referenceNo2 = '';
    if (this.selectedTaxAreaId && this.selectedTaxAreaId !== 0) {
      const taxArea = this.taxAreaList.find(t => t.id === this.selectedTaxAreaId);
      if (taxArea) {
        this.model.taxAreaId = taxArea.id;
        this.model.taxAreaName = taxArea.taxArea;
        this.model.taxRegNo = taxArea.taxRegNo;
        this.model.referenceNo1 = taxArea.referenceNo1;
        this.model.referenceNo2 = taxArea.referenceNo2;
      }
    }
  }

  fetchCurrentLocation(): void {
    if (!navigator.geolocation) {
      this.notify.warning('Geolocation is not supported by your browser');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        this.model.latitude = pos.coords.latitude;
        this.model.longitude = pos.coords.longitude;
        this.model.latLongLocation = `Lat: ${pos.coords.latitude.toFixed(6)}, Long: ${pos.coords.longitude.toFixed(6)}`;
        this.cdr.detectChanges();
      },
      (err) => {
        this.notify.error('Unable to get location: ' + err.message);
      }
    );
  }

  /** Full validation matching Blazor Save() */
  validate(): boolean {
    if (!this.model.name?.trim()) { this.notify.warning('Name cannot be blank'); return false; }
    if (!this.model.defaultCashLedgerId) { this.notify.error('Please Choose Default Cash Ledger'); return false; }
    if (!this.model.dutiesTaxes) { this.notify.error('Please Choose DutiesTaxes'); return false; }
    if (!this.model.advancePaymentAccount) { this.notify.error('Please Choose Advance Payment Account'); return false; }
    if (!this.model.salaryAccount) { this.notify.error('Please Choose Salary Account'); return false; }
    if (!this.model.salesAccount) { this.notify.error('Please Choose Sales Account'); return false; }
    if (!this.model.purchaseAccount) { this.notify.error('Please Choose Purchase Account'); return false; }

    if (this.model.enableSalesBillShipAddress && !this.model.salesTaxCalculation) {
      this.notify.error('Please Select Sales Tax Calculation'); return false;
    }
    if (this.model.enablePurchaseBillShipAddress && !this.model.purchaseTaxCalculation) {
      this.notify.error('Please Select Purchase Tax Calculation'); return false;
    }

    // Warehouse Operation Bin validations (Advance mode + QC Inward/Both)
    if (this.model.warehouseMethod && this.model.warehouseMethod !== 'Basic'
      && (this.model.qcRequired === 'Inward' || this.model.qcRequired === 'Both')) {
      const binFields: { field: keyof WarehouseForm; label: string }[] = [
        { field: 'purchaseReceiptBinId', label: 'Purchase Receipt Bin' },
        { field: 'purchaseReceiptFailBinId', label: 'Purchase Receipt Fail Bin' },
        { field: 'toReceiptBinId', label: 'TO Receipt Bin' },
        { field: 'toReceiptFailBinId', label: 'TO Receipt Fail Bin' },
        { field: 'salesReceiptBinId', label: 'Sales Receipt Bin' },
        { field: 'salesReceiptFailBinId', label: 'Sales Receipt Fail Bin' },
        { field: 'purchaseReceiptBinQcId', label: 'Purchase Receipt QC Bin' },
        { field: 'purchaseReceiptFailBinQcId', label: 'Purchase Receipt Fail QC Bin' },
        { field: 'toReceiptBinQcId', label: 'TO Receipt QC Bin' },
        { field: 'toReceiptFailBinQcId', label: 'TO Receipt Fail QC Bin' },
        { field: 'salesReceiptBinQcId', label: 'Sales Receipt QC Bin' },
        { field: 'salesReceiptFailBinQcId', label: 'Sales Receipt Fail QC Bin' },
      ];
      for (const bf of binFields) {
        if (!this.model[bf.field] || (this.model[bf.field] as number) <= 0) {
          this.notify.error(`${bf.label} is required.`); return false;
        }
      }
      if (!this.model.qcRequired) { this.notify.error('QC Required field is mandatory.'); return false; }
      if (!this.model.gateEntryRequired) { this.notify.error('Gate Entry Required field is mandatory.'); return false; }
    }

    // Dimension validations
    if (this.model.enablePurchaseDimension && (!this.model.purchaseDimensionCategoryNameId || this.model.purchaseDimensionCategoryNameId <= 0)) {
      this.notify.error('Please select Purchase Dimension.'); return false;
    }
    if (this.model.enableSalesDimension && (!this.model.salesDimensionCategoryNameId || this.model.salesDimensionCategoryNameId <= 0)) {
      this.notify.error('Please select Sales Dimension.'); return false;
    }

    return true;
  }

  save(): void {
    if (!this.validate()) return;
    this.isSaving = true;
    const isNew = this.model.warehouseId === 0;
    const req$ = isNew
      ? this.api.post<any>('/warehouse', this.model)
      : this.api.put<any>('/warehouse', this.model);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res.success) {
          this.notify.success(res.message ?? (isNew ? 'Saved successfully' : 'Updated successfully'));
          this.showModal = false;
          this.loadData();
        } else {
          this.notify.error(res.message ?? 'Operation failed');
        }
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.isSaving = false;
        this.notify.error(err?.error?.message ?? 'Operation failed');
        this.cdr.detectChanges();
      }
    });
  }

  confirmDelete(id: number): void {
    if (!this.permissions.require('Warehouse', 'delete')) return;
    this.deleteId = id;
    this.showDeleteConfirm = true;
  }

  closeDeleteConfirm(): void { this.showDeleteConfirm = false; }

  deleteConfirmed(): void {
    this.isDeleting = true;
    this.api.delete<any>(`/warehouse/${this.deleteId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isDeleting = false;
        this.showDeleteConfirm = false;
        if (res.success) { this.notify.success('Deleted successfully'); this.loadData(); }
        else { this.notify.error(res.message ?? 'Cannot delete, already in use'); }
        this.cdr.detectChanges();
      },
      error: () => { this.isDeleting = false; this.showDeleteConfirm = false; this.cdr.detectChanges(); }
    });
  }

  closeModal(): void { this.showModal = false; }

  /** Helper to check if warehouse method shows advance fields */
  get isAdvanceWarehouseMethod(): boolean {
    return !!this.model.warehouseMethod && this.model.warehouseMethod !== 'Basic';
  }

  exportExcel(): void {
    if (this.gridApi) {
      this.gridApi.exportDataAsCsv({
        fileName: 'WareHouseList',
        columnKeys: ['warehouseId', 'name', 'country', 'city', 'mobile', 'email', 'taxAreaName', 'taxRegNo', 'referenceNo1', 'referenceNo2']
      });
    }
  }

  private emptyModel(): WarehouseForm {
    return {
      warehouseId: 0, name: '', mobile: '', email: '', country: '', city: '', address: '',
      parentWarehouseId: 0, latitude: 0, longitude: 0, latLongLocation: '',
      defaultCustomerLedgerId: 0, defaultCashLedgerId: 0, dutiesTaxes: 0,
      advancePaymentAccount: 0, salaryAccount: 0, salesAccount: 0, purchaseAccount: 0,
      roundOffLedgerId: 0, tdsLedgerId: 0, tcsLedgerId: 0,
      taxAreaId: 0, taxAreaName: '', taxRegNo: '', referenceNo1: '', referenceNo2: '',
      taxChargeLedgerId: 0, tdsChargeLedgerId: 0, tcsChargeLedgerId: 0,
      transferReceiveLedgerId: 0, transferShipLedgerId: 0, enableTransferLedger: false,
      isDirectPrint: false, isAdvanceTax: false, isSalesAnnexurePrint: false,
      isPurchaseTolerance: false, isContractApplicable: false, enableFinancialProductPosting: false,
      defaultLeadFlowId: 0, defaultSalesTeamId: 0, defaultSalePersonId: 0, defaultPurchasePersonId: 0,
      enableSalesBillShipAddress: false, salesTaxCalculation: '',
      enablePurchaseBillShipAddress: false, purchaseTaxCalculation: '',
      showInventoryForServiceItem: true, approvalWorkflow: false, autoMergeMRS: false,
      enableTesterQty: false, enableFOCQty: false,
      warehouseMethod: '', gateEntryRequired: '', qcRequired: '', qcThresholdDays: 0,
      separator: '', transitBinId: 0,
      purchaseReceiptBinId: 0, purchaseReceiptFailBinId: 0, purchaseShipBinId: 0,
      purchaseReceiptBinQcId: 0, purchaseReceiptFailBinQcId: 0,
      salesReceiptBinId: 0, salesReceiptFailBinId: 0, saleShipBinId: 0,
      salesReceiptBinQcId: 0, salesReceiptFailBinQcId: 0,
      toReceiptBinId: 0, toReceiptFailBinId: 0, transferShipBinId: 0,
      toReceiptBinQcId: 0, toReceiptFailBinQcId: 0,
      defaultOutputBinId: 0, defaultConsumptionBinId: 0, defaultAssemblyIssueBinId: 0,
      enablePurchaseDimension: false, purchaseDimensionCategoryNameId: 0,
      enableSalesDimension: false, salesDimensionCategoryNameId: 0,
      tenantId: '', addedDate: null, modifyDate: null, isDefault: false
    };
  }
}

