/**
 * Product Models
 */

export interface Product {
  productId?: number;
  itemId?: number;
  itemCode: string;
  itemName: string;
  description?: string;
  categoryId: number;
  categoryName?: string;
  brandId?: number;
  brandName?: string;
  unitId: number;
  unitName?: string;
  taxCode?: string;
  taxPercent?: number;
  purchasePrice?: number;
  salePrice?: number;
  costPrice?: number;
  reorderLevel?: number;
  reorderQty?: number;
  minimumQty?: number;
  maximumQty?: number;
  isActive: boolean;
  createdDate?: Date;
  createdBy?: string;
  modifiedDate?: Date;
  modifiedBy?: string;
  warehouseMapping?: ProductWarehouseMapping[];
  attributes?: ProductAttribute[];
}

export interface ProductWarehouseMapping {
  mappingId?: number;
  productId: number;
  warehouseId: number;
  warehouseName?: string;
  quantity?: number;
  reorderLevel?: number;
  reorderQty?: number;
  binId?: number;
  binName?: string;
  locationId?: number;
  isActive: boolean;
}

export interface ProductAttribute {
  attributeId: number;
  attributeName: string;
  categoryId?: number;
  dimensionId: number;
  dimensionName: string;
  dimensionValue: string;
  isRequired?: boolean;
}

export interface ProductView {
  itemId: number;
  itemCode: string;
  itemName: string;
  categoryName: string;
  uomName: string;
  quantity?: number;
  rate?: number;
  discount?: number;
  taxAmount?: number;
  amount?: number;
  batchNo?: string;
  expiryDate?: Date;
  serialNo?: string;
  warehouseId?: number;
  warehouseName?: string;
  binId?: number;
  binName?: string;
}

export interface Category {
  categoryId: number;
  categoryName: string;
  description?: string;
  parentCategoryId?: number;
  isActive: boolean;
  createdDate?: Date;
  createdBy?: string;
}

export interface Unit {
  unitId: number;
  unitName: string;
  unitCode: string;
  description?: string;
  isActive: boolean;
}

export interface Brand {
  brandId: number;
  brandName: string;
  description?: string;
  isActive: boolean;
  createdDate?: Date;
  createdBy?: string;
}

export interface Batch {
  batchId: number;
  productId: number;
  productName?: string;
  batchNo: string;
  manufacturingDate?: Date;
  expiryDate?: Date;
  quantity: number;
  purchasePrice: number;
  salePrice: number;
  cost: number;
  warehouseId: number;
  binId?: number;
  isActive: boolean;
  createdDate?: Date;
  createdBy?: string;
}

export interface ProductStock {
  productId: number;
  productName: string;
  warehouseId: number;
  warehouseName: string;
  totalQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  damageQuantity?: number;
  expiryDate?: Date;
  costValue: number;
}
