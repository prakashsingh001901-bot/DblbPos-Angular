/**
 * Master Data Models
 */

export interface Company {
  companyId: number;
  companyName: string;
  address: string;
  phoneNo?: string;
  mobileNo?: string;
  email: string;
  website?: string;
  currencyId: number;
  rCurrencyId: number;
  financialYearId: number;
  noofDecimal: number;
  warehouseId: number;
  ledgerId: number;
  packageId: number;
  membershipType?: string;
  status?: string;
  businessTypeId: number;
  dateFormat?: string;
  termsCondition?: string;
  isRound: boolean;
  gst?: string;
  pan?: string;
  lut?: string;
  iec?: string;
  logo?: string;
  isDefault: boolean;
  startDate?: string;
  validDate?: string;
  tenantId?: string;
  addedDate?: string;
  modifyDate?: string;
  defaultTaxId: number;
  defaultCashLedgerId: number;
  dutiesTaxes: number;
  advancePaymentAccount: number;
  salaryAccount: number;
  salesAccount: number;
  purchaseAccount: number;
  taxAreaId: number;
  taxAreaName?: string;
  taxRegNo?: string;
  referenceNo1?: string;
  referenceNo2?: string;
  isPriceInclusiveTax: boolean;
  firmName?: string;
  isAdvanceTax: boolean;
  approvalWorkflow: boolean;
  assignAutoSkuNo: boolean;
  tdsLedgerId: number;
  tcsLedgerId: number;
  taxChargeLedgerId: number;
  tdsChargeLedgerId: number;
  tcsChargeLedgerId: number;
  enablePurchaseBillShipAddress: boolean;
  enableSalesBillShipAddress: boolean;
  salesTaxCalculation?: string;
  purchaseTaxCalculation?: string;
  firstCopyName?: string;
  secondCopyName?: string;
  thirdCopyName?: string;
  defaultBankAccountLedgerId: number;
  isWarehouseMethodRequired: boolean;
  isPurchaseTolerance: boolean;
  isContractApplicable: boolean;
  enableFinancialProductPosting: boolean;
  filterDateRange: number;
  enableAttendance: boolean;
  missedAttendanceDateRange: number;
  enableUserActiveNotification: boolean;
  notificationInterval: number;
  popupTimeFrame: number;
  popupMessage?: string;
  companyGuid?: string;
}

export interface TaxAreaMaster {
  id: number;
  taxArea: string;
  taxRegNo?: string;
  referenceNo1?: string;
  referenceNo2?: string;
}

export interface PrivilegePageMaster {
  id: number;
  formName: string;
  settingType: string;
  url: string;
  isMultiCompanySetup: boolean;
  displayName?: string;
  tableName?: string;
  tableCondition?: string;
  duplicateCheckColumns?: string;
  sNo: number;
  isSelect: boolean;
}

export interface Warehouse {
  warehouseId: number;
  warehouseName: string;
  warehouseCode: string;
  description?: string;
  addressLine1?: string;
  addressLine2?: string;
  city?: string;
  state?: string;
  country?: string;
  zipCode?: string;
  contactPerson?: string;
  phoneNo?: string;
  email?: string;
  isActive: boolean;
  createdDate?: Date;
  createdBy?: string;
}

export interface CustomerSupplier {
  ledgerId: number;
  ledgerName: string;
  ledgerType: 'Customer' | 'Supplier' | 'Both';
  accountGroupId: number;
  accountGroupName?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  pinCode?: string;
  phoneNo?: string;
  email?: string;
  contactPerson?: string;
  creditDays?: number;
  creditLimit?: number;
  gstNo?: string;
  panNo?: string;
  isActive: boolean;
  createdDate?: Date;
  createdBy?: string;
}

export interface AccountLedger {
  ledgerId: number;
  ledgerName: string;
  accountGroupId: number;
  accountGroupName?: string;
  description?: string;
  openingBalance?: number;
  balanceType?: string;
  isActive: boolean;
}

export interface AccountGroup {
  accountGroupId: number;
  accountGroupName: string;
  accountNature?: string;
  parentAccountId?: number;
  description?: string;
  isActive: boolean;
}

export interface Warehouse {
  warehouseId: number;
  warehouseName: string;
  warehouseCode: string;
  description?: string;
  location?: string;
  isActive: boolean;
  createdDate?: Date;
  createdBy?: string;
}

export interface FinancialYear {
  financialYearId: number;
  financialYearName: string;
  financialYearCode: string;
  startDate: Date;
  endDate: Date;
  isActive: boolean;
  isClosed: boolean;
  createdDate?: Date;
  createdBy?: string;
}

export interface Tax {
  taxId: number;
  taxName: string;
  taxCode: string;
  taxPercent: number;
  accountCode?: string;
  description?: string;
  isActive: boolean;
  createdDate?: Date;
  createdBy?: string;
}

export interface Currency {
  currencyId: number;
  currencyCode: string;
  currencyName: string;
  symbol: string;
  exchangeRate: number;
  description?: string;
  isActive: boolean;
}

export interface InvoiceSetting {
  settingId: number;
  invoiceType: string;
  invoicePrefix: string;
  nextNumber: number;
  invoiceFormat?: string;
  description?: string;
  isActive: boolean;
}

export interface CommonMaster {
  masterId: number;
  masterType: string;
  masterName: string;
  masterValue?: string;
  description?: string;
  isActive: boolean;
  sequence?: number;
}
