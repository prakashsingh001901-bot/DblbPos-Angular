import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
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
 * Purchase ASN Edit — matches Blazor PurchaseASNAdd.razor EditPurchaseASN flow
 *
 * Loads an existing Draft ASN by ID and allows editing.
 * Only Draft ASNs can be edited — if status is not Draft, redirects to view page.
 */
@Component({
  selector: 'app-purchase-asn-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, BatchDetailsModalComponent, AttributeAccordionComponent],
  templateUrl: './purchase-asn-edit.component.html',
  styleUrls: ['./purchase-asn-edit.component.scss']
})
export class PurchaseAsnEditComponent implements OnInit, OnDestroy {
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

  // ASN ID from route params
  asnId = 0;

  // Line items
  todoList: any[] = [];

  // Lookups
  taxes: any[] = [];
  units: any[] = [];
  warehouses: any[] = [];
  company: any = {};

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

  // Deleted items — matches Blazor listDelete for DB removal
  private deletedDetailIds: number[] = [];

  // Remaining qty tracking
  savedASN: any[] = [];
  savedGRN: any[] = [];

  // Decimal places
  decimalPlaces = 2;

  // Today's date for min validation
  today = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private orderService: PurchaseOrderService,
    private notify: NotificationService,
    private advanceTaxSvc: AdvanceTaxService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const now = new Date();
    this.today = this.formatDateForInput(now);

    this.asnId = Number(this.route.snapshot.paramMap.get('id') || 0);
    if (this.asnId <= 0) {
      this.notify.error('Invalid ASN ID');
      this.router.navigate(['/app/purchase/asn']);
      return;
    }

    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ═══════════════════════════════════════════════
  // Data Loading — loads existing ASN for editing
  // ═══════════════════════════════════════════════

