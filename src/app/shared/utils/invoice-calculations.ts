/**
 * Centralised Invoice Calculation Utilities
 * ─────────────────────────────────────────
 * Reusable across Purchase Invoice, Purchase Order, Purchase Quotation,
 * Sales Invoice, Assembly, etc.
 *
 * Ported from Blazor ProductView.CalculateRowAmounts / PurchaseMaster.CalculatePurchase
 */

// ═══════════════════════════════════════════════════════════
// Interfaces — shared across all transaction modules
// ═══════════════════════════════════════════════════════════

export interface LineItemBase {
  id: number;
  productId: number;
  productName: string;
  qty: number;
  testerQty: number;
  focQty: number;
  unitId: number;
  unitName: string;
  baseUnitId: number;
  purchaseRate: number;
  purchaseRateOriginal: number;
  discount: number;
  discountAmount: number;
  flatDiscount: number;
  taxId: number;
  taxRate: number;
  taxAmount: number;
  grossAmount: number;
  netAmount: number;
  netAmountForTds: number;
  amount: number;
  totalAmount: number;
  batchId: number;
  batchNo: string;
  purchaseOrderDetailsId: number;
  purchaseDetailsId: number;
  tdsPercent: number;
  tdsAmount: number;
  tdsCessPercent: number;
  tdsCessAmount: number;
  tdsSurchargePercent: number;
  tdsSurchargeAmount: number;
  purchaseAccountLedgerId: number;
  unitConversion: number;
  noOfDecimalplaces: number;
  taxCalculateMasterHeaderId: number;
  taxCalculateMasterHeaderDetails: any;
  advancePaymentRatio: number;
}

export interface TotalsResult {
  totalAmount: number;
  netAmounts: number;
  totalTax: number;
  totalTdsAmount: number;
  grandTotal: number;
  roundOff: number;
}

export interface TdsInfo {
  tdsPercent: number;
  tdsCessPercent: number;
  tdsSurchargePercent: number;
}

export interface AdvanceTaxLedger {
  advanceTaxLedgerID: number;
  taxType: string;
  taxComponent: string;
  taxPercent: number;
  taxAmount: number;
  taxDutiesLedgerId: number;
}

// ═══════════════════════════════════════════════════════════
// Row-level calculation
// Matches Blazor ProductView.CalculateRowAmounts(company)
// ═══════════════════════════════════════════════════════════

export function calculateRowAmounts(item: LineItemBase, decimalPlaces: number = 2): void {
  if (item.productId <= 0) {
    item.qty = 0;
    item.discountAmount = 0;
    item.grossAmount = 0;
    item.taxAmount = 0;
    item.netAmount = 0;
    item.netAmountForTds = 0;
    item.amount = 0;
    item.tdsAmount = 0;
    item.tdsCessAmount = 0;
    item.tdsSurchargeAmount = 0;
    return;
  }

  // Clamp negatives — matches Blazor CalculateRowAmounts
  if ((item.advancePaymentRatio ?? 1) < 0) item.advancePaymentRatio = 1;
  if ((item.qty || 0) <= 0) item.qty = 0;
  if ((item.purchaseRate || 0) <= 0) item.purchaseRate = 0;
  if ((item.discount || 0) <= 0) item.discount = 0;
  if ((item.flatDiscount || 0) <= 0) item.flatDiscount = 0;
  if ((item.tdsPercent || 0) <= 0) item.tdsPercent = 0;
  if ((item.tdsCessPercent || 0) <= 0) item.tdsCessPercent = 0;
  if ((item.tdsSurchargePercent || 0) <= 0) item.tdsSurchargePercent = 0;

  const rate = round(item.purchaseRate || 0, decimalPlaces);

  // Blazor: discountedRate = rate - rate * discount / 100
  //         discountedRateRow = rate - rate * discount / 100 (before flat discount)
  //         discountedRate -= discountedRate * flatDiscount / 100
  const discountedRateRow = rate - rate * (item.discount || 0) / 100;
  let discountedRate = discountedRateRow;
  discountedRate -= discountedRate * (item.flatDiscount || 0) / 100;

  // Blazor: grossAmount = discountedRate * qty (only qty, not tester/foc)
  item.grossAmount = round(discountedRate * (item.qty || 0), decimalPlaces);
  item.taxAmount = round(item.grossAmount * ((item.taxRate || 0) / 100), decimalPlaces);
  item.discountAmount = round((rate - discountedRate) * (item.qty || 0), decimalPlaces);
  item.netAmount = round(item.grossAmount, decimalPlaces);
  item.amount = round(discountedRateRow * (item.qty || 0), decimalPlaces);

  // Advance payment ratio — for TDS on advance payment
  const ratio = item.advancePaymentRatio ?? 1;
  item.netAmountForTds = round(item.netAmount * ratio, decimalPlaces);

  // TDS amounts — matches Blazor
  item.tdsAmount = round(item.netAmountForTds * ((item.tdsPercent || 0) / 100), decimalPlaces);
  item.tdsSurchargeAmount = round(item.netAmountForTds * ((item.tdsSurchargePercent || 0) / 100), decimalPlaces);
  item.tdsCessAmount = round(item.netAmountForTds * ((item.tdsCessPercent || 0) / 100), decimalPlaces);
}

