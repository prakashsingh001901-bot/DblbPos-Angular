import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { IndentService } from '../../services/indent.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import { DimensionSelectorComponent } from '@shared/components/dimension-selector/dimension-selector.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';

interface IndentLineItem {
  id: number;
  indentLineId: number;
  productId: number;
  productName: string;
  qty: number;
  unitId: number;
  unitName: string;
  binId: number;
  bincode: string;
  proposedVendorId: number;
  vendorName: string;
  purchaseRate: number;
  totalAmount: number;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalplaces: number;
  taxCalculateMasterHeaderId: number;
  type: string;
  nonInventory: boolean;
}

/**
 * Indent Add — matches Blazor IndentAdd.razor
 *
 * Form fields: IndentNo (readonly), IndentDate, Warehouse*, ReferenceNo, RequiredDate*≥IndentDate,
 *              Dimension (conditional), Priority* (Normal/Urgent/Blocker)
 * Product search dropdown → line items table with Qty, Unit, Bin, Vendor, Amount, Total, Delete
 * Dimension Set accordion (conditional), Header/Footer Attribute accordions
 * Comments textarea, Totals (SubTotal, Total, RoundOff, GrandTotal)
 * Buttons: Cancel, Draft, Save (Submitted)
 */
@Component({
  selector: 'app-indent-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, DimensionSelectorComponent, AttributeAccordionComponent],
  templateUrl: './indent-add.component.html',
  styleUrls: ['./indent-add.component.scss']
})
export class IndentAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;

  // Master fields — matches Blazor IndentHeader
  master: any = {
    indentId: 0,
    indentNo: '',
    serialNo: '',
    voucherTypeId: 0,
    indentDate: '',
    warehouseId: 0,
    referenceNo: '',
    requiredDate: '',
    priority: '',
    comment: '',
    totalAmount: 0,
    netAmounts: 0,
    totalTax: 0,
    roundOff: 0,
    grandTotal: 0,
    enableDimension: false,
    dimensionCategoryNameId: 0,
    dimensionCategoryName: '',
    dimensionSetId: 0,
    financialYearId: 0,
    employeeId: 0,
    managerId: 0,
    status: '',
    listDimensions: [] as any[],
    listIndentLine: [] as any[],
    listDelete: [] as any[]
  };

  // Lookups
  warehouses: any[] = [];
  units: any[] = [];
  suppliers: any[] = [];
  products: any[] = [];
  bins: any[] = [];
  dimensionList: any[] = [];
  attributes: any[] = [];

  // Line items — matches Blazor TodoList
  todoList: IndentLineItem[] = [];

  // Company
  company: any = {};

  // Employee
  employee: any = null;

  // Priority dropdown — matches Blazor PriorityList
  priorityList = [
    { text: 'Normal', value: 'Normal' },
    { text: 'Urgent', value: 'Urgent' },
    { text: 'Blocker', value: 'Blocker' }
  ];

  // Product search columns for searchable-select
  productColumns: ColumnDef[] = [
    { field: 'skuNo', header: 'SKU', width: '120px' },
    { field: 'productName', header: 'Product Name', width: '200px' },
    { field: 'currentStock', header: 'Stock', width: '80px' },
    { field: 'type', header: 'Type', width: '80px' }
  ];

  // Bin columns for searchable-select
  binColumns: ColumnDef[] = [
    { field: 'code', header: 'Code', width: '100px' },
    { field: 'binType', header: 'Type', width: '100px' }
  ];

  get headerAttributes(): any[] {
    return (this.attributes || [])
      .filter((a: any) => a.printArea === 'Header')
      .sort((a: any, b: any) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0));
  }

  get footerAttributes(): any[] {
    return (this.attributes || [])
      .filter((a: any) => a.printArea === 'Footer')
      .sort((a: any, b: any) => (a.sequenceNo ?? 0) - (b.sequenceNo ?? 0));
  }

  constructor(
    private indentService: IndentService,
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

  // ═══════════════════════════════════════════════
  // Data Loading — matches Blazor LoadData()
  // ═══════════════════════════════════════════════

  private loadFormData(): void {
    this.isLoadingPage = true;
    this.indentService.getFormLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            const d = res.data;
            this.company = d.company ?? {};
            this.warehouses = d.warehouses ?? [];
            this.units = d.units ?? [];
            this.suppliers = d.suppliers ?? [];
            this.products = d.products ?? [];
            this.bins = d.bins ?? [];
            this.dimensionList = d.dimensions ?? [];
            this.attributes = d.attributes ?? [];
            this.employee = d.employee;

            this.master.indentNo = d.indentNo ?? '';
            this.master.serialNo = d.serialNo ?? '';
            this.master.voucherTypeId = d.voucherTypeId ?? 0;
            this.master.warehouseId = d.defaultWarehouseId > 0
              ? d.defaultWarehouseId
              : (this.company.warehouseId ?? 0);
            this.master.indentDate = this.toISODate(new Date());
            this.master.employeeId = this.employee?.employeeId ?? 0;
            this.master.managerId = this.employee?.managerId ?? 0;

            // Load dimension config — matches Blazor LoadDimensions()
            this.loadDimensions();
          }
          this.isLoadingPage = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoadingPage = false;
          this.notify.error('Failed to load form data');
          this.cdr.detectChanges();
        }
      });
  }

  // ═══════════════════════════════════════════════
  // Warehouse Change — matches Blazor HandleWarehouseSelectionChange
  // ═══════════════════════════════════════════════

  onWarehouseChange(): void {
    if (!this.master.warehouseId) return;
    this.indentService.getWarehouseProducts(this.master.warehouseId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res.success && res.data) {
            this.products = res.data.products ?? [];
            this.bins = res.data.bins ?? [];
            this.attributes = res.data.attributes ?? [];

            // Load dimension config — matches Blazor HandleWarehouseSelectionChange → LoadDimensions()
            if (res.data.enablePurchaseDimension) {
              this.master.enableDimension = true;
              this.master.dimensionCategoryNameId = res.data.purchaseDimensionCategoryNameId ?? 0;
              this.dimensionList = [];
              this.master.listDimensions = [];
            } else {
              this.master.enableDimension = false;
              this.master.dimensionCategoryNameId = 0;
              this.dimensionList = [];
              this.master.listDimensions = [];
            }
          }
          this.cdr.detectChanges();
        }
      });
  }

  // ═══════════════════════════════════════════════
  // Product Selection — matches Blazor OnChange()
  // ═══════════════════════════════════════════════

  selectedProductId = 0;

  onProductSelect(): void {
    if (!this.selectedProductId) return;

    const product = this.products.find((p: any) => p.productId === this.selectedProductId);
    if (!product) { this.selectedProductId = 0; return; }

    // Duplicate check — matches Blazor
    if (this.todoList.some(item => item.productId === product.productId)) {
      this.notify.error('This product is already added.');
      this.selectedProductId = 0;
      return;
    }

    const newItem: IndentLineItem = {
      id: (this.todoList.length > 0 ? Math.max(...this.todoList.map(x => x.id)) : 0) + 1,
      indentLineId: 0,
      productId: product.productId,
      productName: product.productName,
      qty: 1,
      unitId: product.unitId ?? 0,
      unitName: product.unitName ?? '',
      binId: 0,
      bincode: '',
      proposedVendorId: 0,
      vendorName: '',
      purchaseRate: product.purchaseRate ?? 0,
      totalAmount: Math.round((1 * (product.purchaseRate ?? 0)) * 100) / 100,
      baseUnitId: product.baseUnitId ?? product.unitId ?? 0,
      unitConversion: 1,
      noOfDecimalplaces: 2,
      taxCalculateMasterHeaderId: 0,
      type: product.type ?? '',
      nonInventory: product.nonInventory ?? false
    };

    this.todoList.push(newItem);
    this.calculateTotals();
    this.selectedProductId = 0;
    this.cdr.detectChanges();
  }

  // ═══════════════════════════════════════════════
  // Line Item Editing — matches Blazor editItem()
  // ═══════════════════════════════════════════════

  onEditItem(item: IndentLineItem): void {
    if (item.qty > 0 && item.purchaseRate > 0) {
      item.totalAmount = Math.round(item.qty * item.purchaseRate * 100) / 100;
    } else {
      item.totalAmount = 0;
    }
    this.calculateTotals();
  }

  onUnitChange(item: IndentLineItem): void {
    const unit = this.units.find((u: any) => u.unitId === item.unitId);
    item.unitName = unit?.unitName ?? '';
    this.onEditItem(item);
  }

  onBinChange(item: IndentLineItem): void {
    const bin = this.bins.find((b: any) => b.binId === item.binId);
    item.bincode = bin?.code ?? '';
  }

  onVendorChange(item: IndentLineItem): void {
    const vendor = this.suppliers.find((s: any) => s.ledgerId === item.proposedVendorId);
    item.vendorName = vendor?.ledgerName ?? '';
  }

  // ═══════════════════════════════════════════════
  // Delete Item — matches Blazor deleteItem()
  // ═══════════════════════════════════════════════

  deleteItem(item: IndentLineItem): void {
    this.todoList = this.todoList.filter(x => x.id !== item.id);
    this.calculateTotals();
  }

  // ═══════════════════════════════════════════════
  // Calculate Totals — matches Blazor CalculateTotal()
  // ═══════════════════════════════════════════════

  private calculateTotals(): void {
    let totalAmount = 0;
    for (const item of this.todoList) {
      totalAmount += item.totalAmount ?? 0;
    }
    this.master.totalAmount = Math.round(totalAmount * 100) / 100;
    this.master.netAmounts = this.master.totalAmount;
    this.master.totalTax = 0;
    this.master.grandTotal = Math.round(this.master.totalAmount * 100) / 100;
    this.master.roundOff = 0;
  }

  // ═══════════════════════════════════════════════
  // Dimension — uses shared DimensionSelectorComponent
  // ═══════════════════════════════════════════════

  /** Matches Blazor LoadDimensions() — checks selected warehouse for EnablePurchaseDimension */
  private loadDimensions(): void {
    const wh = this.warehouses.find((w: any) => w.warehouseId === this.master.warehouseId);
    if (wh && wh.enablePurchaseDimension) {
      this.master.dimensionCategoryNameId = wh.purchaseDimensionCategoryNameId ?? 0;
      this.master.enableDimension = true;
    } else {
      this.dimensionList = [];
      this.master.dimensionCategoryNameId = 0;
      this.master.enableDimension = false;
      this.master.listDimensions = [];
    }
  }

  onDimensionCategoryChange(): void {
    this.master.listDimensions = [];
    this.cdr.detectChanges();
  }

  /** Called by shared DimensionSelectorComponent when user selects a dimension */
  onDimensionChanged(dimensions: any[]): void {
    this.master.listDimensions = dimensions;
  }

  /** Called by shared DimensionSelectorComponent when categories are loaded */
  onDimensionCategoriesLoaded(categories: any[]): void {
    this.dimensionList = categories;
  }

  // ═══════════════════════════════════════════════
  // Save — matches Blazor Save(string status) exactly
  // ═══════════════════════════════════════════════

  save(status: string): void {
    if (!this.permissions.require('Indent', 'add')) return;

    // Dimension category name resolution
    const selectedDimCat = this.dimensionList.find(
      (d: any) => d.attributeCategoryNameID === this.master.dimensionCategoryNameId
    );
    this.master.dimensionCategoryName = selectedDimCat?.attributeCategoryName ?? '';

    // Validation chain — matches Blazor exactly
    if (!this.employee || !this.employee.employeeId || this.employee.employeeId <= 0) {
      this.notify.error('User is not an Employee.');
      return;
    }
    if (!this.master.indentDate) {
      this.notify.error('Please select Indent Date.');
      return;
    }
    if (!this.master.requiredDate) {
      this.notify.error('Please select Required Date.');
      return;
    }
    if (this.master.requiredDate < this.master.indentDate) {
      this.notify.error('Expected Required Date cannot be earlier than Indent Date.');
      return;
    }
    if (!this.master.priority) {
      this.notify.error('Select Priority.');
      return;
    }
    if (this.master.enableDimension && (!this.master.dimensionCategoryNameId || this.master.dimensionCategoryNameId <= 0)) {
      this.notify.error('Choose Dimension');
      return;
    }
    if (this.master.enableDimension && (!this.master.listDimensions || this.master.listDimensions.length === 0)) {
      this.notify.error('Select Dimension Id from Dimension Tab');
      return;
    }

    // Mandatory attribute check — matches Blazor CheckIsMandatoryAttribute
    for (const attr of (this.attributes || [])) {
      if (attr.isMandatory && !attr.defaultValue) {
        this.notify.error(`Mandatory Attribute Value For: ${attr.attributeName}`);
        return;
      }
    }

    if (!this.todoList || this.todoList.length === 0) {
      this.notify.error('Add at least 1 product');
      return;
    }
    if (!this.master.warehouseId || this.master.warehouseId === 0) {
      this.notify.error('Choose Warehouse');
      return;
    }

    // Per-product validation — matches Blazor foreach validation
    const lineItems: any[] = [];
    for (const item of this.todoList) {
      if (item.productId > 0) {
        if (item.qty <= 0) {
          this.notify.error('Quantity must be greater than 0 for all products.');
          return;
        }
        if (!item.unitId || item.unitId <= 0) {
          this.notify.error(`Select Unit for: ${item.productName}`);
          return;
        }
        if (!item.proposedVendorId || item.proposedVendorId <= 0) {
          this.notify.error(`Choose Proposed Vendor for Product: ${item.productName}`);
          return;
        }
        if (!item.binId || item.binId <= 0) {
          this.notify.error(`Choose To Bin for Product: ${item.productName}`);
          return;
        }

        lineItems.push({
          toBinId: item.binId,
          productId: item.productId,
          quantity: item.qty,
          rate: item.purchaseRate,
          amount: item.totalAmount,
          unitId: item.unitId,
          rowId: item.id,
          taxCalculateMasterHeaderId: item.taxCalculateMasterHeaderId,
          baseUnitId: item.baseUnitId,
          unitConversion: item.unitConversion,
          noOfDecimalPlaces: item.noOfDecimalplaces,
          proposedVendorId: item.proposedVendorId
        });
      }
    }

    // Clean dimension details before sending — server sets TenantId via FixDimensionTenantIds
    const cleanedDimensions = (this.master.listDimensions || []).map((dim: any) => ({
      ...dim,
      dimensionDetails: (dim.dimensionDetails || []).map((d: any) => ({
        ...d,
        attributeValuesList: null
      }))
    }));

    // Build save model
    const saveModel = {
      ...this.master,
      status,
      employeeId: this.employee.employeeId,
      managerId: this.employee.managerId,
      dimensionSetId: this.master.listDimensions?.[0]?.dimensionId ?? 0,
      listDimensions: cleanedDimensions,
      listIndentLine: lineItems,
      listBatch: []
    };

    this.isProcessing = true;
    this.indentService.save(saveModel)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isProcessing = false;
          if (res.success && res.data > 0) {
            this.notify.success('Saved successfully');
            this.router.navigate(['/app/indent/view', res.data]);
          } else {
            this.notify.error(res.message || 'Transaction failed');
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          this.isProcessing = false;
          const msg = err?.error?.message;
          if (msg) {
            this.notify.error(msg);
          }
          this.cdr.detectChanges();
        }
      });
  }

  // ═══════════════════════════════════════════════
  // Utilities
  // ═══════════════════════════════════════════════

  private toISODate(d: Date): string {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
