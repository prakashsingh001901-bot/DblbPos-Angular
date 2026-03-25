/**
 * Sales Invoice Models
 */

export interface SalesMaster {
  salesMasterId?: number;
  serialNo?: string;
  salesType?: string;
  transDate?: Date;
  salesDate?: Date;
  ledgerId?: number;
  ledgerName?: string;
  partyRef?: string;
  narration?: string;
  warehouseId?: number;
  warehouseName?: string;
  byLocationId?: number;
  toLocationId?: number;
  referenceNo?: string;
  referenceDate?: Date;
  totalQty?: number;
  netTotal?: number;
  grossTotal?: number;
  discountAmount?: number;
  taxAmount?: number;
  roundOff?: number;
  status?: string;
  approvalStatus?: string;
  isApproved?: boolean;
  approvedBy?: string;
  approvedDate?: Date;
  createdBy?: string;
  createdDate?: Date;
  modifiedBy?: string;
  modifiedDate?: Date;
  isActive?: boolean;
  remarks?: string;
  tenantId?: string;
  companyId?: number;
  financialYearId?: number;
  orderNo?: string;
  isReconciliation?: boolean;
}

export interface SalesMasterView {
  salesMasterId: number;
  serialNo: string;
  salesType: string;
  transDate: Date;
  ledgerName: string;
  ledgerId: number;
  narration: string;
  warehouseName: string;
  totalQty: number;
  netTotal: number;
  grossTotal: number;
  taxAmount: number;
  status: string;
  approvalStatus: string;
  isApproved: boolean;
  approvedDate?: Date;
  createdDate: Date;
  createdBy: string;
}

export interface SalesDetails {
  salesDetailsId?: number;
  salesMasterId?: number;
  itemId?: number;
  itemCode?: string;
  itemName?: string;
  itemDescription?: string;
  uomId?: number;
  uomName?: string;
  quantity?: number;
  rate?: number;
  discount?: number;
  amount?: number;
  taxCode?: string;
  taxAmount?: number;
  netAmount?: number;
  batchNo?: string;
  serialNo?: string;
  binId?: number;
  binName?: string;
  warehouseId?: number;
  locationId?: number;
  isActive?: boolean;
  createdBy?: string;
  createdDate?: Date;
}

export interface ProductView {
  itemId: number;
  itemCode: string;
  itemName: string;
  categoryName: string;
  uomName: string;
  quantity: number;
  rate: number;
  discount: number;
  taxAmount: number;
  amount: number;
  batchNo?: string;
  expiryDate?: Date;
  serialNo?: string;
  warehouseId: number;
  warehouseName: string;
  binId?: number;
  binName?: string;
  attributes?: AttributeValue[];
}

export interface AttributeValue {
  attributeId: number;
  attributeName: string;
  dimensionName: string;
  dimensionValue: string;
}

export interface SalesPaymentDetails {
  paymentId: number;
  salesMasterId: number;
  paymentDate: Date;
  paymentMethod: string;
  paymentAmount: number;
  referenceNo: string;
  status: string;
}
