import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { BillOfMaterialService } from '../../services/bill-of-material.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';

interface BomLineItem {
  id: number;
  bomType: string;
  bomComments: string;
  productId: number;
  productName: string;
  skuNo: string;
  unitId: number;
  unitName: string;
  qty: number;
  purchaseRate: number;
  amount: number;
  issueBinId: number;
  binId: number;
  copyFromBomDetailsId: number;
  bomDetailsId: number;
}

@Component({
  selector: 'app-bill-of-material-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, AttributeAccordionComponent],
  templateUrl: './bill-of-material-edit.component.html',
  styleUrls: ['./bill-of-material-edit.component.scss']
})
export class BillOfMaterialEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;
  notFound = false;
  bomMasterId = 0;

  // Master
  master: any = {
    bomMasterId: 0,
    bomNo: '',
    productId: 0,
    warehouseId: 0,
    warehouseName: '',
    isActive: true,
    remarks: '',
    grandTotal: 0,
    binId: 0,
    preparationInDays: 0
  };

  // Lookups
  warehouses: any[] = [];
  warehouseOptions: SelectOption[] = [];
  products: any[] = [];
  productOptions: any[] = [];
  productColumns: ColumnDef[] = [
    { field: 'productName', header: 'Product Name', width: '180px' },
    { field: 'skuNo', header: 'SKU No', width: '100px' },
    { field: 'currentStock', header: 'Stock', width: '70px' }
  ];
  assembledItemOptions: any[] = [];
  assembledItemColumns: ColumnDef[] = [
    { field: 'productName', header: 'Product Name', width: '180px' },
    { field: 'skuNo', header: 'SKU No', width: '100px' }
  ];
  units: any[] = [];
  unitOptions: SelectOption[] = [];
  bins: any[] = [];
  binOptions: SelectOption[] = [];
  binColumns: ColumnDef[] = [
    { field: 'code', header: 'Code', width: '100px' },
    { field: 'binType', header: 'Type', width: '80px' }
  ];
  assemblyBins: any[] = [];
  assemblyBinOptions: SelectOption[] = [];

  bomTypeOptions: SelectOption[] = [
    { value: 'Procedure', label: 'Procedure' },
    { value: 'Product', label: 'Product' },
    { value: 'Scrap', label: 'Scrap' }
  ];

  isAdvancedWarehouse = false;
  noOfDecimal = 2;

  // Line items
  lineItems: BomLineItem[] = [];
  private lineCounter = 0;
  deletedDetailIds: number[] = [];

  // Attributes
  attributes: any[] = [];

  constructor(
    private bomService: BillOfMaterialService,
    private notify: NotificationService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.bomMasterId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (this.bomMasterId <= 0) {
      this.notFound = true;
      this.isLoadingPage = false;
      return;
    }
    this.loadFormLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadFormLookups(): void {
    this.bomService.getFormLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? res;
        this.noOfDecimal = d.noOfDecimal ?? 2;
        this.warehouses = d.warehouses ?? [];
        this.warehouseOptions = this.warehouses.map((w: any) => ({ value: w.warehouseId, label: w.name }));
        this.units = d.units ?? [];
        this.unitOptions = this.units.map((u: any) => ({ value: u.unitId, label: u.unitName }));

        this.loadBomData();
      },
      error: () => {
        this.isLoadingPage = false;
        this.notify.error('Failed to load form data.');
      }
    });
  }

  private loadBomData(): void {
    this.bomService.getById(this.bomMasterId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (!res?.success || !res.data) {
          this.notFound = true;
          this.isLoadingPage = false;
          return;
        }
        const m = res.data.master;
        const details = res.data.details ?? [];

        this.master = {
          bomMasterId: m.bomMasterId,
          bomNo: m.bomNo,
          productId: m.productId,
          warehouseId: m.warehouseId,
          warehouseName: m.warehouseName ?? '',
          isActive: m.isActive,
          remarks: m.remarks ?? '',
          grandTotal: m.grandTotal ?? 0,
          binId: m.binId ?? 0,
          preparationInDays: m.preparationInDays ?? 0
        };

        // Set warehouse context
        this.applyWarehouseContext(this.master.warehouseId);

        // Load bins
        this.bomService.getBinsByWarehouse(this.master.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
          next: (bRes: any) => {
            const bd = bRes?.data ?? {};
            this.bins = bd.bins ?? [];
            this.binOptions = this.bins.map((b: any) => ({ value: b.binId, label: b.code, _raw: b }));
            this.assemblyBins = bd.assemblyBins ?? [];
            this.assemblyBinOptions = this.assemblyBins.map((b: any) => ({ value: b.binId, label: b.code, _raw: b }));
            this.cdr.detectChanges();
          }
        });

        // Load products
        this.bomService.getProductsByWarehouse(this.master.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
          next: (pRes: any) => {
            this.products = pRes?.data ?? [];
            this.productOptions = this.products.map((p: any) => ({
              value: p.productId, label: p.productName, _raw: p
            }));
            this.assembledItemOptions = [...this.productOptions];
            this.cdr.detectChanges();
          }
        });

        // Populate line items
        this.lineItems = details.map((d: any, idx: number) => ({
          id: idx + 1,
          bomType: d.bomType ?? 'Product',
          bomComments: d.bomComments ?? '',
          productId: d.productId,
          productName: d.productName ?? '',
          skuNo: d.skuNo ?? '',
          unitId: d.unitId,
          unitName: d.unitName ?? '',
          qty: d.qty ?? 0,
          purchaseRate: d.purchaseRate ?? 0,
          amount: d.amount ?? 0,
          issueBinId: d.issueBinId ?? 0,
          binId: d.binId ?? 0,
          copyFromBomDetailsId: d.copyFromBomDetailsId ?? 0,
          bomDetailsId: d.bomDetailsId ?? 0
        }));
        this.lineCounter = this.lineItems.length;

        this.calculateTotal();

        // Load attributes for edit
        this.loadAttributesForEdit();

        this.isLoadingPage = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notFound = true;
        this.isLoadingPage = false;
      }
    });
  }

  // ── Warehouse change ──
  onWarehouseChange(): void {
    if (!this.master.warehouseId) {
      this.master.binId = 0;
      this.isAdvancedWarehouse = false;
      return;
    }
    this.applyWarehouseContext(this.master.warehouseId);

    // Load products
    this.bomService.getProductsByWarehouse(this.master.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        this.products = res?.data ?? [];
        this.productOptions = this.products.map((p: any) => ({
          value: p.productId, label: p.productName, _raw: p
        }));
        this.assembledItemOptions = [...this.productOptions];
        this.cdr.detectChanges();
      }
    });

    // Load bins
    this.bomService.getBinsByWarehouse(this.master.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        const d = res?.data ?? {};
        this.bins = d.bins ?? [];
        this.binOptions = this.bins.map((b: any) => ({ value: b.binId, label: b.code, _raw: b }));
        this.assemblyBins = d.assemblyBins ?? [];
        this.assemblyBinOptions = this.assemblyBins.map((b: any) => ({ value: b.binId, label: b.code, _raw: b }));
        this.cdr.detectChanges();
      }
    });

    // Load attributes
    this.loadAttributesForEdit();
  }

  private applyWarehouseContext(warehouseId: number): void {
    const wh = this.warehouses.find((w: any) => w.warehouseId === warehouseId);
    this.master.warehouseName = wh?.name ?? '';
    this.isAdvancedWarehouse = !!wh?.warehouseMethod && wh.warehouseMethod !== 'Basic';
  }

  private loadAttributesForEdit(): void {
    if (this.master.warehouseId > 0) {
      this.bomService.getAttributesForEdit(this.master.warehouseId, this.bomMasterId).pipe(takeUntil(this.destroy$)).subscribe({
        next: (res: any) => {
          this.attributes = (res?.data ?? []).map((a: any) => ({
            ...a,
            attributeValues: a.attributeValues ?? []
          }));
          this.cdr.detectChanges();
        }
      });
    } else {
      this.attributes = [];
    }
  }

  // ── Line item management ──
  addEmptyLine(): void {
    this.lineCounter++;
    this.lineItems.push({
      id: this.lineCounter,
      bomType: '',
      bomComments: '',
      productId: 0,
      productName: '',
      skuNo: '',
      unitId: 0,
      unitName: '',
      qty: 0,
      purchaseRate: 0,
      amount: 0,
      issueBinId: 0,
      binId: 0,
      copyFromBomDetailsId: 0,
      bomDetailsId: 0
    });
  }

  removeLine(index: number): void {
    const item = this.lineItems[index];
    if (item.bomDetailsId > 0) {
      this.deletedDetailIds.push(item.bomDetailsId);
    }
    this.lineItems.splice(index, 1);
    this.calculateTotal();
  }

  // ── BomType change ──
  onBomTypeChange(line: BomLineItem): void {
    if (line.bomType === 'Procedure') {
      line.productId = 0;
      line.productName = '';
      line.unitId = 0;
      line.qty = 0;
      line.purchaseRate = 0;
      line.amount = 0;
      line.issueBinId = 0;
      line.binId = 0;
    }
    this.calculateTotal();
  }

  // ── Product change ──
  onProductChange(line: BomLineItem): void {
    if (!line.productId) {
      line.productName = '';
      line.unitId = 0;
      line.qty = 0;
      line.purchaseRate = 0;
      line.amount = 0;
      line.issueBinId = 0;
      line.binId = 0;
      this.calculateTotal();
      return;
    }
    const prod = this.products.find((p: any) => p.productId === line.productId);
    if (prod) {
      line.productName = prod.productName;
      line.skuNo = prod.skuNo ?? '';
      line.qty = 1;
      line.purchaseRate = prod.purchaseRate ?? 0;
      line.unitId = prod.unitId ?? 0;
      line.unitName = prod.unitName ?? '';
      this.calculateLineAmount(line);
      this.calculateTotal();
    }
    this.cdr.detectChanges();
  }

  // ── Qty / Rate change ──
  onQtyChange(line: BomLineItem): void {
    this.calculateLineAmount(line);
    this.calculateTotal();
  }

  onRateChange(line: BomLineItem): void {
    this.calculateLineAmount(line);
    this.calculateTotal();
  }

  private calculateLineAmount(line: BomLineItem): void {
    line.amount = Math.round((line.qty ?? 0) * (line.purchaseRate ?? 0) * 100) / 100;
  }

  private calculateTotal(): void {
    this.master.grandTotal = this.lineItems.reduce((sum, l) => sum + (l.amount ?? 0), 0);
    this.master.grandTotal = Math.round(this.master.grandTotal * 100) / 100;
  }

  // ── Save (Update) ──
  async save(): Promise<void> {
    if (this.isProcessing) return;

    if (!this.checkMandatoryAttributes()) return;

    if (!this.lineItems.length) {
      this.notify.error('Add at least 1 product.');
      return;
    }
    if (!this.master.productId) {
      this.notify.error('Choose Assembled Item.');
      return;
    }
    if (!this.master.warehouseId) {
      this.notify.error('Choose Warehouse.');
      return;
    }

    this.isProcessing = true;
    try {
      // Active check
      const activeRes: any = await this.bomService.checkActiveExists({
        bomMasterId: this.master.bomMasterId,
        productId: this.master.productId,
        isActive: this.master.isActive
      }).toPromise();

      if (!this.master.isActive && !activeRes?.data?.exists) {
        this.notify.error('At least one record for this product must remain active.');
        this.isProcessing = false;
        return;
      }

      // Bin validation for advanced warehouse
      if (this.isAdvancedWarehouse) {
        if (this.master.binId <= 0) {
          this.notify.error('Choose Bin.');
          this.isProcessing = false;
          return;
        }
        const binCheck: any = await this.bomService.checkBin(this.master.binId).toPromise();
        if (!binCheck?.data?.exists) {
          this.notify.error('Header Bin not found in Bin Master.');
          this.isProcessing = false;
          return;
        }
        if (binCheck?.data?.blocked) {
          this.notify.error('Header Bin is blocked.');
          this.isProcessing = false;
          return;
        }
      }

      // Validate lines
      const details: any[] = [];
      for (const item of this.lineItems) {
        if (item.bomType !== 'Procedure' && item.productId <= 0) {
          this.notify.error('Select Product when Type is: ' + (item.bomType || 'Product'));
          this.isProcessing = false;
          return;
        }
        if (item.productId > 0 && item.productId === this.master.productId) {
          this.notify.error('Assembled Item and Line Product cannot be same.');
          this.isProcessing = false;
          return;
        }
        if (item.productId > 0 && this.isAdvancedWarehouse) {
          if (item.issueBinId <= 0) {
            this.notify.error('Choose From Issue Bin for Product: ' + item.productName);
            this.isProcessing = false;
            return;
          }
          const issueBinCheck: any = await this.bomService.checkBin(item.issueBinId).toPromise();
          if (!issueBinCheck?.data?.exists) {
            this.notify.error('From Issue Bin not found in Bin Master for Item: ' + item.productName);
            this.isProcessing = false;
            return;
          }
          if (issueBinCheck?.data?.blocked) {
            this.notify.error('From Issue Bin is blocked for Item: ' + item.productName);
            this.isProcessing = false;
            return;
          }
          if (item.binId <= 0) {
            this.notify.error('Choose Bin for Product: ' + item.productName);
            this.isProcessing = false;
            return;
          }
          const itemBinCheck: any = await this.bomService.checkBin(item.binId).toPromise();
          if (!itemBinCheck?.data?.exists) {
            this.notify.error('Bin not found in Bin Master for Item: ' + item.productName);
            this.isProcessing = false;
            return;
          }
          if (itemBinCheck?.data?.blocked) {
            this.notify.error('Bin is blocked for Item: ' + item.productName);
            this.isProcessing = false;
            return;
          }
        }

        let bomType = item.bomType;
        if (!bomType && item.productId === 0) bomType = 'Procedure';
        if (!bomType && item.productId > 0) bomType = 'Product';

        details.push({
          bomDetailsId: item.bomDetailsId,
          productId: item.productId,
          qty: item.qty,
          unitId: item.unitId,
          rate: item.purchaseRate,
          amount: item.amount,
          bomType: bomType,
          bomComments: item.bomComments,
          issueBinId: item.issueBinId,
          binId: item.binId,
          copyFromBomDetailsId: item.copyFromBomDetailsId
        });
      }

      const payload: any = {
        bomMasterId: this.master.bomMasterId,
        productId: this.master.productId,
        warehouseId: this.master.warehouseId,
        warehouseName: this.master.warehouseName,
        isActive: this.master.isActive,
        remarks: this.master.remarks,
        grandTotal: this.master.grandTotal,
        binId: this.master.binId,
        preparationInDays: this.master.preparationInDays,
        details: details,
        deletedDetailIds: this.deletedDetailIds,
        attributes: this.buildAttributePayload()
      };

      this.bomService.update(payload).pipe(takeUntil(this.destroy$)).subscribe({
        next: (updateRes: any) => {
          this.isProcessing = false;
          if (updateRes?.success) {
            this.notify.success('Bill Of Material updated successfully.');
            this.router.navigate(['/app/bill-material']);
          } else {
            this.notify.error(updateRes?.message ?? 'Failed to update Bill Of Material.');
          }
        },
        error: () => {
          this.isProcessing = false;
          this.notify.error('Failed to update Bill Of Material.');
        }
      });
    } catch {
      this.isProcessing = false;
      this.notify.error('An error occurred during save.');
    }
  }

  private checkMandatoryAttributes(): boolean {
    for (const attr of this.attributes) {
      if (attr.isMandatory && !attr.defaultValue) {
        this.notify.error('Mandatory Attribute Value For: ' + attr.attributeName);
        return false;
      }
    }
    return true;
  }

  private buildAttributePayload(): any[] {
    return this.attributes.map((a: any) => ({
      attributeMasterDetailsId: a.attributeMasterDetailsId,
      attributeName: a.attributeName,
      attributeType: a.attributeType,
      defaultValue: a.defaultValue,
      isMandatory: a.isMandatory,
      isFixedValue: a.isFixedValue,
      printArea: a.printArea,
      sequenceNo: a.sequenceNo
    }));
  }
}
