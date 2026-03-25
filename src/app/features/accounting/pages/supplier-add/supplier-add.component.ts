import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SupplierService } from '../../services/supplier.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';
import {
  SupplierForm, SupplierAddress, SupplierContract, SupplierFormLookups,
  CountryOption, StateOption, TaxAreaOption, TdsMasterOption, CurrencyOption,
  WarehouseOption, ProductOption,
  emptySupplierForm, emptySupplierAddress, emptySupplierContract
} from '@core/models/supplier.models';

/**
 * Supplier Add — matches Blazor SupplierAdd.razor
 * Sections: Basic Information, Credit Info, Tax Information, TDS Information, Multi Address Details
 * Modals: Address List, New Address, Contract List, New Contract
 * All validations ported from Blazor Save() method.
 */
@Component({
  selector: 'app-supplier-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './supplier-add.component.html',
  styleUrls: ['./supplier-add.component.scss']
})
export class SupplierAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  model: SupplierForm = emptySupplierForm();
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
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.loadFormData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormData(): void {
    this.isLoading = true;

    // Load serial number
    this.supplierService.getSerialNo().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success) this.model.ledgerCode = res.data;
        this.cdr.markForCheck();
      }
    });

    // Load lookups
    this.supplierService.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          const d = res.data;
          this.countries = d.countries ?? [];
          this.allStates = d.states ?? [];
          this.taxAreas = d.taxAreas ?? [];
          this.tdsMasters = d.tdsMasters ?? [];
          this.currencies = d.currencies ?? [];
          this.warehouses = d.warehouses ?? [];
          this.products = d.products ?? [];
        }
        this.isLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.isLoading = false;
        this.notify.error('Failed to load form data');
        this.cdr.markForCheck();
      }
    });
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

  // ─── Tax Area ───
  onTaxAreaChange(): void {
    const area = this.taxAreas.find(a => a.id === this.model.taxAreaId);
    this.model.taxArea = area?.taxArea ?? '';
  }

  // ─── TDS ───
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

  // ─── Multi Address toggle ───
  onMultiAddressChange(): void {
    if (!this.model.isMultiAddress) {
      this.model.defaultBillAddressName = '';
      this.model.defaultShipAddressName = '';
    }
  }

  // ─── Address Modal ───
  openAddressListModal(): void { this.showAddressListModal = true; }
  closeAddressListModal(): void { this.showAddressListModal = false; }

  addNewAddress(): void {
    this.newAddress = emptySupplierAddress();
    this.editingAddressIndex = -1;
    this.addressFilteredStates = [];
    this.showNewAddressModal = true;
  }

  editAddress(index: number): void {
    this.newAddress = { ...this.addresses[index] };
    this.editingAddressIndex = index;
    this.addressFilteredStates = this.allStates.filter(s => s.countryId === this.newAddress.countryId);
    this.showNewAddressModal = true;
  }

  deleteAddress(index: number): void {
    this.addresses.splice(index, 1);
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

  saveNewAddress(): void {
    if (!this.newAddress.addressName?.trim()) { this.notify.error('Address Name cannot be empty'); return; }
    // Check duplicate name
    const dup = this.addresses.find((a, i) => a.addressName.toLowerCase() === this.newAddress.addressName.toLowerCase() && i !== this.editingAddressIndex);
    if (dup) { this.notify.error('Address Name already exists'); return; }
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

    if (this.editingAddressIndex >= 0) {
      this.addresses[this.editingAddressIndex] = { ...this.newAddress };
    } else {
      this.addresses.push({ ...this.newAddress });
    }
    this.closeNewAddressModal();
  }

  // ─── Contract Modal ───
  openContractListModal(): void { this.showContractListModal = true; }
  closeContractListModal(): void { this.showContractListModal = false; }

  addNewContract(): void {
    this.newContract = emptySupplierContract();
    this.editingContractIndex = -1;
    this.showNewContractModal = true;
  }

  editContract(index: number): void {
    this.newContract = { ...this.contracts[index] };
    this.editingContractIndex = index;
    this.showNewContractModal = true;
  }

  deleteContract(index: number): void {
    this.contracts.splice(index, 1);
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

  saveNewContract(): void {
    if (this.editingContractIndex >= 0) {
      this.contracts[this.editingContractIndex] = { ...this.newContract };
    } else {
      this.contracts.push({ ...this.newContract });
    }
    this.closeNewContractModal();
  }

  // ─── Save — matches Blazor SupplierAdd.razor Save() with ALL validations ───
  save(): void {
    if (!this.permissions.require('Supplier', 'add')) return;
    // TDS validations
    if (this.model.tdsLiable) {
      if (this.model.tdsMasterID <= 0) { this.notify.error('Select TDS Name'); return; }
      if (!this.model.tdsSection?.trim()) { this.notify.error('TDS Section cannot be blank'); return; }
      if (this.model.tdsPercentage <= 0) { this.notify.error('TDS Percentage cannot be 0 or less'); return; }
      if (!this.model.panNo?.trim()) { this.notify.error('Pan No cannot be blank when TDS Liable is checked'); return; }
    }

    // ZipCode validations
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

    // Multi address validations
    if (this.model.isMultiAddress) {
      if (this.addresses.length === 0) { this.notify.error('Add at least one address'); return; }
      if (!this.model.defaultBillAddressName?.trim()) { this.notify.error('Choose Default Bill Address'); return; }
      if (!this.model.defaultShipAddressName?.trim()) { this.notify.error('Choose Default Ship Address'); return; }
    } else {
      // Auto-create default address if none exists (matches Blazor logic)
      if (this.addresses.length === 0) {
        const autoAddr = emptySupplierAddress();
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

    this.isSaving = true;
    this.supplierService.save(this.model).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data?.ledgerId > 0) {
          const ledgerId = res.data.ledgerId;

          // Save addresses
          this.supplierService.saveAddresses(ledgerId, this.addresses, false).pipe(takeUntil(this.destroy$)).subscribe();

          // Save contracts
          if (this.contracts.length > 0) {
            this.supplierService.saveContracts(ledgerId, this.contracts).pipe(takeUntil(this.destroy$)).subscribe();
          }

          this.notify.success('Saved successfully');
          this.router.navigate(['/app/supplier']);
        } else {
          this.notify.error(res.message ?? 'Failed to save');
        }
        this.isSaving = false;
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.isSaving = false;
        this.notify.error(err?.error?.message ?? 'Failed to save supplier');
        this.cdr.markForCheck();
      }
    });
  }
}
