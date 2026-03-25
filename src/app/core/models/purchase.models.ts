/**
 * Purchase Invoice Models — matches Blazor PurchaseMaster / PurchaseDetails entities.
 *
 * Row calculation and totals logic is centralised in
 * @shared/utils/invoice-calculations.ts for reuse across
 * Purchase Invoice, Purchase Order, Purchase Quotation, Sales, Assembly, etc.
 */

import {
  LineItemBase,
  TotalsResult,
  TdsInfo,
  AdvanceTaxLedger,
  calculateRowAmounts as _calcRow,
  calculateTotals as _calcTotals,
  calculateAdvanceTaxSummary as _calcAdvTax,
  emptyLineItem as _emptyLine,
  round,
} from '@shared/utils/invoice-calculations';

// Re-export centralised helpers so existing consumers don't break
export {
  LineItemBase,
  TotalsResult,
  TdsInfo,
  AdvanceTaxLedger,
  round,
};
export const calculateRowAmounts = _calcRow;
export const calculatePurchaseTotals = _calcTotals;
export const calculateAdvanceTaxSummary = _calcAdvTax;
export const emptyLineItem = _emptyLine;

// Alias for backwards compat
export type PurchaseLineItem = LineItemBase;

export interface PurchaseInvoiceView {
  purchaseMasterId: number;
  voucherNo: string;
  transDate: string;
  date: string;
  dueDate: string;
  ledgerName: string;
  ledgerId: number;
  narration: string;
  warehouseName: string;
  warehouseId: number;
  totalQty: number;
  totalAmount: number;
  netAmounts: number;
  grandTotal: number;
  totalTax: number;
  roundOff: number;
  disPer: number;
  status: string;
  paymentStatus: string;
  vendorInvoiceNo: string;
  reference: string;
}

export interface PurchaseFormLookups {
  suppliers: SupplierLookup[];
  taxes: TaxLookup[];
  warehouses: WarehouseLookup[];
  units: UnitLookup[];
  batches: BatchLookup[];
  products: ProductLookup[];
  salePurchPersons: SalePurchPerson[];
  tdsMasters: TdsMasterLookup[];
  currencies: CurrencyLookup[];
  company: CompanyInfo;
  generalSetting: GeneralSettingInfo;
  invoiceSetting: InvoiceSettingInfo | null;
}

export interface SupplierLookup {
  ledgerId: number;
  ledgerName: string;
  balance: number;
  creditDays: number;
  tdsLiable: boolean;
  tdsMasterID: number;
  isMultiAddress: boolean;
  defaultBillAddressName: string;
  defaultShipAddressName: string;
}

export interface TaxLookup {
  taxId: number;
  taxName: string;
  rate: number;
}

export interface WarehouseLookup {
  warehouseId: number;
  name: string;
  isAdvanceTax: boolean;
  enableTesterQty: boolean;
  enableFOCQty: boolean;
  enableSalesBillShipAddress: boolean;
  enablePurchaseBillShipAddress: boolean;
  defaultPurchasePersonId: number;
  enableFinancialProductPosting: boolean;
  warehouseMethod: string;
  defaultCashLedgerId: number;
  dutiesTaxes: number;
  advancePaymentAccount: number;
  salaryAccount: number;
  salesAccount: number;
  purchaseAccount: number;
  roundOffLedgerId: number;
  tdsLedgerId: number;
  enablePurchaseDimension: boolean;
  purchaseDimensionCategoryNameId: number;
}

export interface UnitLookup {
  unitId: number;
  unitName: string;
  noOfDecimalplaces: number;
}

export interface BatchLookup {
  batchId: number;
  batchNo: string;
  productId: number;
  purchaseRate: number;
  salesRate: number;
  mrp: number;
  expiryDate: string;
  totalQuantity: number;
  isDefault: boolean;
}

export interface ProductLookup {
  productId: number;
  productName: string;
  skuNo: string;
  purchaseRate: number;
  salesRate: number;
  taxId: number;
  unitId: number;
  unitName: string;
  currentStock: number;
  type: string;
  nonInventory: boolean;
  isBatch: boolean;
  baseUnitId: number;
}

