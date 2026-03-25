/**
 * Supplier Models — matches Blazor AccountLedger + AccountLedgerView + related models.
 * Used by supplier-add, supplier-edit, and supplier-list components.
 */

export interface SupplierListItem {
  ledgerId: number;
  ledgerCode: string;
  ledgerName: string;
  email: string;
  phone: string;
  address: string;
  balance: string;
}

export interface SupplierForm {
  ledgerId: number;
  accountGroupId: number;
  ledgerName: string;
  ledgerCode: string;
  address: string;
  taxNo: string;
  email: string;
  phone: string;
  countryId: number;
  country: string;
  stateId: number;
  state: string;
  city: string;
  zipCode: number | null;
  currencyId: number;
  referenceNo1: string;
  referenceNo2: string;
  isMSME: boolean;
  // Credit Info
  creditPeriod: number;
  creditLimit: number;
  openingBalance: number;
  openingDate: string;
  crOrDr: string;
  // Tax Info
  panNo: string;
  taxRegType: string;
  taxAreaId: number;
  taxArea: string;
  taxRegNo: string;
  // TDS Info
  tdsLiable: boolean;
  tdsMasterID: number;
  tdsPercentage: number;
  tdsSection: string;
  tdsLimit: number;
  // Multi Address
  isMultiAddress: boolean;
  defaultShipAddressName: string;
  defaultBillAddressName: string;
  // Bank Details
  shippingAddress: string;
  bankName: string;
  branchName: string;
  bankIFSCCode: string;
  accountName: string;
  accountNo: string;
  tenantId: string;
  // Type
  type: string;
}

export interface SupplierAddress {
  id: number;
  ledgerId: number;
  ledgerName: string;
  addressType: string;
  addressName: string;
  address: string;
  city: string;
  stateId: number;
  state: string;
  countryId: number;
  country: string;
  zipCode: number;
  contactPersonName: string;
  contactPersonPhoneNo: string;
  contactPersonEmail: string;
  taxAreaId: number;
  taxArea: string;
  taxRegNo: string;
  panNo: string;
  rowId: number;
}

export interface SupplierContract {
  contractId: number;
  sourceId: number;
  sourceType: string;
  warehouseId: number;
  warehouseName: string;
  productId: number;
  productName: string;
  minQty: number;
  focQty: number;
  testerQty: number;
  price: number;
  discountPercent: number;
  effectiveDateFrom: string;
  applicableFor: string;
  isFavorite: boolean;
  favoriteQty: number;
  isActive: boolean;
  partyItemNo: string;
  partyItemName: string;
  deliveryLeadDays: number;
  remarks: string;
  partySkuDetail: string;
  rowId: number;
  addedBy: string;
}

export interface CountryOption { id: number; countryName: string; }
export interface StateOption { id: number; stateName: string; stateCode: string; countryId: number; }
export interface TaxAreaOption { id: number; taxArea: string; }
export interface TdsMasterOption { id: number; name: string; ratePercent: number; surchargePercent: number; secondaryAndHigherEducationCessPercent: number; sectionCode: string; threshold: number; }
export interface CurrencyOption { currencyId: number; currencyName: string; currencySymbol: string; }
export interface WarehouseOption { warehouseId: number; name: string; }
export interface ProductOption { productId: number; productName: string; }

export interface SupplierFormLookups {
  countries: CountryOption[];
  states: StateOption[];
  taxAreas: TaxAreaOption[];
  tdsMasters: TdsMasterOption[];
  currencies: CurrencyOption[];
  warehouses: WarehouseOption[];
  products: ProductOption[];
  dateFormat: string;
}

export function emptySupplierForm(): SupplierForm {
  return {
    ledgerId: 0,
    accountGroupId: 0,
    ledgerName: '',
    ledgerCode: '',
    address: '',
    taxNo: '',
    email: '',
    phone: '',
    countryId: 0,
    country: '',
    stateId: 0,
    state: '',
    city: '',
    zipCode: null,
    currencyId: 0,
    referenceNo1: '',
    referenceNo2: '',
    isMSME: false,
    creditPeriod: 0,
    creditLimit: 0,
    openingBalance: 0,
    openingDate: toLocalDateString(new Date()),
    crOrDr: 'Dr',
    panNo: '',
    taxRegType: '',
    taxAreaId: 0,
    taxArea: '',
    taxRegNo: '',
    tdsLiable: false,
    tdsMasterID: 0,
    tdsPercentage: 0,
    tdsSection: '',
    tdsLimit: 0,
    isMultiAddress: false,
    defaultShipAddressName: '',
    defaultBillAddressName: '',
    shippingAddress: '',
    bankName: '',
    branchName: '',
    bankIFSCCode: '',
    accountName: '',
    accountNo: '',
    tenantId: '',
    type: 'Supplier'
  };
}

export function emptySupplierAddress(): SupplierAddress {
  return {
    id: 0, ledgerId: 0, ledgerName: '', addressType: 'Both', addressName: '',
    address: '', city: '', stateId: 0, state: '', countryId: 0, country: '',
    zipCode: 0, contactPersonName: '', contactPersonPhoneNo: '', contactPersonEmail: '',
    taxAreaId: 0, taxArea: '', taxRegNo: '', panNo: '', rowId: 0
  };
}

export function toLocalDateString(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function emptySupplierContract(): SupplierContract {
  return {
    contractId: 0, sourceId: 0, sourceType: 'Supplier', warehouseId: 0, warehouseName: '',
    productId: 0, productName: '', minQty: 0, focQty: 0, testerQty: 0,
    price: 0, discountPercent: 0, effectiveDateFrom: toLocalDateString(new Date()),
    applicableFor: 'Both', isFavorite: false, favoriteQty: 0, isActive: true,
    partyItemNo: '', partyItemName: '', deliveryLeadDays: 0, remarks: '',
    partySkuDetail: '', rowId: 0, addedBy: ''
  };
}
