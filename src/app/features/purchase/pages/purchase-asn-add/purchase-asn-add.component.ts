import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { PurchaseOrderService } from '../../services/purchase-order.service';
import { NotificationService } from '@core/services/notification.service';
import { AdvanceTaxService } from '@core/services/advance-tax.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';
import { BatchDetailsModalComponent } from '@shared/components/batch-details-modal/batch-details-modal.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';
import {
  LineItemBase, calculateRowAmounts, calculateTotals, calculateAdvanceTaxSummary,
  AdvanceTaxLedger
} from '@shared/utils/invoice-calculations';

/**
 * Purchase ASN Add — matches Blazor PurchaseASNAdd.razor (Vendor Portal)
 *
 * Creates a new ASN from a Purchase Order. Receives purchaseOrderId and asnItems
 * via router state from vendor-order-view confirmAsn().
 *
 * Features:
 * - Form header (VoucherNo readonly, Supplier disabled, Date, Warehouse disabled, Reference, ExpectedReceivingDate)
 * - Line items table (Product readonly, PartySkuDetail, Qty/TesterQty/FocQty editable, Unit/Rate/Discount/Tax disabled)
 * - Gate Entry accordion (BillNo*, BillDate*, VehicleNo*, TotalQuantity*, TotalValue*, etc.)
 * - Header/Footer Attribute accordions
 * - Address Details accordion (conditional)
 * - Totals section with advance tax details
 * - Batch Details modal
 * - Save as Draft or Approve (Submitted)
 */
