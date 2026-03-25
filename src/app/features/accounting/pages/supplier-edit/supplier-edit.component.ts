import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import { takeUntil, catchError } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SupplierService } from '../../services/supplier.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';
import {
  SupplierForm, SupplierAddress, SupplierContract, SupplierFormLookups,
  CountryOption, StateOption, TaxAreaOption, TdsMasterOption, CurrencyOption,
  WarehouseOption, ProductOption,
  emptySupplierForm, emptySupplierAddress, emptySupplierContract, toLocalDateString
} from '@core/models/supplier.models';

/**
 * Supplier Edit — matches Blazor SupplierEdit.razor (/app/supplier/edit/:id)
 *
 * KEY DIFFERENCE from Add mode:
 * In Edit mode, addresses and contracts are saved IMMEDIATELY to DB
 * when user clicks Save in the modal (matching Blazor's SaveSingleCustomerAddress
 * and SaveSingleContract pattern). Delete also hits DB immediately.
 */
@Component({
  selector: 'app-supplier-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, AttributeAccordionComponent],
  templateUrl: './supplier-edit.component.html',
  styleUrls: ['./supplier-edit.component.scss']
})
export class SupplierEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  model: SupplierForm = emptySupplierForm();
  supplierId = 0;
  isSaving = false;
  isLoading = true;

  // Static option arrays for searchable-select
  crOrDrOptions = [
    { text: 'Dr', value: 'Dr' },
    { text: 'Cr', value: 'Cr' }
  ];
  taxRegTypeOptions = [
    { text: 'Unregister', value: 'Unregister' },
    { text: 'Register', value: 'Register' }
  ];
  addressTypeOptions = [
    { text: 'Both', value: 'Both' },
    { text: 'Bill', value: 'Bill' },
    { text: 'Ship', value: 'Ship' }
  ];

  // Lookups
  countries: CountryOption[] = [];
  allStates: StateOption[] = [];
  filteredStates: StateOption[] = [];
  taxAreas: TaxAreaOption[] = [];
  tdsMasters: TdsMasterOption[] = [];
  currencies: CurrencyOption[] = [];
  warehouses: WarehouseOption[] = [];
  products: ProductOption[] = [];

  // TDS
  isTDSMasterDisabled = true;

  // Addresses
  addresses: SupplierAddress[] = [];
  showAddressListModal = false;
  showNewAddressModal = false;
  newAddress: SupplierAddress = emptySupplierAddress();
  editingAddressIndex = -1;
  addressFilteredStates: StateOption[] = [];

  // Contracts
  contracts: SupplierContract[] = [];
  showContractListModal = false;
  showNewContractModal = false;
  newContract: SupplierContract = emptySupplierContract();
  editingContractIndex = -1;

  // Attributes — combined Header + Footer in a single list (backend stores as Header/Footer)
  allAttributes: any[] = [];

  readonly applicableForOptions = [
    { value: 'Both', text: 'Both' },
    { value: 'Price', text: 'Price' },
    { value: 'Discount', text: 'Discount' }
  ];

  get filteredShipAddresses(): SupplierAddress[] {
    return this.addresses.filter(a => a.addressType === 'Ship' || a.addressType === 'Both');
  }

  get filteredBillAddresses(): SupplierAddress[] {
    return this.addresses.filter(a => a.addressType === 'Bill' || a.addressType === 'Both');
  }

  constructor(
    private supplierService: SupplierService,
    private notify: NotificationService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.supplierId = Number(this.route.snapshot.paramMap.get('id')) || 0;
    if (this.supplierId <= 0) {
      this.notify.error('Invalid supplier ID');
      this.router.navigate(['/app/supplier']);
      return;
    }
    this.loadFormData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormData(): void {
    this.isLoading = true;

    forkJoin({
      lookups: this.supplierService.getFormLookups(),
      supplier: this.supplierService.getById(this.supplierId),
      addresses: this.supplierService.getAddresses(this.supplierId),
      contracts: this.supplierService.getContracts(this.supplierId),
      attributes: this.supplierService.getAttributeMappings(this.supplierId).pipe(catchError(() => of({ success: false, data: [] })))
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        // Lookups
        if (res.lookups?.success && res.lookups.data) {
          const d = res.lookups.data;
          this.countries = d.countries ?? [];
          this.allStates = d.states ?? [];
          this.taxAreas = d.taxAreas ?? [];
          this.tdsMasters = d.tdsMasters ?? [];
          this.currencies = d.currencies ?? [];
          this.warehouses = d.warehouses ?? [];
          this.products = d.products ?? [];
        }

        // Supplier data
        if (res.supplier?.success && res.supplier.data) {
          const s = res.supplier.data;
          this.model = {
            ledgerId: s.ledgerId,
            accountGroupId: s.accountGroupId ?? 22,
            ledgerName: s.ledgerName ?? '',
            ledgerCode: s.ledgerCode ?? '',
            address: s.address ?? '',
            taxNo: s.taxNo ?? '',
            email: s.email ?? '',
            phone: s.phone ?? '',
            countryId: s.countryId ?? 0,
            country: s.country ?? '',
            stateId: s.stateId ?? 0,
            state: s.state ?? '',
            city: s.city ?? '',
            zipCode: s.zipCode ?? null,
            currencyId: s.currencyId ?? 0,
            referenceNo1: s.referenceNo1 ?? '',
            referenceNo2: s.referenceNo2 ?? '',
            isMSME: s.isMSME ?? false,
            creditPeriod: s.creditPeriod ?? 0,
            creditLimit: s.creditLimit ?? 0,
            openingBalance: s.openingBalance ?? 0,
            openingDate: s.openingDate ? toLocalDateString(new Date(s.openingDate)) : toLocalDateString(new Date()),
            crOrDr: s.crOrDr ?? 'Dr',
            panNo: s.panNo ?? '',
            taxRegType: s.taxRegType ?? '',
            taxAreaId: s.taxAreaId ?? 0,
            taxArea: s.taxArea ?? '',
            taxRegNo: s.taxRegNo ?? '',
            tdsLiable: s.tdsLiable ?? false,
            tdsMasterID: s.tdsMasterID ?? 0,
            tdsPercentage: s.tdsPercentage ?? 0,
            tdsSection: s.tdsSection ?? '',
            tdsLimit: s.tdsLimit ?? 0,
            isMultiAddress: s.isMultiAddress ?? false,
            defaultShipAddressName: s.defaultShipAddressName ?? '',
            defaultBillAddressName: s.defaultBillAddressName ?? '',
            shippingAddress: s.shippingAddress ?? '',
            bankName: s.bankName ?? '',
            branchName: s.branchName ?? '',
            bankIFSCCode: s.bankIFSCCode ?? '',
            accountName: s.accountName ?? '',
            accountNo: s.accountNo ?? '',
            tenantId: s.tenantId ?? '',
            type: 'Supplier'
          };

          // Set cascading state
          this.filteredStates = this.allStates.filter(st => st.countryId === this.model.countryId);
          this.isTDSMasterDisabled = !this.model.tdsLiable;
        }

        // Addresses — assign rowId like Blazor LoadData
        const addrData: SupplierAddress[] = res.addresses?.data ?? [];
        addrData.forEach((a, i) => a.rowId = i + 1);
        this.addresses = addrData;

        // Contracts — assign rowId like Blazor LoadData
        const ctrData: SupplierContract[] = res.contracts?.data ?? [];
        this.normalizeContractDates(ctrData);
        this.contracts = ctrData;

        // Attributes — process inline (loaded in parallel via forkJoin)
        this.processAttributeData(res.attributes);

        this.isLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.isLoading = false;
        this.notify.error('Failed to load supplier data');
        this.cdr.markForCheck();
      }
    });
  }

  /** Reload only addresses from API — matches Blazor LoadData() refresh after address save */
  private reloadAddresses(): void {
    this.supplierService.getAddresses(this.supplierId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const addrData: SupplierAddress[] = res?.data ?? [];
        addrData.forEach((a, i) => a.rowId = i + 1);
        this.addresses = addrData;
        this.cdr.markForCheck();
      }
    });
  }

  /** Reload only contracts from API — matches Blazor LoadData() refresh after contract save */
  private reloadContracts(): void {
    this.supplierService.getContracts(this.supplierId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const ctrData: SupplierContract[] = res?.data ?? [];
        this.normalizeContractDates(ctrData);
        this.contracts = ctrData;
        this.cdr.markForCheck();
      }
    });
  }

  /** Normalize effectiveDateFrom to YYYY-MM-DD for input[type=date] binding */
  private normalizeContractDates(contracts: SupplierContract[]): void {
    contracts.forEach(c => {
      if (c.effectiveDateFrom) {
        const d = new Date(c.effectiveDateFrom);
        if (!isNaN(d.getTime())) {
          c.effectiveDateFrom = toLocalDateString(d);
        }
      }
    });
  }

  // ─── Attributes ───

  /** Process attribute data from forkJoin response (loaded in parallel) */
  private processAttributeData(res: any): void {
    if (res?.success && res.data && res.data.length > 0) {
      const sorted = [...res.data].sort((a: any, b: any) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0));
      this.allAttributes = sorted.map((a: any) => ({
        ...a,
        attributeValues: a.attributeValues || a.attributeValuesList || [],
        defaultDateValue: a.attributeType === 'Date' && a.defaultValue ? this.normalizeDate(a.defaultValue) : ''
      }));
    } else {
      this.allAttributes = [];
    }
  }

  /** Save attribute data after main supplier save */
  private saveAttributeData(): void {
    if (this.allAttributes.length === 0 || this.supplierId <= 0) return;
    const payload = {
      voucherNo: this.model.ledgerCode ?? '',
      listAttributeDetails: this.allAttributes.map(a => ({
        attributeID: a.attributeID ?? a.attributeId,
        attributeName: a.attributeName,
        attributeType: a.attributeType,
        defaultValue: a.attributeType === 'Date' ? (a.defaultDateValue || a.defaultValue) : (a.defaultValue ?? ''),
        isMandatory: a.isMandatory ?? false,
        isFixedValue: a.isFixedValue ?? false,
        printArea: a.printArea ?? '',
        sequenceNo: a.sequenceNo ?? 0
      }))
    };
    this.supplierService.saveAttributeDetails(this.supplierId, payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe();
  }

  private normalizeDate(val: string): string {
    if (!val) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;
    const d = new Date(val);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ─── Country/State cascading ───
  onCountryChange(): void {
    this.model.stateId = 0;
    this.model.state = '';
    this.filteredStates = this.allStates.filter(s => s.countryId === this.model.countryId);
    const country = this.countries.find(c => c.id === this.model.countryId);
    this.model.country = country?.countryName ?? '';
  }

  onStateChange(): void {
    const state = this.allStates.find(s => s.id === this.model.stateId);
    this.model.state = state?.stateName ?? '';
  }

  onTaxAreaChange(): void {
    const area = this.taxAreas.find(a => a.id === this.model.taxAreaId);
    this.model.taxArea = area?.taxArea ?? '';
  }

  onTDSLiableChange(): void {
    if (this.model.tdsLiable) {
      this.isTDSMasterDisabled = false;
    } else {
      this.isTDSMasterDisabled = true;
      this.model.tdsMasterID = 0;
      this.model.tdsPercentage = 0;
      this.model.tdsSection = '';
      this.model.tdsLimit = 0;
    }
  }

  onTdsMasterChange(): void {
    this.model.tdsPercentage = 0;
    this.model.tdsSection = '';
    this.model.tdsLimit = 0;
    if (this.model.tdsMasterID > 0) {
      const tds = this.tdsMasters.find(t => t.id === this.model.tdsMasterID);
      if (tds) {
        this.model.tdsPercentage = tds.ratePercent + tds.surchargePercent + tds.secondaryAndHigherEducationCessPercent;
        this.model.tdsSection = tds.sectionCode;
        this.model.tdsLimit = tds.threshold;
      }
    }
  }

  onMultiAddressChange(): void {
    if (!this.model.isMultiAddress) {
      this.model.defaultBillAddressName = '';
      this.model.defaultShipAddressName = '';
    }
  }

  // ─── Address Modal ───
  openAddressListModal(): void { this.showAddressListModal = true; }
  closeAddressListModal(): void { this.showAddressListModal = false; }

  /** Add new address — matches Blazor AddRowForAddressInfo() */
  addNewAddress(): void {
    this.newAddress = emptySupplierAddress();
    this.newAddress.ledgerId = this.model.ledgerId;
    this.newAddress.ledgerName = this.model.ledgerName;
    this.newAddress.panNo = this.model.panNo;
    this.newAddress.addressType = 'Both';
    if (this.model.ledgerName) {
      this.newAddress.addressName = this.model.ledgerName;
    }
    // Assign rowId like Blazor
    let rowId = 1;
    if (this.addresses.length > 0) {
      rowId = Math.max(...this.addresses.map(a => a.rowId)) + 1;
    }
    this.newAddress.rowId = rowId;
    this.editingAddressIndex = -1;
    this.addressFilteredStates = [];
    this.showNewAddressModal = true;
  }

  /** Edit address — matches Blazor OnEdit() */
  editAddress(index: number): void {
    const original = this.addresses[index];
    this.newAddress = { ...original };
    this.editingAddressIndex = index;
    this.addressFilteredStates = this.allStates.filter(s => s.countryId === this.newAddress.countryId);
    this.showNewAddressModal = true;
  }

  /** Delete address — matches Blazor DeleteRowAddressInfo() — IMMEDIATE DB delete */
  deleteAddress(index: number): void {
    const addr = this.addresses[index];
    if (!addr || addr.id <= 0) {
      this.addresses.splice(index, 1);
      return;
    }
    this.supplierService.deleteSingleAddress(addr.id).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.notify.success('Address removed successfully');
          this.reloadAddresses();
        } else {
          this.notify.error('An error occurred');
        }
      },
      error: () => this.notify.error('An error occurred')
    });
  }

  closeNewAddressModal(): void {
    this.showNewAddressModal = false;
    this.newAddress = emptySupplierAddress();
    this.editingAddressIndex = -1;
  }

  onAddressCountryChange(): void {
    this.newAddress.stateId = 0;
    this.newAddress.state = '';
    this.addressFilteredStates = this.allStates.filter(s => s.countryId === this.newAddress.countryId);
    const c = this.countries.find(x => x.id === this.newAddress.countryId);
    this.newAddress.country = c?.countryName ?? '';
  }

  onAddressStateChange(): void {
    const s = this.allStates.find(x => x.id === this.newAddress.stateId);
    this.newAddress.state = s?.stateName ?? '';
  }

  onAddressTaxAreaChange(): void {
    const a = this.taxAreas.find(x => x.id === this.newAddress.taxAreaId);
    this.newAddress.taxArea = a?.taxArea ?? '';
  }

  /**
   * Save address — matches Blazor SaveNewAddressModal() + SaveSingleCustomerAddress()
   * IMMEDIATELY saves to DB via API, then reloads the list.
   */
  saveNewAddress(): void {
    if (!this.newAddress.addressName?.trim()) { this.notify.error('Address Name cannot be empty'); return; }
    // Check duplicate name (matching Blazor RowId-based check)
    const dup = this.addresses.find(a =>
      a.addressName.toLowerCase() === this.newAddress.addressName.toLowerCase() &&
      a.rowId !== this.newAddress.rowId
    );
    if (dup) { this.notify.error('Address Name already exists, please choose a different name'); return; }
    if (this.newAddress.countryId <= 0) { this.notify.error('Select Country'); return; }
    if (this.newAddress.stateId <= 0) { this.notify.error('Select State'); return; }
    if (!this.newAddress.city?.trim()) { this.notify.error('City cannot be empty'); return; }
    if (!this.newAddress.address?.trim()) { this.notify.error('Address cannot be empty'); return; }
    if (this.newAddress.taxAreaId <= 0) { this.notify.error('Select Tax Area'); return; }
    if (this.newAddress.zipCode > 0) {
      const zipLen = this.newAddress.zipCode.toString().length;
      if (zipLen < 6) { this.notify.error('ZipCode is too short'); return; }
      if (zipLen > 9) { this.notify.error('ZipCode is too long'); return; }
    }

    // Set ledger fields — matches Blazor SaveSingleCustomerAddress()
    this.newAddress.ledgerName = this.model.ledgerName;
    this.newAddress.ledgerId = this.model.ledgerId;
    this.newAddress.panNo = this.model.panNo;

    // Call API to save immediately — matches Blazor SaveSingleCustomerAddress()
    this.supplierService.saveSingleAddress(this.supplierId, this.newAddress)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.showNewAddressModal = false;
            this.newAddress = emptySupplierAddress();
            this.editingAddressIndex = -1;
            this.notify.success('Address saved successfully');
            this.reloadAddresses();
          } else {
            this.notify.error('An error occurred');
          }
        },
        error: () => this.notify.error('An error occurred')
      });
  }

  // ─── Contract Modal ───
  openContractListModal(): void { this.showContractListModal = true; }
  closeContractListModal(): void { this.showContractListModal = false; }

  /** Add new contract — matches Blazor AddRowForCustomerContract() */
  addNewContract(): void {
    this.newContract = emptySupplierContract();
    this.newContract.sourceId = this.model.ledgerId;
    this.newContract.sourceType = this.model.type || 'Supplier';
    this.newContract.minQty = 1;
    this.newContract.isActive = true;
    this.newContract.applicableFor = 'Both';
    this.newContract.effectiveDateFrom = toLocalDateString(new Date());
    this.editingContractIndex = -1;
    this.showNewContractModal = true;
  }

  /** Edit contract — matches Blazor OnEditContract() */
  editContract(index: number): void {
    this.newContract = { ...this.contracts[index] };
    // Ensure date is in YYYY-MM-DD format for input[type=date]
    if (this.newContract.effectiveDateFrom) {
      const d = new Date(this.newContract.effectiveDateFrom);
      if (!isNaN(d.getTime())) {
        this.newContract.effectiveDateFrom = toLocalDateString(d);
      }
    }
    this.editingContractIndex = index;
    this.showNewContractModal = true;
  }

  /** Delete contract — matches Blazor DeleteRowContractInfo() — IMMEDIATE DB delete */
  deleteContract(index: number): void {
    const contract = this.contracts[index];
    if (!contract || contract.contractId <= 0) {
      this.contracts.splice(index, 1);
      return;
    }
    this.supplierService.deleteSingleContract(contract.contractId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.notify.success('Removed successfully');
          this.reloadContracts();
        } else {
          this.notify.error('An error occurred');
        }
      },
      error: () => this.notify.error('An error occurred')
    });
  }

  closeNewContractModal(): void {
    this.showNewContractModal = false;
    this.newContract = emptySupplierContract();
    this.editingContractIndex = -1;
  }

  onContractWarehouseChange(): void {
    const w = this.warehouses.find(x => x.warehouseId === this.newContract.warehouseId);
    this.newContract.warehouseName = w?.name ?? '';
  }

  onContractProductChange(): void {
    const p = this.products.find(x => x.productId === this.newContract.productId);
    this.newContract.productName = p?.productName ?? '';
  }

  toggleContractActive(index: number): void {
    this.contracts[index].isActive = !this.contracts[index].isActive;
  }

  /**
   * Save contract — matches Blazor SaveNewContractModal() + SaveSingleContract()
   * IMMEDIATELY saves to DB via API, then reloads the list.
   */
  saveNewContract(): void {
    if (this.newContract.productId <= 0) { this.notify.error('Select Product'); return; }
    if (this.newContract.minQty <= 0) { this.notify.error('Min Qty must be greater than 0'); return; }
    if (this.newContract.discountPercent < 0) { this.notify.error('Discount Percent cannot be less than 0'); return; }
    if (this.newContract.discountPercent > 100) { this.notify.error('Discount Percent cannot be greater than 100'); return; }
    if (this.newContract.focQty < 0) { this.notify.error('FOC Qty cannot be less than 0'); return; }
    if (this.newContract.testerQty < 0) { this.notify.error('Tester Qty cannot be less than 0'); return; }
    if (this.newContract.deliveryLeadDays < 0) { this.notify.error('Lead Days cannot be less than 0'); return; }

    if (!this.newContract.applicableFor) {
      this.newContract.applicableFor = 'Both';
    }

    // Set source fields
    this.newContract.sourceId = this.model.ledgerId;
    this.newContract.sourceType = this.model.type || 'Supplier';

    // Call API to save immediately — matches Blazor SaveSingleContract()
    this.supplierService.saveSingleContract(this.supplierId, this.newContract)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.showNewContractModal = false;
            this.newContract = emptySupplierContract();
            this.editingContractIndex = -1;
            this.notify.success('Saved successfully');
            this.reloadContracts();
          } else {
            this.notify.error('An error occurred');
          }
        },
        error: () => this.notify.error('An error occurred')
      });
  }

  // ─── Save — matches Blazor SupplierEdit.razor Save() with ALL validations ───
  save(): void {
    if (!this.permissions.require('Supplier', 'edit')) return;
    if (this.model.tdsLiable) {
      if (this.model.tdsMasterID <= 0) { this.notify.error('Select TDS Name'); return; }
      if (!this.model.tdsSection?.trim()) { this.notify.error('TDS Section cannot be blank'); return; }
      if (this.model.tdsPercentage <= 0) { this.notify.error('TDS Percentage cannot be 0 or less'); return; }
      if (!this.model.panNo?.trim()) { this.notify.error('Pan No cannot be blank when TDS Liable is checked'); return; }
    }

    if (this.model.zipCode && this.model.zipCode > 0) {
      const zipLen = this.model.zipCode.toString().length;
      if (zipLen < 6) { this.notify.error('ZipCode is too short'); return; }
      if (zipLen > 9) { this.notify.error('ZipCode is too long'); return; }
    }

    if (!this.model.address?.trim()) { this.notify.error('Enter Address'); return; }
    if (this.model.countryId <= 0) { this.notify.error('Select Country'); return; }
    if (this.model.stateId <= 0) { this.notify.error('Select State'); return; }
    if (!this.model.city?.trim()) { this.notify.error('Enter City'); return; }
    if (!this.model.zipCode || this.model.zipCode <= 0) { this.notify.error('Enter ZipCode'); return; }

    if (this.model.isMultiAddress) {
      if (this.addresses.length === 0) { this.notify.error('Add at least one address'); return; }
      if (!this.model.defaultBillAddressName?.trim()) { this.notify.error('Choose Default Bill Address'); return; }
      if (!this.model.defaultShipAddressName?.trim()) { this.notify.error('Choose Default Ship Address'); return; }
    } else {
      if (this.addresses.length === 0) {
        const autoAddr = emptySupplierAddress();
        autoAddr.ledgerId = this.model.ledgerId;
        autoAddr.ledgerName = this.model.ledgerName;
        autoAddr.addressType = 'Both';
        if (this.model.ledgerName && this.model.city) {
          autoAddr.addressName = this.model.ledgerName + ' - ' + this.model.city;
        } else {
          autoAddr.addressName = this.model.ledgerName || this.model.city || '';
        }
        autoAddr.address = this.model.address;
        autoAddr.city = this.model.city;
        autoAddr.stateId = this.model.stateId;
        autoAddr.state = this.model.state;
        autoAddr.countryId = this.model.countryId;
        autoAddr.country = this.model.country;
        autoAddr.zipCode = this.model.zipCode ?? 0;
        autoAddr.contactPersonPhoneNo = this.model.phone;
        autoAddr.contactPersonEmail = this.model.email;
        autoAddr.taxAreaId = this.model.taxAreaId;
        autoAddr.taxArea = this.model.taxArea;
        autoAddr.taxRegNo = this.model.taxRegNo;
        autoAddr.panNo = this.model.panNo;
        this.addresses.push(autoAddr);
      }
      this.model.defaultBillAddressName = '';
      this.model.defaultShipAddressName = '';
    }

    // Validate mandatory attributes
    for (const attr of this.allAttributes) {
      if (attr.isMandatory) {
        const val = attr.attributeType === 'Date' ? (attr.defaultDateValue || attr.defaultValue) : (attr.defaultValue ?? '');
        if (!val || val.toString().trim() === '') {
          this.notify.error(`${attr.attributeName} is mandatory`);
          return;
        }
      }
    }

    this.isSaving = true;
    this.supplierService.update(this.model).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success) {
          // Save attribute data
          this.saveAttributeData();
          // Save addresses batch with isUpdate=true — matches Blazor SaveCustomerAddress(model, list, true)
          this.supplierService.saveAddresses(this.model.ledgerId, this.addresses, true)
            .pipe(takeUntil(this.destroy$)).subscribe({
              next: () => {
                this.notify.success('Updated successfully');
                this.router.navigate(['/app/supplier']);
              },
              error: () => {
                this.notify.success('Updated successfully');
                this.router.navigate(['/app/supplier']);
              }
            });
          // NOTE: Blazor Edit does NOT call SaveContractsAsync in main Save.
          // Contracts are already saved individually via SaveSingleContract.
        } else {
          this.notify.error(res.message ?? 'Failed to update');
        }
        this.isSaving = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isSaving = false;
        this.notify.error(err?.error?.message ?? 'Failed to update supplier');
        this.cdr.markForCheck();
      }
    });
  }
}
