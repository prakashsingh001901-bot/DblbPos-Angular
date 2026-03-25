import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { NotificationService } from '@core/services/notification.service';
import { CompanyService } from '../../services/company.service';
import { Company, TaxAreaMaster, PrivilegePageMaster } from '@core/models/master.models';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';
import { GeneralSettingsComponent } from '../general-settings/general-settings.component';
import { InvoiceSettingListComponent } from '../invoice-setting-list/invoice-setting-list.component';
import { EmailWhatsappSettingsComponent } from '../email-whatsapp-settings/email-whatsapp-settings.component';
import { TermConditionsComponent } from '../term-conditions/term-conditions.component';
import { EmployeeLeaveAllocationComponent } from '../employee-leave-allocation/employee-leave-allocation.component';

@Component({
  selector: 'app-company-list',
  standalone: true,
  imports: [
    CommonModule, FormsModule, RouterLink, AgGridAngular, SearchableSelectComponent,
    GeneralSettingsComponent, InvoiceSettingListComponent, EmailWhatsappSettingsComponent,
    TermConditionsComponent, EmployeeLeaveAllocationComponent
  ],
  templateUrl: './company-list.component.html',
  styleUrls: ['./company-list.component.scss']
})
export class CompanyListComponent implements OnInit, OnDestroy {
  // ── Tab ──
  activeTab = 'company';