export interface SalePurchPerson {
  id: number;
  name: string;
}

export interface TdsMasterLookup {
  tdsMasterId: number;
  name: string;
  ratePercent: number;
  surchargePercent: number;
  secondaryAndHigherEducationCessPercent: number;
}

export interface CurrencyLookup {
  currencyId: number;
  currencyName: string;
  currencySymbol: string;
  exchangeRate: number;
}

export interface CompanyInfo {
  companyId: number;
  companyName: string;
  warehouseId: number;
  currencyId: number;
  currencySymbol: string;
  dateFormat: string;
  financialYearId: number;
  rCurrencyId: number;
  defaultTaxId: number;
  noofDecimal: number;
}

export interface GeneralSettingInfo {
  showBatch: string;
  batchDate: string;
}

export interface InvoiceSettingInfo {
  voucherTypeId: number;
  prefix: string;
  suffix: string;
}

export interface OrderBatchDetail {
  batchRowId: number;
  productId: number;
  productName: string;
  batchId: number;
  batchNo: string;
  expiryDate: string;
  totalQuantity: number;
  poQuantity: number;
  quantity: number;
  isDefault: boolean;
  rowId: number;
  focQty: number;
  testerQty: number;
  poFocQuantity: number;
  poTesterQuantity: number;
  // Edit-specific fields — preserved from DB for update operations
  detailId?: number;
  masterId?: number;
  orderBatchDetailsID?: number;
  createdBy?: string;
  createdDate?: string;
  applicableFor?: string;
  status?: string;
  voucherNo?: string;
  voucherTypeId?: number;
}

export interface SupplierAddress {
  id: number;
  addressName: string;
  addressType: string;
  address: string;
  country: string;
  state: string;
  city: string;
  zipCode: string;
  contactPersonName: string;
  contactPersonPhoneNo: string;
  contactPersonEmail: string;
  taxArea: string;
  taxRegNo: string;
}

/** Product barcode info — matches Blazor ProductBarcode entity joined with BatchView */
export interface ProductBarcodeInfo {
  productId: number;
  barcodeNo: string;
  expiryDate: string;
  quantity: number;
  defaultBarcode: boolean;
  batchId: number;
  batchNo: string;
}

/** ASN lookup — matches Blazor PurchaseOrderMasterASN for ASN No dropdown */
export interface PurchaseAsnLookup {
  purchaseAsnId: number;
  voucherNo: string;
}

/** Posted GRN lookup — matches Blazor PostedGRN for GRN No dropdown */
export interface PostedGrnLookup {
  id: number;
  grnNo: string;
}

/** Dimension category — matches Blazor AttributeCategoryDetails */
export interface DimensionCategoryLookup {
  attributeCategoryNameID: number;
  attributeCategoryName: string;
}

/** Attribute master detail — matches Blazor AttributeMasterDetails for Header/Footer attributes */
export interface AttributeMasterDetail {
  attributeMasterDetailsId: number;
  attributeID: number;
  attributeName: string;
  attributeType: string;   // 'Dropdown' | 'Text' | 'Number' | 'Date' | 'Boolean'
  printArea: string;       // 'Header' | 'Footer'
  isMandatory: boolean;
  isFixedValue: boolean;
  sequenceNo: number;
  defaultValue: string;
  defaultDateValue: string;
  defaultBoolValue: boolean;
  attributeValuesList: { value: string; attributeValueID?: number }[];
}

/** Single dimension detail row — matches Blazor AttributeDimensionDetails */
export interface DimensionDetail {
  attributeName: string;
  attributeType: string;
  defaultValue: string;
  attributeMasterId: number;
  dimensionId: number;
  attributeCategoryNameId: number;
  attributeValuesList?: { value: string; attributeValueID?: number }[];
}

/** Dimension row view — matches Blazor AttributeDimensionRowView */
export interface DimensionRowView {
  dimensionId: number;
  dimensionDetails: DimensionDetail[];
}