// ═══════════════════════════════════════════════════════════
// Master-level totals
// Matches Blazor PurchaseMaster.CalculatePurchase(productList, company)
// ═══════════════════════════════════════════════════════════

export function calculateTotals(items: LineItemBase[], decimalPlaces: number = 2): TotalsResult {
  // Blazor: master.TotalAmount = sum(product.Amount) — sub total before flat discount
  const totalAmount = round(items.reduce((s, i) => s + (i.amount || 0), 0), decimalPlaces);
  // Blazor: master.NetAmounts = sum(product.NetAmount) — taxable total after all discounts
  const netAmounts = round(items.reduce((s, i) => s + (i.netAmount || 0), 0), decimalPlaces);
  const totalTax = round(items.reduce((s, i) => s + (i.taxAmount || 0), 0), decimalPlaces);
  const totalTdsAmount = round(
    items.reduce(
      (s, i) => s + (i.tdsAmount || 0) + (i.tdsCessAmount || 0) + (i.tdsSurchargeAmount || 0),
      0
    ),
    decimalPlaces
  );

  const rawGrand = netAmounts + totalTax - totalTdsAmount;
  const grandTotal = Math.round(rawGrand);
  const roundOff = round(grandTotal - rawGrand, decimalPlaces);

  return { totalAmount, netAmounts, totalTax, totalTdsAmount, grandTotal, roundOff };
}

// ═══════════════════════════════════════════════════════════
// Advance Tax Calculation
// Matches Blazor CalculateAdvanceTax()
// ═══════════════════════════════════════════════════════════

export function calculateAdvanceTaxSummary(
  items: LineItemBase[],
  dutiesAndTaxesLedgers: any[]
): AdvanceTaxLedger[] {
  const rawList: AdvanceTaxLedger[] = [];

  for (const item of items) {
    const headerDetails = item.taxCalculateMasterHeaderDetails;
    if (!headerDetails?.taxCalculateMasterLines) continue;

    for (const line of headerDetails.taxCalculateMasterLines) {
      const productTax = round((item.netAmount * line.taxPercentage) / 100, 2);
      rawList.push({
        advanceTaxLedgerID: line.taxLedgerId,
        taxType: headerDetails.taxType,
        taxComponent: line.taxComponentType,
        taxPercent: line.taxPercentage,
        taxAmount: productTax,
        taxDutiesLedgerId: line.taxLedgerId,
      });
    }
  }

  // Group by (TaxType, TaxComponent)
  const grouped = new Map<string, AdvanceTaxLedger>();
  for (const atl of rawList) {
    const key = `${atl.taxType}||${atl.taxComponent}`;
    if (grouped.has(key)) {
      const existing = grouped.get(key)!;
      existing.taxAmount += atl.taxAmount;
    } else {
      grouped.set(key, { ...atl });
    }
  }

  return Array.from(grouped.values());
}

// ═══════════════════════════════════════════════════════════
// Helpers
// ═══════════════════════════════════════════════════════════

export function round(value: number, places: number): number {
  const factor = Math.pow(10, places);
  return Math.round(value * factor) / factor;
}

export function emptyLineItem(id: number): LineItemBase {
  return {
    id,
    productId: 0,
    productName: '',
    qty: 0,
    testerQty: 0,
    focQty: 0,
    unitId: 0,
    unitName: '',
    baseUnitId: 0,
    purchaseRate: 0,
    purchaseRateOriginal: 0,
    discount: 0,
    discountAmount: 0,
    flatDiscount: 0,
    taxId: 0,
    taxRate: 0,
    taxAmount: 0,
    grossAmount: 0,
    netAmount: 0,
    netAmountForTds: 0,
    amount: 0,
    totalAmount: 0,
    batchId: 0,
    batchNo: '',
    purchaseOrderDetailsId: 0,
    purchaseDetailsId: 0,
    tdsPercent: 0,
    tdsAmount: 0,
    tdsCessPercent: 0,
    tdsCessAmount: 0,
    tdsSurchargePercent: 0,
    tdsSurchargeAmount: 0,
    purchaseAccountLedgerId: 0,
    unitConversion: 1,
    noOfDecimalplaces: 2,
    taxCalculateMasterHeaderId: 0,
    taxCalculateMasterHeaderDetails: null,
    advancePaymentRatio: 1,
  };
}