  rowData: Company[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  // ── Edit form ──
  isShow = false;
  isSaving = false;
  model: Company = this.emptyModel();

  // ── Lookups ──
  allLedgers: any[] = [];
  cashLedgers: any[] = [];
  cashAndBankLedgers: any[] = [];
  dutiesAndTaxesLedgers: any[] = [];
  advancePaymentLedgers: any[] = [];
  salaryLedgers: any[] = [];
  salesAccountLedgers: any[] = [];
  purchaseAccountLedgers: any[] = [];
  tdsTcsLedgers: any[] = [];

  listCurrency: any[] = [];
  listWarehouse: any[] = [];
  listCustomer: any[] = [];
  listTax: any[] = [];
  listTaxAreaMaster: TaxAreaMaster[] = [];
  selectedTaxAreaId = 0;

  // ── Copy Company Modal ──
  showCopyModal = false;
  selectedCompanyId = 0;
  inputCompanyName = '';
  isCreateProcessing = false;
  progressPercent = 0;
  progressMessage = '';
  privilegePagesMultiCompany: PrivilegePageMaster[] = [];

  // ── Copy Masters Modal ──
  showMasterCopyModal = false;
  copyInCompanyId = 0;
  copyInCompanyName = '';

  // ── Date format options ──
  dateFormats = [
    { value: 'dd/MM/yyyy', label: 'dd/MM/yyyy' },
    { value: 'dd-MM-yyyy', label: 'dd-MM-yyyy' },
    { value: 'MM-dd-yyyy', label: 'MM-dd-yyyy' },
    { value: 'MM/dd/yyyy', label: 'MM/dd/yyyy' },
    { value: 'yyyy-MM-dd', label: 'yyyy-MM-dd' },
    { value: 'yyyy.MM.dd', label: 'yyyy.MM.dd' },
    { value: 'MM.dd.yyyy', label: 'MM.dd.yyyy' },
    { value: 'dd.MM.yyyy', label: 'dd.MM.yyyy' }
  ];

  taxCalcOptions = [
    { value: '', label: '--Select--' },
    { value: 'Based On Billing', label: 'Based On Billing' },
    { value: 'Based On Shipping', label: 'Based On Shipping' }
  ];

  // ── AG Grid Config ──
  columnDefs: ColDef[] = [
    {
      headerName: 'S.No', filter: false, sortable: false, width: 70,
      valueGetter: (p: any) => (p.node?.rowIndex ?? 0) + 1
    },
    {
      headerName: 'Image', field: 'logo', filter: false, sortable: false, width: 80,
      cellRenderer: (p: any) => {
        const src = p.value || '/img/noimage.png';
        return `<img src="${src}" width="40" height="40" style="border-radius:4px;object-fit:cover;" />`;
      }
    },
    {
      headerName: 'Information', field: 'companyName', filter: 'agTextColumnFilter',
      sortable: true, flex: 3, minWidth: 250, autoHeight: true,
      cellRenderer: (p: any) => {
        const d = p.data;
        return `<div style="line-height:1.4;padding:6px 0">
          <div style="font-weight:600;color:#0f172a">${d.companyName || ''}</div>
          <div style="font-size:12px;color:#64748b">Address: ${d.address || ''}</div>
          <div style="font-size:12px;color:#64748b">Phone: ${d.phoneNo || ''}</div>
        </div>`;
      }
    },
    {
      headerName: 'Main Company', field: 'isDefault', filter: false, sortable: true, width: 140,
      cellRenderer: (p: any) => p.value ? 'Yes' : 'No'
    },
    {
      headerName: 'Action', field: 'companyId', filter: false, sortable: false,
      width: 130, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit Company"><i class="bi bi-pencil-square"></i></button>
        <button class="btn-icon delete" data-action="copy-masters" title="Copy Masters"><i class="bi bi-copy"></i></button>
      </div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement)
          .closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(p.data.companyId);
        if (action === 'copy-masters') this.openCopyMasters(p.data.companyId);
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 15, paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal', suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No companies found</p></div>'
  };

  constructor(
    private companyService: CompanyService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {}
  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  switchTab(tab: string): void {
    this.activeTab = tab;
  }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  // ── Data Loading ──
  loadData(): void {
    this.isLoading = true;
    this.isShow = false;
    this.gridApi?.showLoadingOverlay();

    this.companyService.getLedgersForTenant().pipe(takeUntil(this.destroy$)).subscribe({
      next: lr => {
        this.allLedgers = lr.data ?? [];
        this.filterLedgers();
      }
    });

    this.companyService.getTaxAreas().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => { this.listTaxAreaMaster = r.data ?? []; }
    });

    this.companyService.getAll().pipe(takeUntil(this.destroy$)).subscribe({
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

  private filterLedgers(): void {
    this.cashLedgers = this.allLedgers.filter(l => l.accountGroupId === 27);
    this.cashAndBankLedgers = this.allLedgers.filter(l => l.accountGroupId === 27 || l.accountGroupId === 28);
    this.dutiesAndTaxesLedgers = this.allLedgers.filter(l => l.accountGroupId === 20);
    this.advancePaymentLedgers = this.allLedgers.filter(l => l.accountGroupId === 25);
    this.salaryLedgers = this.allLedgers.filter(l => l.accountGroupId === 15);
    this.salesAccountLedgers = this.allLedgers.filter(l => l.accountGroupId === 10);
    this.purchaseAccountLedgers = this.allLedgers.filter(l => l.accountGroupId === 11);
    this.tdsTcsLedgers = this.allLedgers.filter(l => l.accountGroupId === 21);
  }

  // ── Edit ──
  openEdit(id: number): void {
    this.selectedTaxAreaId = 0;
    this.companyService.getById(id).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
          this.selectedTaxAreaId = this.model.taxAreaId || 0;
          this.isShow = true;
          this.loadEditLookups();
          this.cdr.detectChanges();
        }
      }
    });
  }

  private loadEditLookups(): void {
    this.companyService.getEditLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.listCurrency = r.data.currencies ?? [];
          this.listWarehouse = r.data.warehouses ?? [];
          this.listCustomer = r.data.customers ?? [];
          this.listTax = r.data.taxes ?? [];
          this.cdr.detectChanges();
        }
      }
    });
  }

  backToList(): void {
    this.isShow = false;
    this.loadData();
  }

  // ── TaxArea Cascade ──
  onTaxAreaChange(val: any): void {
    this.selectedTaxAreaId = val ? +val : 0;
    this.model.taxAreaId = 0;
    this.model.taxAreaName = '';
    this.model.taxRegNo = '';
    this.model.referenceNo1 = '';
    this.model.referenceNo2 = '';

    if (this.selectedTaxAreaId !== 0) {
      const taxArea = this.listTaxAreaMaster.find(t => t.id === this.selectedTaxAreaId);
      if (taxArea) {
        this.model.taxAreaId = taxArea.id;
        this.model.taxAreaName = taxArea.taxArea;
        this.model.taxRegNo = taxArea.taxRegNo || '';
        this.model.referenceNo1 = taxArea.referenceNo1 || '';
        this.model.referenceNo2 = taxArea.referenceNo2 || '';
      }
    }
    this.cdr.detectChanges();
  }

  // ── Image Upload ──
  onFileChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files[0]) {
      const file = input.files[0];
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.model.logo = e.target.result;
        this.cdr.detectChanges();
      };
      reader.readAsDataURL(file);
    }
  }

  // ── Save ──
  save(): void {
    if (this.model.defaultCashLedgerId === 0) {
      this.notify.error('Please Choose Default Cash Ledger'); return;
    }
    if (!this.model.companyName?.trim()) {
      this.notify.error('Company Name is Mandatory'); return;
    }
    if (this.model.defaultTaxId === 0) {
      this.notify.error('Please Choose Default Tax'); return;
    }
    if (this.model.dutiesTaxes === 0) {
      this.notify.error('Please Choose DutiesTaxes'); return;
    }
    if (this.model.advancePaymentAccount === 0) {
      this.notify.error('Please Choose Advance Payment Account'); return;
    }
    if (this.model.salaryAccount === 0) {
      this.notify.error('Please Choose Salary Account'); return;
    }
    if (this.model.salesAccount === 0) {
      this.notify.error('Please Choose Sales Account'); return;
    }
    if (this.model.purchaseAccount === 0) {
      this.notify.error('Please Choose Purchase Account'); return;
    }

    this.isSaving = true;
    this.companyService.checkNameExists(this.model).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.data === true) {
          this.isSaving = false;
          this.notify.error('Company Name Already Exists');
          this.cdr.detectChanges();
          return;
        }
        this.performUpdate();
      },
      error: () => {
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  private performUpdate(): void {
    if (this.model.companyId > 0) {
      this.model.modifyDate = new Date().toISOString();
      this.companyService.update(this.model).pipe(takeUntil(this.destroy$)).subscribe({
        next: r => {
          this.isSaving = false;
          if (r.success) {
            this.notify.success(r.message || 'Updated successfully');
            this.backToList();
          } else {
            this.notify.error(r.message || 'Update failed');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
    }
  }

  // ── Copy Company Modal ──
  openCopyCompany(): void {
    this.selectedCompanyId = this.rowData.length === 1 ? this.rowData[0].companyId : 0;
    this.inputCompanyName = '';
    this.progressPercent = 0;
    this.progressMessage = '';
    this.isCreateProcessing = false;
    this.companyService.getPrivilegePagesMultiCompany().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.privilegePagesMultiCompany = (r.data ?? []).map(p => ({ ...p, isSelect: false }));
        this.showCopyModal = true;
        this.cdr.detectChanges();
      }
    });
  }

  closeCopyModal(): void {
    this.selectedCompanyId = 0;
    this.inputCompanyName = '';
    this.showCopyModal = false;
  }

  onCreateClick(): void {
    if (this.selectedCompanyId <= 0) {
      this.notify.error('Choose a Company To Create Based on'); return;
    }
    if (!this.inputCompanyName?.trim()) {
      this.notify.error('Enter New Company Name'); return;
    }

    this.companyService.checkName(this.inputCompanyName).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.data === true) {
          this.notify.error('Name Already Exists'); return;
        }
        this.performCopyCompany();
      }
    });
  }

  private performCopyCompany(): void {
    this.isCreateProcessing = true;
    this.progressPercent = 10;
    this.progressMessage = 'Preparing…';
    this.cdr.detectChanges();

    this.companyService.generateGuid().pipe(takeUntil(this.destroy$)).subscribe({
      next: guidRes => {
        const newGuid = guidRes.data;
        this.progressPercent = 30;
        this.progressMessage = 'Creating company…';
        this.cdr.detectChanges();

        const selectedPages = this.privilegePagesMultiCompany
          .filter(p => p.isSelect)
          .map(p => p.formName);

        // Fetch copy-from company to get its guid
        this.companyService.getByCompanyId(this.selectedCompanyId).pipe(takeUntil(this.destroy$)).subscribe({
          next: companyRes => {
            if (!companyRes.success || !companyRes.data) {
              this.notify.error('Unable to get source company');
              this.isCreateProcessing = false;
              this.cdr.detectChanges();
              return;
            }
            const copyFromGuid = companyRes.data.companyGuid;

            const request = {
              newCompanyGuid: newGuid,
              copyFromCompanyGuid: copyFromGuid,
              companyName: this.inputCompanyName,
              companyEmail: companyRes.data.email || '',
              selectedPages: selectedPages
            };

            this.progressPercent = 50;
            this.progressMessage = 'Registering new company…';
            this.cdr.detectChanges();

            this.companyService.registerNewCompany(request).pipe(takeUntil(this.destroy$)).subscribe({
              next: regRes => {
                this.progressPercent = 100;
                this.progressMessage = 'Completed';
                this.cdr.detectChanges();

                setTimeout(() => {
                  this.isCreateProcessing = false;
                  this.closeCopyModal();
                  if (regRes.success) {
                    this.notify.success(regRes.message || 'Company created successfully');
                  } else {
                    this.notify.error(regRes.message || 'Failed to create company');
                  }
                  this.loadData();
                  this.cdr.detectChanges();
                }, 300);
              },
              error: () => {
                this.isCreateProcessing = false;
                this.notify.error('Error creating company');
                this.cdr.detectChanges();
              }
            });
          }
        });
      },
      error: () => {
        this.isCreateProcessing = false;
        this.notify.error('Error generating GUID');
        this.cdr.detectChanges();
      }
    });
  }

  // ── Copy Masters Modal ──
  openCopyMasters(companyId: number): void {
    if (this.rowData.length <= 1) {
      this.notify.warning('Cannot be done because only one Company');
      return;
    }
    this.copyInCompanyId = companyId;
    this.copyInCompanyName = this.rowData.find(c => c.companyId === companyId)?.companyName || '';
    this.selectedCompanyId = 0;
    this.progressPercent = 0;
    this.progressMessage = '';
    this.isCreateProcessing = false;

    this.companyService.getPrivilegePagesMultiCompany().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.privilegePagesMultiCompany = (r.data ?? []).map(p => ({ ...p, isSelect: false }));
        this.showMasterCopyModal = true;
        this.cdr.detectChanges();
      }
    });
  }

  closeMasterCopyModal(): void {
    this.copyInCompanyId = 0;
    this.selectedCompanyId = 0;
    this.showMasterCopyModal = false;
  }

  onMasterCopyClick(): void {
    if (!this.privilegePagesMultiCompany.length) {
      this.notify.error('Master List is Empty'); return;
    }
    if (!this.privilegePagesMultiCompany.some(p => p.isSelect)) {
      this.notify.error('Select Master from List'); return;
    }
    if (this.selectedCompanyId <= 0) {
      this.notify.error('Choose a Company To Copy Based on'); return;
    }
    if (this.selectedCompanyId === this.copyInCompanyId) {
      this.notify.error('Selected Company Cannot be Same as To Company'); return;
    }

    this.isCreateProcessing = true;
    this.progressPercent = 10;
    this.progressMessage = 'Preparing…';
    this.cdr.detectChanges();

    // Get both companies to get their guids
    this.companyService.getByCompanyId(this.copyInCompanyId).pipe(takeUntil(this.destroy$)).subscribe({
      next: toRes => {
        this.companyService.getByCompanyId(this.selectedCompanyId).pipe(takeUntil(this.destroy$)).subscribe({
          next: fromRes => {
            if (!toRes.success || !toRes.data || !fromRes.success || !fromRes.data) {
              this.notify.error('Unable to Get Company Master Data');
              this.isCreateProcessing = false;
              this.cdr.detectChanges();
              return;
            }

            const selectedPages = this.privilegePagesMultiCompany
              .filter(p => p.isSelect)
              .map(p => p.formName);

            const request = {
              copyFromCompanyId: this.selectedCompanyId,
              copyToCompanyId: this.copyInCompanyId,
              selectedPages: selectedPages
            };

            this.progressPercent = 40;
            this.progressMessage = 'Copying master data…';
            this.cdr.detectChanges();

            this.companyService.copyMasters(request).pipe(takeUntil(this.destroy$)).subscribe({
              next: r => {
                this.progressPercent = 100;
                this.progressMessage = 'Completed';
                this.cdr.detectChanges();

                setTimeout(() => {
                  this.isCreateProcessing = false;
                  this.closeMasterCopyModal();
                  if (r.success) {
                    this.notify.success(r.message || 'Master Data Created Successfully');
                  } else {
                    this.notify.error(r.message || 'No new data was created');
                  }
                  this.cdr.detectChanges();
                }, 300);
              },
              error: () => {
                this.isCreateProcessing = false;
                this.notify.error('Error copying masters');
                this.cdr.detectChanges();
              }
            });
          }
        });
      },
      error: () => {
        this.isCreateProcessing = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Helpers ──
  get sortedPrivilegePages(): PrivilegePageMaster[] {
    return [...this.privilegePagesMultiCompany].sort((a, b) =>
      (a.displayName || '').localeCompare(b.displayName || '')
    );
  }

  get companyOptions(): any[] {
    return this.rowData.map(c => ({ companyId: c.companyId, companyName: c.companyName }));
  }

  private emptyModel(): Company {
    return {
      companyId: 0, companyName: '', address: '', email: '',
      currencyId: 0, rCurrencyId: 0, financialYearId: 0, noofDecimal: 2,
      warehouseId: 0, ledgerId: 0, packageId: 0, businessTypeId: 0,
      isRound: false, isDefault: false, defaultTaxId: 0, defaultCashLedgerId: 0,
      dutiesTaxes: 0, advancePaymentAccount: 0, salaryAccount: 0,
      salesAccount: 0, purchaseAccount: 0, taxAreaId: 0,
      isPriceInclusiveTax: false, isAdvanceTax: false, approvalWorkflow: false,
      assignAutoSkuNo: false, tdsLedgerId: 0, tcsLedgerId: 0,
      taxChargeLedgerId: 0, tdsChargeLedgerId: 0, tcsChargeLedgerId: 0,
      enablePurchaseBillShipAddress: false, enableSalesBillShipAddress: false,
      defaultBankAccountLedgerId: 0, isWarehouseMethodRequired: false,
      isPurchaseTolerance: false, isContractApplicable: false,
      enableFinancialProductPosting: false, filterDateRange: 0,
      enableAttendance: false, missedAttendanceDateRange: 0,
      enableUserActiveNotification: false, notificationInterval: 0,
      popupTimeFrame: 0
    };
  }
}