@Component({
  selector: 'app-purchase-asn-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, BatchDetailsModalComponent, AttributeAccordionComponent],
  templateUrl: './purchase-asn-add.component.html',
  styleUrls: ['./purchase-asn-add.component.scss']
})
export class PurchaseAsnAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;
  isProcessingApproved = false;

  // Master fields — matches Blazor PurchaseOrderMasterASN
  master: any = {
    purchaseAsnId: 0,
    purchaseOrderId: 0,
    voucherNo: '',
    serialNo: '',
    voucherTypeId: 0,
    date: '',
    ledgerId: 0,
    ledgerName: '',
    warehouseId: 0,
    warehouseName: '',
    disPer: 0,
    grandTotal: 0,
    totalAmount: 0,
    netAmounts: 0,
    totalTax: 0,
    roundOff: 0,
    reference: '',
    narration: '',
    expectedReceivingDate: '',
    currencyId: 0,
    currencySymbol: '',
    currencyExchangeRate: 1,
    companyCurrencyId: 0,
    isMultiAddress: false,
    shipAddressName: '',
    billAddressName: '',
    sourceType: 'Purchase Order',
    sourceNo: '',
    sourceMasterId: 0,
    status: '',
    financialYearId: 0,
    // Gate Entry fields
    billNo: '',
    billDate: '',
    llrrNo: '',
    llrrDate: '',
    vehicleNo: '',
    totalQuantity: 0,
    totalValue: 0,
    nameOfTransporter: '',
    driverName: '',
    driverPhoneNo: '',
  };

  // Line items
  todoList: any[] = [];

  // Lookups
  taxes: any[] = [];
  units: any[] = [];
  warehouses: any[] = [];
  company: any = {};

  // ASN items from router state
  asnItems: any[] = [];
  purchaseOrderId = 0;

  // Batch details
  productBatchDetails: { [rowId: number]: any[] } = {};
  showBatchModal = false;
  currentBatchDetails: any[] = [];
  currentBatchProductName = '';
  currentBatchQty = 0;
  currentBatchTesterQty = 0;
  currentBatchFocQty = 0;
  currentBatchRowId = 0;

  // Advance tax
  isAdvanceTax = false;
  advanceTaxLedgers: AdvanceTaxLedger[] = [];
  showTaxDetails = false;

  // Feature flags
  showTesterQtyColumn = false;
  showFOCQtyColumn = false;
  enablePurchaseBillShipAddress = false;

  // Attributes
  headerAttributes: any[] = [];
  footerAttributes: any[] = [];

  // Multi-address
  supplierAddresses: any[] = [];
  shipAddressDetails: any = null;
  billAddressDetails: any = null;

  // Remaining qty tracking
  savedASN: any[] = [];
  savedGRN: any[] = [];

  // Decimal places
  decimalPlaces = 2;

  // Today's date for min validation
  today = '';

  constructor(
    private router: Router,
    private orderService: PurchaseOrderService,
    private notify: NotificationService,
    private advanceTaxSvc: AdvanceTaxService,
    private cdr: ChangeDetectorRef
  ) {
    // Read router state
    const nav = this.router.getCurrentNavigation();
    if (nav?.extras?.state) {
      this.purchaseOrderId = nav.extras.state['purchaseOrderId'] || 0;
      this.asnItems = nav.extras.state['asnItems'] || [];
    }
  }

  ngOnInit(): void {
    const now = new Date();
    this.today = this.formatDateForInput(now);
    this.master.date = this.today;
    this.master.billDate = this.today;

    if (this.purchaseOrderId <= 0 || this.asnItems.length === 0) {
      this.notify.error('No ASN items found. Please go back and create ASN from a Purchase Order.');
      this.isLoadingPage = false;
      return;
    }

    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ═══════════════════════════════════════════════
  // Data Loading — matches Blazor OnInitializedAsync + LoadData
  // ═══════════════════════════════════════════════

  private loadData(): void {
    this.isLoadingPage = true;

    this.orderService.vendorAsnFormLookups(this.purchaseOrderId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (!res.success || !res.data) {
            this.notify.error(res.message || 'Failed to load ASN data');
            this.isLoadingPage = false;
            return;
          }

          const d = res.data;

          // Set master from PO data
          this.master.purchaseOrderId = d.master.purchaseOrderId;
          this.master.ledgerId = d.master.ledgerId;
          this.master.ledgerName = d.master.ledgerName;
          this.master.warehouseId = d.master.warehouseId;
          this.master.warehouseName = d.master.warehouseName;
          this.master.reference = d.master.reference || '';
          this.master.disPer = d.master.disPer || 0;
          this.master.currencyId = d.master.currencyId || 0;
          this.master.currencySymbol = d.master.currencySymbol || '';
          this.master.currencyExchangeRate = d.master.currencyExchangeRate || 1;
          this.master.companyCurrencyId = d.master.companyCurrencyId || 0;
          this.master.sourceNo = d.voucherNo;
          this.master.sourceMasterId = d.master.purchaseOrderId;
          this.master.voucherNo = d.voucherNo;
          this.master.serialNo = d.serialNo;
          this.master.voucherTypeId = d.voucherTypeId;

          // Feature flags
          this.showTesterQtyColumn = d.enableTester || false;
          this.showFOCQtyColumn = d.enableFOC || false;
          this.isAdvanceTax = d.isAdvanceTax || false;
          this.enablePurchaseBillShipAddress = d.enablePurchaseBillShipAddress || false;
          this.master.isMultiAddress = d.isMultiAddress || false;

          // Company
          this.company = d.company || {};
          this.master.financialYearId = this.company.financialYearId || 0;
          this.master.currencySymbol = this.master.currencySymbol || this.company.currencySymbol || '';
          this.decimalPlaces = this.company.noofDecimal || 2;

          // Lookups
          this.taxes = d.taxes || [];
          this.units = d.units || [];
          this.warehouses = d.warehouses || [];

          // Attributes
          this.headerAttributes = [];
          this.footerAttributes = [];
          if (d.attributes) {
            const sorted = [...d.attributes].sort((a: any, b: any) => (a.sequenceNo || 0) - (b.sequenceNo || 0));
            this.headerAttributes = sorted.filter((a: any) => a.printArea === 'Header').map((a: any) => ({
              ...a,
              defaultValue: a.defaultValue || '',
              attributeValuesList: a.attributeValues || []
            }));
            this.footerAttributes = sorted.filter((a: any) => a.printArea === 'Footer').map((a: any) => ({
              ...a,
              defaultValue: a.defaultValue || '',
              attributeValuesList: a.attributeValues || []
            }));
          }

          // Multi-address
          this.supplierAddresses = d.supplierAddresses || [];

          // Saved ASN/GRN for remaining qty
          this.savedASN = d.asnAlreadySaved || [];
          this.savedGRN = d.grnAlreadySaved || [];

          // Build TodoList from asnItems
          this.buildTodoList();

          this.isLoadingPage = false;
          this.cdr.detectChanges();

          // Load batch details for each item
          this.loadBatchDetailsForAll();
        },
        error: () => {
          this.notify.error('Failed to load ASN form data');
          this.isLoadingPage = false;
          this.cdr.detectChanges();
        }
      });
  }

  private buildTodoList(): void {
    this.todoList = this.asnItems.map((item: any, index: number) => {
      // Calculate remaining quantities
      const asnEntries = this.savedASN.filter((s: any) => s.purchaseOrderDetailsId === item.purchaseOrderDetailsId);
      const grnEntries = this.savedGRN.filter((g: any) => g.purchaseOrderDetailsId === item.purchaseOrderDetailsId);

      const qtyASN = asnEntries.reduce((sum: number, e: any) => sum + (e.qty || 0), 0);
      const focQtyASN = asnEntries.reduce((sum: number, e: any) => sum + (e.focQty || 0), 0);
      const testerQtyASN = asnEntries.reduce((sum: number, e: any) => sum + (e.testerQty || 0), 0);

      const grnQty = grnEntries.reduce((sum: number, e: any) => sum + (e.qty || 0), 0);
      const grnFocQty = grnEntries.reduce((sum: number, e: any) => sum + (e.focQty || 0), 0);
      const grnTesterQty = grnEntries.reduce((sum: number, e: any) => sum + (e.testerQty || 0), 0);

      const lineItem: any = {
        id: index + 1,
        productId: item.productId,
        productName: item.productName,
        purchaseOrderDetailsId: item.purchaseOrderDetailsId,
        purchaseAsnDetailsId: 0,
        copyFromPurchaseOrderDetailsId: item.purchaseOrderDetailsId,
        partySkuDetail: item.partySkuDetail || '',
        qty: item.qtyForASN || 0,
        testerQty: item.testerQtyForASN || 0,
        focQty: item.focQtyForASN || 0,
        unitId: item.unitId || 0,
        unitName: item.unitName || '',
        baseUnitId: item.unitId || 0,
        purchaseRate: item.purchaseRate || 0,
        purchaseRateOriginal: item.purchaseRate || 0,
        discount: item.discount || 0,
        discountAmount: item.discountAmount || 0,
        flatDiscount: this.master.disPer || 0,
        taxId: item.taxId || 0,
        taxRate: item.taxRate || 0,
        taxName: item.taxName || (this.taxes.find((t: any) => t.taxId === item.taxId)?.taxName || ''),
        taxAmount: 0,
        grossAmount: 0,
        netAmount: 0,
        netAmountForTds: 0,
        amount: 0,
        totalAmount: 0,
        batchId: 0,
        batchNo: 'NA',
        purchaseDetailsId: 0,
        tdsPercent: 0,
        tdsAmount: 0,
        tdsCessPercent: 0,
        tdsCessAmount: 0,
        tdsSurchargePercent: 0,
        tdsSurchargeAmount: 0,
        purchaseAccountLedgerId: 0,
        unitConversion: 1,
        noOfDecimalplaces: this.decimalPlaces,
        taxCalculateMasterHeaderId: 0,
        taxCalculateMasterHeaderDetails: null,
        advancePaymentRatio: 1,
        // Remaining qty tracking
        qtyASN,
        focQtyASN,
        testerQtyASN,
        remainingQty: (item.qty || 0) - qtyASN - grnQty,
        remainingFocQty: (item.focQty || 0) - focQtyASN - grnFocQty,
        remainingTesterQty: (item.testerQty || 0) - testerQtyASN - grnTesterQty,
      };

      return lineItem;
    });

    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  // ═══════════════════════════════════════════════
  // Calculations — matches Blazor CalculateTotal
  // ═══════════════════════════════════════════════

  calculateTotal(): void {
    if (this.master.disPer < 0) this.master.disPer = 0;

    for (const item of this.todoList) {
      item.flatDiscount = this.master.disPer;
      calculateRowAmounts(item, this.decimalPlaces);
    }

    const totals = calculateTotals(this.todoList, this.decimalPlaces);
    this.master.totalAmount = totals.totalAmount;
    this.master.netAmounts = totals.netAmounts;
    this.master.totalTax = totals.totalTax;
    this.master.grandTotal = totals.grandTotal;
    this.master.roundOff = totals.roundOff;

    this.cdr.detectChanges();
  }

  onQtyChange(item: any): void {
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
    // Reset batch details since qty changed
    this.deleteBatchDetails(item);
    this.loadBatchDetailsForItem(item);
  }

  onFlatDiscountChange(): void {
    this.validateFlatDiscount();
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  validateFlatDiscount(): void {
    if (this.master.disPer > 100) {
      this.master.disPer = 100;
      this.notify.error('Flat Discount cannot be more than 100%');
    } else if (this.master.disPer < 0) {
      this.master.disPer = 0;
      this.notify.error('Flat Discount cannot be negative');
    }
  }

  // ═══════════════════════════════════════════════
  // Advance Tax — matches Blazor CheckAdvanceTax + CalculateAdvanceTax
  // ═══════════════════════════════════════════════

  private checkAndApplyAdvanceTax(): void {
    this.advanceTaxSvc.checkAndApply(
      'purchase',
      this.isAdvanceTax,
      {
        warehouseId: this.master.warehouseId,
        ledgerId: this.master.ledgerId,
        date: this.master.date,
        shipAddressName: this.master.shipAddressName,
        billAddressName: this.master.billAddressName,
      },
      this.todoList,
      'purchaseRate',
      this.destroy$,
      (result) => {
        if (result.applied) {
          this.advanceTaxLedgers = result.advanceTaxLedgers;
          this.master.fromTaxAreaId = result.fromTaxAreaId;
          this.master.fromTaxArea = result.fromTaxArea;
          this.master.fromTaxRegNo = result.fromTaxRegNo;
          this.master.toTaxAreaId = result.toTaxAreaId;
          this.master.toTaxArea = result.toTaxArea;
          this.master.toTaxRegNo = result.toTaxRegNo;
        } else {
          this.advanceTaxLedgers = [];
        }
        this.calculateTotal();
        this.cdr.detectChanges();
      }
    );
  }

  toggleTaxDetails(): void {
    this.showTaxDetails = !this.showTaxDetails;
  }

  // ═══════════════════════════════════════════════
  // Batch Details — matches Blazor EditBatchDetails / SaveBatchDetails
  // ═══════════════════════════════════════════════

  private loadBatchDetailsForAll(): void {
    for (const item of this.todoList) {
      this.loadBatchDetailsForItem(item);
    }
  }

  private loadBatchDetailsForItem(item: any): void {
    if (this.productBatchDetails[item.id]) return; // Already loaded

    this.orderService.vendorAsnBatchDetails(
      this.master.warehouseId,
      item.productId,
      item.qty,
      item.focQty,
      item.testerQty,
      item.id
    ).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res.success && res.data) {
          this.productBatchDetails[item.id] = res.data;
        }
      }
    });
  }

  openBatchModal(item: any): void {
    if (!this.productBatchDetails[item.id] || this.productBatchDetails[item.id].length === 0) {
      // Try to load
      this.orderService.vendorAsnBatchDetails(
        this.master.warehouseId, item.productId, item.qty, item.focQty, item.testerQty, item.id
      ).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          if (res.success && res.data && res.data.length > 0) {
            this.productBatchDetails[item.id] = res.data;
            this.showBatchModalForItem(item);
          } else {
            this.notify.error('Batch Details not found.');
          }
        },
        error: () => this.notify.error('Failed to load batch details')
      });
    } else {
      this.showBatchModalForItem(item);
    }
  }

  private showBatchModalForItem(item: any): void {
    this.currentBatchDetails = this.productBatchDetails[item.id];
    this.currentBatchProductName = item.productName;
    this.currentBatchQty = item.qty;
    this.currentBatchTesterQty = item.testerQty;
    this.currentBatchFocQty = item.focQty;
    this.currentBatchRowId = item.id;
    this.showBatchModal = true;
    this.cdr.detectChanges();
  }

  onBatchSave(batchDetails: any[]): void {
    // Validate batch qty matches product qty
    const item = this.todoList.find(i => i.id === this.currentBatchRowId);
    if (item) {
      const totalQty = batchDetails.reduce((s: number, b: any) => s + (b.quantity || 0), 0);
      const totalFocQty = batchDetails.reduce((s: number, b: any) => s + (b.focQty || 0), 0);
      const totalTesterQty = batchDetails.reduce((s: number, b: any) => s + (b.testerQty || 0), 0);

      if (totalQty !== item.qty) {
        this.notify.error('The total batch quantities do not match the product Qty.');
        return;
      }
      if (totalFocQty !== item.focQty) {
        this.notify.error('The total batch quantities do not match the product Foc Qty.');
        return;
      }
      if (totalTesterQty !== item.testerQty) {
        this.notify.error('The total batch quantities do not match the product Tester Qty.');
        return;
      }
    }

    this.productBatchDetails[this.currentBatchRowId] = batchDetails;
    this.showBatchModal = false;
  }

  onBatchClose(reset: boolean): void {
    if (reset && this.currentBatchRowId > 0) {
      const item = this.todoList.find(i => i.id === this.currentBatchRowId);
      if (item) {
        delete this.productBatchDetails[item.id];
        this.loadBatchDetailsForItem(item);
      }
    }
    this.showBatchModal = false;
  }

  private deleteBatchDetails(item: any): void {
    if (this.productBatchDetails[item.id]) {
      delete this.productBatchDetails[item.id];
    }
  }

  // ═══════════════════════════════════════════════
  // Line Item Actions
  // ═══════════════════════════════════════════════

  deleteItem(item: any): void {
    this.todoList = this.todoList.filter(i => i.id !== item.id);
    this.deleteBatchDetails(item);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  // ═══════════════════════════════════════════════
  // Multi-Address — matches Blazor GetCustomerMultiAddress
  // ═══════════════════════════════════════════════

  onShipAddressChange(): void {
    this.shipAddressDetails = this.supplierAddresses.find(
      (a: any) => a.addressName === this.master.shipAddressName
    ) || null;
    this.checkAndApplyAdvanceTax();
  }

  onBillAddressChange(): void {
    this.billAddressDetails = this.supplierAddresses.find(
      (a: any) => a.addressName === this.master.billAddressName
    ) || null;
    this.checkAndApplyAdvanceTax();
  }

  // ═══════════════════════════════════════════════
  // Save — matches Blazor Save("Draft") / Save("Approved")
  // ═══════════════════════════════════════════════

  save(status: string): void {
    if (this.isProcessing || this.isProcessingApproved) return;

    // Pre-save validations — matches Blazor Save() lines 1486-1580
    if (!this.validateBeforeSave()) return;

    // Re-fetch remaining quantities before per-item validation — matches Blazor GetAndAdjustQty() line 1669
    if (status === 'Approved') {
      this.isProcessingApproved = true;
    } else {
      this.isProcessing = true;
    }

    this.orderService.vendorAsnFormLookups(this.purchaseOrderId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            // Update remaining qty from latest saved ASN/GRN — matches Blazor UpdateQuantitiesFromPostedASN + UpdateRemainingQuantitiesASN
            const freshASN: any[] = res.data.asnAlreadySaved || [];
            const freshGRN: any[] = res.data.grnAlreadySaved || [];
            this.updateRemainingQuantities(freshASN, freshGRN);
          }

          // Per-item validations — matches Blazor lines 1688-1787
          if (!this.validateItems()) {
            this.isProcessing = false;
            this.isProcessingApproved = false;
            return;
          }

          this.submitSave(status);
        },
        error: () => {
          this.isProcessing = false;
          this.isProcessingApproved = false;
          // Fallback: validate with existing remaining qty values
          if (!this.validateItems()) return;
          this.submitSave(status);
        }
      });
  }

  /** Pre-save form-level validations — matches Blazor lines 1486-1628 */
  private validateBeforeSave(): boolean {
    if (this.todoList.length === 0) {
      this.notify.error('Please add at least one product.');
      return false;
    }

    // Qty negative check — matches Blazor line 1488
    for (const item of this.todoList) {
      if ((item.qty || 0) < 0 && (item.testerQty || 0) < 0 && (item.focQty || 0) < 0) {
        this.notify.error('Quantity must be greater than 0 for all products.');
        return false;
      }
    }

    // Global batch check — matches Blazor line 1500
    const hasBatch = Object.keys(this.productBatchDetails).length > 0;
    if (!hasBatch) {
      this.notify.error('Choose Batch');
      return false;
    }

    // Mandatory attributes check — matches Blazor CheckIsMandatoryAttribute line 1461
    const allAttrs = [...this.headerAttributes, ...this.footerAttributes];
    for (const attr of allAttrs) {
      if (attr.isMandatory && (!attr.defaultValue || !attr.defaultValue.toString().trim())) {
        this.notify.error(`Mandatory Attribute Value For: ${attr.attributeName}`);
        return false;
      }
    }

    if (this.master.ledgerId <= 0) {
      this.notify.error('Choose Supplier');
      return false;
    }
    if (!this.master.voucherNo) {
      this.notify.error('Type voucher no');
      return false;
    }
    if (this.master.warehouseId <= 0) {
      this.notify.error('Choose Warehouse');
      return false;
    }

    // Gate Entry validations — matches Blazor lines 1541-1580
    if (!this.master.billNo || !this.master.billNo.trim()) {
      this.notify.error('Bill No cannot be blank.', 'Validation Error In Gate Entry Tab');
      return false;
    }
    if (!this.master.billDate) {
      this.notify.error('Bill Date cannot be blank.', 'Validation Error In Gate Entry Tab');
      return false;
    }
    if (!this.master.vehicleNo || !this.master.vehicleNo.trim()) {
      this.notify.error('Vehicle No cannot be blank.', 'Validation Error In Gate Entry Tab');
      return false;
    }
    if ((this.master.totalValue || 0) < 0) {
      this.notify.error('Please provide the Total Value.', 'Validation Error In Gate Entry Tab');
      return false;
    }
    if ((this.master.totalQuantity || 0) < 0) {
      this.notify.error('Please provide the Total Quantity.', 'Validation Error In Gate Entry Tab');
      return false;
    }

    // Multi-address validations — matches Blazor lines 1584-1595
    if (this.master.isMultiAddress && this.enablePurchaseBillShipAddress) {
      if (!this.master.billAddressName) {
        this.notify.error('Select Bill Address');
        return false;
      }
      if (!this.master.shipAddressName) {
        this.notify.error('Select Ship Address');
        return false;
      }
    }

    return true;
  }

  /** Re-calculate remaining quantities from fresh data — matches Blazor UpdateQuantitiesFromPostedASN + UpdateRemainingQuantitiesASN */
  private updateRemainingQuantities(freshASN: any[], freshGRN: any[]): void {
    for (const item of this.todoList) {
      const asnEntries = freshASN.filter((s: any) => s.purchaseOrderDetailsId === item.purchaseOrderDetailsId);
      const grnEntries = freshGRN.filter((g: any) => g.purchaseOrderDetailsId === item.purchaseOrderDetailsId);

      const sumQty = asnEntries.reduce((sum: number, e: any) => sum + (e.qty || 0), 0);
      const sumFocQty = asnEntries.reduce((sum: number, e: any) => sum + (e.focQty || 0), 0);
      const sumTesterQty = asnEntries.reduce((sum: number, e: any) => sum + (e.testerQty || 0), 0);

      const grnQty = grnEntries.reduce((sum: number, e: any) => sum + (e.qty || 0), 0);
      const grnFocQty = grnEntries.reduce((sum: number, e: any) => sum + (e.focQty || 0), 0);
      const grnTesterQty = grnEntries.reduce((sum: number, e: any) => sum + (e.testerQty || 0), 0);

      // Find original PO qty from asnItems
      const poItem = this.asnItems.find((a: any) => a.purchaseOrderDetailsId === item.purchaseOrderDetailsId);
      const orderQty = poItem?.qty || 0;
      const orderFocQty = poItem?.focQty || 0;
      const orderTesterQty = poItem?.testerQty || 0;

      item.qtyASN = sumQty;
      item.focQtyASN = sumFocQty;
      item.testerQtyASN = sumTesterQty;
      item.remainingQty = orderQty - sumQty - grnQty;
      item.remainingFocQty = orderFocQty - sumFocQty - grnFocQty;
      item.remainingTesterQty = orderTesterQty - sumTesterQty - grnTesterQty;
    }
  }

  /** Per-item validations — matches Blazor lines 1688-1787 */
  private validateItems(): boolean {
    for (const item of this.todoList) {
      if (item.productId <= 0) continue;

      if (item.qty > item.remainingQty) {
        this.notify.error(`Qty (${item.qty}) Cannot be Greater than Remaining Qty (${item.remainingQty}) for Product: ${item.productName}`);
        return false;
      }
      if (item.focQty > item.remainingFocQty) {
        this.notify.error(`Foc Qty (${item.focQty}) Cannot be Greater than Remaining Foc Qty (${item.remainingFocQty}) for Product: ${item.productName}`);
        return false;
      }
      if (item.testerQty > item.remainingTesterQty) {
        this.notify.error(`Tester Qty (${item.testerQty}) Cannot be Greater than Remaining Tester Qty (${item.remainingTesterQty}) for Product: ${item.productName}`);
        return false;
      }
      // UnitId check — matches Blazor line 1729
      if ((item.unitId || 0) <= 0) {
        this.notify.error(`Select Unit for: ${item.productName}`);
        return false;
      }

      // Batch validation — matches Blazor lines 1760-1787
      if (!this.productBatchDetails[item.id] || this.productBatchDetails[item.id].length === 0) {
        this.notify.error(`Choose Batch for ${item.productName}`);
        return false;
      }
      const batchQty = this.productBatchDetails[item.id].reduce((s: number, b: any) => s + (b.quantity || 0), 0);
      if (batchQty !== item.qty) {
        this.notify.error(`Total Batch Qty is not correct for Product: ${item.productName}`);
        return false;
      }
    }
    return true;
  }

  /** Submit save payload to backend */
  private submitSave(status: string): void {

    const listOrder = this.todoList.map(item => ({
      purchaseAsnDetailsId: 0,
      purchaseOrderDetailsId: item.purchaseOrderDetailsId,
      purchaseOrderId: this.master.purchaseOrderId,
      productId: item.productId,
      qty: item.qty,
      unitId: item.unitId,
      rate: item.purchaseRate,
      amount: item.amount,
      discount: item.discount,
      discountAmount: item.discountAmount,
      taxId: item.taxId,
      taxRate: item.taxRate,
      taxAmount: item.taxAmount,
      batchId: 0,
      netAmount: item.netAmount,
      grossAmount: item.amount,
      purchaseQuotationDetailsId: 0,
      focQty: item.focQty,
      testerQty: item.testerQty,
      rowId: item.id,
      taxCalculateMasterHeaderId: item.taxCalculateMasterHeaderId,
      taxCalculateMasterHeaderDetails: item.taxCalculateMasterHeaderDetails,
      baseUnitId: item.baseUnitId,
      unitConversion: item.unitConversion,
      noOfDecimalPlaces: item.noOfDecimalplaces,
      copyFromPurchaseOrderDetailsId: item.copyFromPurchaseOrderDetailsId,
    }));

    const listBatch: any[] = [];
    for (const item of this.todoList) {
      const batches = this.productBatchDetails[item.id] || [];
      for (const b of batches) {
        if ((b.quantity || 0) > 0 || (b.focQty || 0) > 0 || (b.testerQty || 0) > 0) {
          if (!listBatch.some(lb => lb.batchRowId === b.batchRowId && lb.rowId === b.rowId)) {
            listBatch.push({
              batchRowId: b.batchRowId,
              productId: b.productId,
              productName: b.productName || item.productName,
              batchId: b.batchId,
              batchNo: b.batchNo,
              expiryDate: b.expiryDate,
              poQuantity: b.poQuantity,
              quantity: b.quantity,
              isDefault: b.isDefault,
              rowId: b.rowId,
              poFocQuantity: b.poFocQuantity,
              focQty: b.focQty,
              poTesterQuantity: b.poTesterQuantity,
              testerQty: b.testerQty,
            });
          }
        }
      }
    }

    const payload: any = {
      purchaseAsnId: 0,
      purchaseOrderId: this.master.purchaseOrderId,
      voucherNo: this.master.voucherNo,
      serialNo: this.master.serialNo,
      voucherTypeId: this.master.voucherTypeId,
      date: this.master.date,
      ledgerId: this.master.ledgerId,
      warehouseId: this.master.warehouseId,
      disPer: this.master.disPer,
      totalAmount: this.master.totalAmount,
      netAmounts: this.master.netAmounts,
      totalTax: this.master.totalTax,
      grandTotal: this.master.grandTotal,
      roundOff: this.master.roundOff,
      reference: this.master.reference,
      narration: this.master.narration,
      expectedReceivingDate: this.master.expectedReceivingDate || this.master.date,
      currencyId: this.master.currencyId,
      currencySymbol: this.master.currencySymbol,
      currencyExchangeRate: this.master.currencyExchangeRate,
      companyCurrencyId: this.master.companyCurrencyId,
      sourceType: this.master.sourceType,
      sourceNo: this.master.sourceNo,
      sourceMasterId: this.master.sourceMasterId,
      status: status === 'Draft' ? 'Draft' : 'Submitted',
      financialYearId: this.master.financialYearId,
      isMultiAddress: this.master.isMultiAddress,
      shipAddressName: this.master.shipAddressName,
      billAddressName: this.master.billAddressName,
      billNo: this.master.billNo,
      billDate: this.master.billDate || null,
      llrrNo: this.master.llrrNo,
      llrrDate: this.master.llrrDate || null,
      vehicleNo: this.master.vehicleNo,
      totalQuantity: this.master.totalQuantity,
      totalValue: this.master.totalValue,
      nameOfTransporter: this.master.nameOfTransporter,
      driverName: this.master.driverName,
      driverPhoneNo: this.master.driverPhoneNo,
      isAdvanceTax: this.isAdvanceTax,
      listOrder,
      listBatch,
      fromTaxAreaId: this.master.fromTaxAreaId ?? 0,
      fromTaxArea: this.master.fromTaxArea ?? '',
      fromTaxRegNo: this.master.fromTaxRegNo ?? '',
      toTaxAreaId: this.master.toTaxAreaId ?? 0,
      toTaxArea: this.master.toTaxArea ?? '',
      toTaxRegNo: this.master.toTaxRegNo ?? '',
    };

    this.orderService.vendorAsnSave(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isProcessing = false;
          this.isProcessingApproved = false;
          if (res.success) {
            // Save attributes
            this.saveAttributes(res.data);
            this.notify.success(res.message || 'Saved successfully');
            this.router.navigate(['/app/purchase/asn/view', res.data]);
          } else {
            this.notify.error(res.message || 'Transaction failed');
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.isProcessing = false;
          this.isProcessingApproved = false;
          this.notify.error('Transaction failed');
          this.cdr.detectChanges();
        }
      });
  }

  private saveAttributes(masterId: number): void {
    const allAttrs = [...this.headerAttributes, ...this.footerAttributes];
    if (allAttrs.length === 0) return;

    const payload = {
      orderMasterId: masterId,
      voucherNo: this.master.voucherNo,
      voucherTypeId: this.master.voucherTypeId,
      warehouseId: this.master.warehouseId,
      listAttributeDetails: allAttrs.map(a => ({
        attributeID: a.attributeID,
        attributeName: a.attributeName,
        attributeType: a.attributeType,
        defaultValue: a.defaultValue || '',
        isMandatory: a.isMandatory,
        isFixedValue: a.isFixedValue,
        printArea: a.printArea,
        sequenceNo: a.sequenceNo
      }))
    };

    this.orderService.saveAttributeDetails(payload)
      .pipe(takeUntil(this.destroy$))
      .subscribe();
  }

  // ═══════════════════════════════════════════════
  // Helpers
  // ═══════════════════════════════════════════════

  get currencySymbol(): string {
    return this.master.currencySymbol || this.company.currencySymbol || '';
  }

  get showAddressAccordion(): boolean {
    return this.enablePurchaseBillShipAddress && this.master.isMultiAddress;
  }

  /** Filtered addresses — matches Blazor FilteredShipCustomerAddresses / FilteredBillCustomerAddresses */
  get filteredShipAddresses(): any[] {
    return this.supplierAddresses.filter((a: any) => a.addressType === 'Ship' || a.addressType === 'Both');
  }

  get filteredBillAddresses(): any[] {
    return this.supplierAddresses.filter((a: any) => a.addressType === 'Bill' || a.addressType === 'Both');
  }

  private formatDateForInput(d: Date): string {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  goBack(): void {
    this.router.navigate(['/app/purchase-asn/order']);
  }
}