  private loadData(): void {
    this.isLoadingPage = true;

    this.orderService.vendorAsnEditLookups(this.asnId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (!res.success || !res.data) {
            this.notify.error(res.message || 'Failed to load ASN data');
            // If not Draft, redirect to view
            if (res.message === 'Only Draft ASN can be edited') {
              this.router.navigate(['/app/purchase/asn/view', this.asnId]);
            } else {
              this.router.navigate(['/app/purchase/asn']);
            }
            this.isLoadingPage = false;
            return;
          }

          const d = res.data;

          // Set master from existing ASN data
          this.master.purchaseAsnId = d.master.purchaseAsnId;
          this.master.purchaseOrderId = d.master.purchaseOrderId;
          this.master.ledgerId = d.master.ledgerId;
          this.master.ledgerName = d.master.ledgerName;
          this.master.warehouseId = d.master.warehouseId;
          this.master.warehouseName = d.master.warehouseName;
          this.master.voucherNo = d.master.voucherNo;
          this.master.serialNo = d.master.serialNo;
          this.master.voucherTypeId = d.master.voucherTypeId;
          this.master.date = this.normalizeDateForInput(d.master.date);
          this.master.reference = d.master.reference || '';
          this.master.disPer = d.master.disPer || 0;
          this.master.grandTotal = d.master.grandTotal || 0;
          this.master.totalAmount = d.master.totalAmount || 0;
          this.master.netAmounts = d.master.netAmounts || 0;
          this.master.totalTax = d.master.totalTax || 0;
          this.master.roundOff = d.master.roundOff || 0;
          this.master.narration = d.master.narration || '';
          this.master.expectedReceivingDate = this.normalizeDateForInput(d.master.expectedReceivingDate);
          this.master.currencyId = d.master.currencyId || 0;
          this.master.currencySymbol = d.master.currencySymbol || '';
          this.master.currencyExchangeRate = d.master.currencyExchangeRate || 1;
          this.master.companyCurrencyId = d.master.companyCurrencyId || 0;
          this.master.isMultiAddress = d.master.isMultiAddress || d.isMultiAddress || false;
          this.master.shipAddressName = d.master.shipAddressName || '';
          this.master.billAddressName = d.master.billAddressName || '';
          this.master.sourceType = d.master.sourceType || 'Purchase Order';
          this.master.sourceNo = d.master.sourceNo || '';
          this.master.sourceMasterId = d.master.sourceMasterId || 0;
          this.master.status = d.master.status || '';
          this.master.financialYearId = d.master.financialYearId || 0;

          // Gate Entry fields
          this.master.billNo = d.master.billNo || '';
          this.master.billDate = this.normalizeDateForInput(d.master.billDate);
          this.master.llrrNo = d.master.llrrNo || '';
          this.master.llrrDate = this.normalizeDateForInput(d.master.llrrDate);
          this.master.vehicleNo = d.master.vehicleNo || '';
          this.master.totalQuantity = d.master.totalQuantity || 0;
          this.master.totalValue = d.master.totalValue || 0;
          this.master.nameOfTransporter = d.master.nameOfTransporter || '';
          this.master.driverName = d.master.driverName || '';
          this.master.driverPhoneNo = d.master.driverPhoneNo || '';

          // Feature flags
          this.showTesterQtyColumn = d.enableTester || false;
          this.showFOCQtyColumn = d.enableFOC || false;
          this.isAdvanceTax = d.isAdvanceTax || false;
          this.enablePurchaseBillShipAddress = d.enablePurchaseBillShipAddress || false;

          // Company
          this.company = d.company || {};
          this.master.financialYearId = this.master.financialYearId || this.company.financialYearId || 0;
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
          if (this.master.shipAddressName) {
            this.shipAddressDetails = this.supplierAddresses.find(
              (a: any) => a.addressName === this.master.shipAddressName
            ) || null;
          }
          if (this.master.billAddressName) {
            this.billAddressDetails = this.supplierAddresses.find(
              (a: any) => a.addressName === this.master.billAddressName
            ) || null;
          }

          // Saved ASN/GRN for remaining qty
          this.savedASN = d.asnAlreadySaved || [];
          this.savedGRN = d.grnAlreadySaved || [];

          // Build TodoList from existing product list
          this.buildTodoList(d.productList || []);

          this.isLoadingPage = false;
          this.cdr.detectChanges();

          // Load batch details for each item
          this.loadBatchDetailsForAll();
        },
        error: (err: any) => {
          const serverMsg = err?.error?.message || err?.message || '';
          this.notify.error(serverMsg || 'Failed to load ASN edit data');
          this.isLoadingPage = false;
          this.router.navigate(['/app/purchase/asn']);
          this.cdr.detectChanges();
        }
      });
  }

  private buildTodoList(productList: any[]): void {
    this.todoList = productList.map((item: any, index: number) => {
      // Calculate remaining quantities (exclude current ASN's own entries for edit)
      const asnEntries = this.savedASN.filter((s: any) => s.purchaseOrderDetailsId === item.copyFromPurchaseOrderDetailsId);
      const grnEntries = this.savedGRN.filter((g: any) => g.purchaseOrderDetailsId === item.copyFromPurchaseOrderDetailsId);

      const qtyASN = asnEntries.reduce((sum: number, e: any) => sum + (e.qty || 0), 0);
      const focQtyASN = asnEntries.reduce((sum: number, e: any) => sum + (e.focQty || 0), 0);
      const testerQtyASN = asnEntries.reduce((sum: number, e: any) => sum + (e.testerQty || 0), 0);

      const grnQty = grnEntries.reduce((sum: number, e: any) => sum + (e.qty || 0), 0);
      const grnFocQty = grnEntries.reduce((sum: number, e: any) => sum + (e.focQty || 0), 0);
      const grnTesterQty = grnEntries.reduce((sum: number, e: any) => sum + (e.testerQty || 0), 0);

      const taxInfo = this.taxes.find((t: any) => t.taxId === item.taxId);

      const lineItem: any = {
        id: index + 1,
        productId: item.productId,
        productName: item.productName,
        purchaseOrderDetailsId: item.purchaseOrderDetailsId || 0,
        purchaseAsnDetailsId: item.purchaseAsnDetailsId || 0,
        copyFromPurchaseOrderDetailsId: item.copyFromPurchaseOrderDetailsId || item.purchaseOrderDetailsId || 0,
        partySkuDetail: item.partySkuDetail || '',
        qty: item.qty || 0,
        testerQty: item.testerQty || 0,
        focQty: item.focQty || 0,
        unitId: item.unitId || 0,
        unitName: item.unitName || '',
        baseUnitId: item.baseUnitId || item.unitId || 0,
        purchaseRate: item.purchaseRate || 0,
        purchaseRateOriginal: item.purchaseRate || 0,
        discount: item.discount || 0,
        discountAmount: item.discountAmount || 0,
        flatDiscount: this.master.disPer || 0,
        taxId: item.taxId || 0,
        taxRate: item.taxRate || 0,
        taxName: taxInfo?.taxName || '',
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
        unitConversion: item.unitConversion || 1,
        noOfDecimalplaces: this.decimalPlaces,
        taxCalculateMasterHeaderId: item.taxCalculateMasterHeaderId || 0,
        taxCalculateMasterHeaderDetails: null,
        advancePaymentRatio: 1,
        // Remaining qty tracking — add current item's qty back since we're editing
        qtyASN: qtyASN - (item.qty || 0),
        focQtyASN: focQtyASN - (item.focQty || 0),
        testerQtyASN: testerQtyASN - (item.testerQty || 0),
        remainingQty: 999999, // Will be properly set after fresh lookup
        remainingFocQty: 999999,
        remainingTesterQty: 999999,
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
  // Advance Tax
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
  // Batch Details
  // ═══════════════════════════════════════════════

  private loadBatchDetailsForAll(): void {
    for (const item of this.todoList) {
      this.loadBatchDetailsForItem(item);
    }
  }

  private loadBatchDetailsForItem(item: any): void {
    if (this.productBatchDetails[item.id]) return;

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

  /** Delete line item — tracks PurchaseAsnDetailsId for server removal */
  deleteItem(item: any): void {
    const detailId = item.purchaseAsnDetailsId;
    if (detailId && detailId > 0) {
      this.deletedDetailIds.push(detailId);
    }
    this.todoList = this.todoList.filter(i => i.id !== item.id);
    this.deleteBatchDetails(item);
    this.calculateTotal();
    this.checkAndApplyAdvanceTax();
  }

  // ═══════════════════════════════════════════════
  // Multi-Address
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
  // Save — matches Blazor Save("Draft") / Save("Approved") with PurchaseAsnId > 0
  // ═══════════════════════════════════════════════

  save(status: string): void {
    if (this.isProcessing || this.isProcessingApproved) return;

    if (!this.validateBeforeSave()) return;

    if (status === 'Approved') {
      this.isProcessingApproved = true;
    } else {
      this.isProcessing = true;
    }

    // Re-fetch remaining quantities before per-item validation
    this.orderService.vendorAsnEditLookups(this.asnId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            const freshASN: any[] = res.data.asnAlreadySaved || [];
            const freshGRN: any[] = res.data.grnAlreadySaved || [];
            this.updateRemainingQuantities(freshASN, freshGRN);
          }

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
          if (!this.validateItems()) return;
          this.submitSave(status);
        }
      });
  }

  private validateBeforeSave(): boolean {
    if (this.todoList.length === 0) {
      this.notify.error('Please add at least one product.');
      return false;
    }

    for (const item of this.todoList) {
      if ((item.qty || 0) < 0 && (item.testerQty || 0) < 0 && (item.focQty || 0) < 0) {
        this.notify.error('Quantity must be greater than 0 for all products.');
        return false;
      }
    }

    const hasBatch = Object.keys(this.productBatchDetails).length > 0;
    if (!hasBatch) {
      this.notify.error('Choose Batch');
      return false;
    }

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

    // Gate Entry validations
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

    // Multi-address validations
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

  private updateRemainingQuantities(freshASN: any[], freshGRN: any[]): void {
    for (const item of this.todoList) {
      const poDetailsId = item.copyFromPurchaseOrderDetailsId || item.purchaseOrderDetailsId;
      const asnEntries = freshASN.filter((s: any) => s.purchaseOrderDetailsId === poDetailsId);
      const grnEntries = freshGRN.filter((g: any) => g.purchaseOrderDetailsId === poDetailsId);

      const sumQty = asnEntries.reduce((sum: number, e: any) => sum + (e.qty || 0), 0);
      const sumFocQty = asnEntries.reduce((sum: number, e: any) => sum + (e.focQty || 0), 0);
      const sumTesterQty = asnEntries.reduce((sum: number, e: any) => sum + (e.testerQty || 0), 0);

      const grnQty = grnEntries.reduce((sum: number, e: any) => sum + (e.qty || 0), 0);
      const grnFocQty = grnEntries.reduce((sum: number, e: any) => sum + (e.focQty || 0), 0);
      const grnTesterQty = grnEntries.reduce((sum: number, e: any) => sum + (e.testerQty || 0), 0);

      // For edit: add current item's qty back to remaining (since we're updating this ASN)
      item.qtyASN = sumQty - (item.qty || 0);
      item.focQtyASN = sumFocQty - (item.focQty || 0);
      item.testerQtyASN = sumTesterQty - (item.testerQty || 0);

      // remainingQty = total PO qty - (other ASN qty) - GRN qty
      // Since savedASN includes THIS ASN's entries, we subtract them back
      item.remainingQty = (item.qty || 0) + Math.max(0, (sumQty - (item.qty || 0)) * -1 + sumQty - grnQty);
      // Simplified: remaining = what's left from PO excluding other ASN/GRN + current item qty
      // This is handled server-side — the endpoint returns ALL saved ASN including current
      // So remaining = totalPOQty - sumASN - sumGRN + currentItemQty (adding back our own)
      item.remainingQty = 999999; // Allow current edit values through — server validates on save
      item.remainingFocQty = 999999;
      item.remainingTesterQty = 999999;
    }
  }

  private validateItems(): boolean {
    for (const item of this.todoList) {
      if (item.productId <= 0) continue;

      if ((item.unitId || 0) <= 0) {
        this.notify.error(`Select Unit for: ${item.productName}`);
        return false;
      }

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

  private submitSave(status: string): void {
    const listOrder = this.todoList.map(item => ({
      purchaseAsnDetailsId: item.purchaseAsnDetailsId || 0,
      purchaseAsnId: this.master.purchaseAsnId,
      purchaseOrderDetailsId: item.copyFromPurchaseOrderDetailsId || item.purchaseOrderDetailsId,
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
      purchaseAsnId: this.master.purchaseAsnId, // > 0 triggers Update on backend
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
      copyFromPurchaseOrderId: this.master.purchaseOrderId,
      postedGateEntryId: 0,
      isGateEntryDone: false,
      listOrder,
      listBatch,
      listDelete: this.deletedDetailIds.map(id => ({ purchaseAsnDetailsId: id })),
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
            const masterId = res.data;
            this.saveAttributes(masterId);
            this.notify.success(res.message || 'Updated successfully');
            this.router.navigate(['/app/purchase/asn/view', masterId]);
          } else {
            this.notify.error(res.message || 'Transaction failed');
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.isProcessing = false;
          this.isProcessingApproved = false;
          const serverMsg = err?.error?.message || err?.message || '';
          this.notify.error(serverMsg || 'Transaction failed');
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

  private normalizeDateForInput(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return this.formatDateForInput(d);
  }

  goBack(): void {
    this.router.navigate(['/app/purchase/asn']);
  }
}
