import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, lastValueFrom } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { GateEntryService } from '../../services/gate-entry.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import { environment } from '@environments/environment';

/**
 * Quality Check Management — matches Blazor InboundQualityCheck.razor
 *
 * 3-column form:
 *  Col 1: Gate Entry No, Source, Party Name, Pass Bin, Fail Bin, Total Quantity, ASN No, UOM, Item Category
 *  Col 2: Type, Product, QC Status, Pass Quantity, Fail Quantity, QC Fail Reason, Item SKU, Item Description
 *  Col 3: Product Image, Pass Barcode (+create), Fail Barcode (+create), QC Comments, Item Brand, Warehouse
 */
@Component({
  selector: 'app-quality-check-manage',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './quality-check-manage.component.html',
  styleUrls: ['./quality-check-manage.component.scss']
})
export class QualityCheckManageComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;

  // ── Lookups ──
  gateEntries: any[] = [];
  reasons: any[] = [];
  products: any[] = [];
  barcodes: any[] = [];
  defaultWarehouseId = 0;
  qualityCheckNo = '';

  // ── Gate Entry multi-column dropdown ──
  gateEntryColumns: ColumnDef[] = [
    { field: 'text', header: 'Gate Entry No', width: '150px' },
    { field: 'partyName', header: 'Party Name', width: '200px' },
    { field: 'sourceNo', header: 'Source No', width: '150px' }
  ];

  // ── Product dropdown columns ──
  productColumns: ColumnDef[] = [
    { field: 'productName', header: 'Product', width: '250px' }
  ];

  // ── QtyType options ──
  qtyTypeOptions = [
    { text: 'Normal', value: 'Normal' },
    { text: 'Foc', value: 'Foc' },
    { text: 'Tester', value: 'Tester' }
  ];

  // ── Form model ──
  gateEntryNo = '';
  sourceDetailId = 0;
  qtyType = '';
  sourceDisplay = '';
  partyName = '';
  passBin = '';
  failBin = '';
  passBinId = 0;
  failBinId = 0;
  totalQtyDisplay = '';
  asnNo = '';
  itemUOM = '';
  itemCategory = '';
  productId = 0;
  productName = '';
  productImagePath = '';
  itemDescription: SafeHtml = '';
  itemDescriptionRaw = '';
  itemBrand = '';
  itemSkuNo = '';
  itemQty = 0;
  availableQtyForQc = 0;
  alreadyQcPassQty = 0;
  alreadyQcFailQty = 0;
  passQuantityFromTotal = '';
  failQuantityFromTotal = '';
  passQuantity = 0;
  failQuantity = 0;
  reasonCode: number | null = null;
  comments = '';
  barcode = '';
  failBarcode = '';
  batchId = 0;
  failBatchId = 0;
  warehouseId = 0;
  warehouseName = '';
  sourceType = '';
  sourceNo = '';
  partyType = '';
  partyId = 0;
  sourceMasterId = 0;
  unitId = 0;
  baseUnitId = 0;
  unitConversion = 0;
  noOfDecimalPlaces = 0;
  asnMasterId = 0;
  asnApplicableFor = '';
  expiryDate = '';

  // ── Barcode modal ──
  showBarcodeModal = false;
  barcodeApplicableFor = '';
  productBarcode: any = {};

  constructor(
    private gateEntryService: GateEntryService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private sanitizer: DomSanitizer
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Load Data ──
  loadData(): void {
    this.isLoadingPage = true;
    this.resetForm();
    this.gateEntryService.getQcLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.defaultWarehouseId = res.data.defaultWarehouseId;
            this.qualityCheckNo = res.data.qualityCheckNo;
            this.gateEntries = res.data.gateEntries || [];
            this.reasons = res.data.reasons || [];
          } else {
            this.notify.error(res?.message || 'Failed to load lookups');
          }
          this.isLoadingPage = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load quality check data');
          this.isLoadingPage = false;
          this.cdr.detectChanges();
        }
      });
  }

  // ── Gate Entry Selection ──
  onGateEntryChange(value: any): void {
    this.products = [];
    this.barcodes = [];
    this.resetProductFields();

    if (!this.gateEntryNo) return;

    this.gateEntryService.getQcGateEntryItems(this.gateEntryNo)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            const meta = res.data.metadata;
            this.products = res.data.items || [];
            this.sourceType = meta.sourceType || '';
            this.sourceNo = meta.sourceNo || '';
            this.sourceDisplay = (this.sourceType && this.sourceNo) ? `${this.sourceType} - ${this.sourceNo}` : '';
            this.partyName = meta.partyName || '';
            this.partyType = meta.partyType || '';
            this.sourceMasterId = meta.sourceMasterId || 0;
            this.passBin = meta.passBin || '';
            this.failBin = meta.failBin || '';
            this.passBinId = meta.passBinId || 0;
            this.failBinId = meta.failBinId || 0;
            this.warehouseId = meta.warehouseId || 0;
            this.warehouseName = meta.warehouseName || '';
            this.partyId = meta.partyId || 0;
            this.asnMasterId = meta.asnMasterId || 0;
            this.asnApplicableFor = meta.asnApplicableFor || '';
            this.asnNo = meta.asnNo || '';

            // Auto-select first available item (Normal > Foc > Tester)
            const normalItem = this.products.find((p: any) => p.availableQtyForQc > 0);
            const focItem = this.products.find((p: any) => p.availableFocQtyForQc > 0);
            const testerItem = this.products.find((p: any) => p.availableTesterQtyForQc > 0);

            if (normalItem) {
              this.qtyType = 'Normal';
              this.sourceDetailId = normalItem.detailId;
              this.onProductChange(null);
            } else if (focItem) {
              this.qtyType = 'Foc';
              this.sourceDetailId = focItem.detailId;
              this.onProductChange(null);
            } else if (testerItem) {
              this.qtyType = 'Tester';
              this.sourceDetailId = testerItem.detailId;
              this.onProductChange(null);
            }
          }
          this.cdr.detectChanges();
        },
        error: () => this.notify.error('Failed to load gate entry items')
      });
  }

  // ── QtyType Selection ──
  onQtyTypeChange(value: any): void {
    if (this.sourceDetailId <= 0) {
      this.notify.error('Select Product');
      return;
    }
    this.onProductChange(null);
  }

  // ── Product Selection ──
  onProductChange(value: any): void {
    if (!this.qtyType) {
      this.notify.error('Select Type');
      return;
    }

    const selected = this.products.find((p: any) => p.detailId === this.sourceDetailId);
    if (selected) {
      this.productId = selected.productId;
      this.productName = selected.productName;
      this.productImagePath = selected.imagePath || '';
      this.itemDescriptionRaw = selected.itemDescription || '';
      this.itemDescription = this.sanitizer.bypassSecurityTrustHtml(this.itemDescriptionRaw);
      this.itemUOM = selected.itemUOM || '';
      this.itemCategory = selected.itemCategory || '';
      this.itemBrand = selected.itemBrand || '';
      this.itemSkuNo = selected.itemSkuNo || '';
      this.unitId = selected.unitId || 0;
      this.baseUnitId = selected.baseUnitId || 0;
      this.unitConversion = selected.unitConversion || 0;
      this.noOfDecimalPlaces = selected.noOfDecimalPlaces || 0;

      if (this.qtyType === 'Normal') {
        this.itemQty = selected.itemQty;
        this.alreadyQcPassQty = selected.alreadyQcPassQty;
        this.alreadyQcFailQty = selected.alreadyQcFailQty;
        this.passQuantityFromTotal = `${selected.alreadyQcPassQty}/${selected.itemQty}`;
        this.failQuantityFromTotal = `${selected.alreadyQcFailQty}/${selected.itemQty}`;
        this.availableQtyForQc = selected.availableQtyForQc;
      } else if (this.qtyType === 'Foc') {
        this.itemQty = selected.itemFocQty;
        this.alreadyQcPassQty = selected.alreadyQcPassFocQty;
        this.alreadyQcFailQty = selected.alreadyQcFailFocQty;
        this.passQuantityFromTotal = `${selected.alreadyQcPassFocQty}/${selected.itemFocQty}`;
        this.failQuantityFromTotal = `${selected.alreadyQcFailFocQty}/${selected.itemFocQty}`;
        this.availableQtyForQc = selected.availableFocQtyForQc;
      } else if (this.qtyType === 'Tester') {
        this.itemQty = selected.itemTesterQty;
        this.alreadyQcPassQty = selected.alreadyQcPassTesterQty;
        this.alreadyQcFailQty = selected.alreadyQcFailTesterQty;
        this.passQuantityFromTotal = `${selected.alreadyQcPassTesterQty}/${selected.itemTesterQty}`;
        this.failQuantityFromTotal = `${selected.alreadyQcFailTesterQty}/${selected.itemTesterQty}`;
        this.availableQtyForQc = selected.availableTesterQtyForQc;
      }

      this.totalQtyDisplay = this.itemQty > 0 ? `${this.availableQtyForQc}/${this.itemQty}` : '';

      // Load barcodes for this product
      this.loadBarcodes();
    } else {
      this.clearProductFields();
    }
    this.cdr.detectChanges();
  }

  // ── Load Barcodes ──
  private loadBarcodes(): void {
    this.barcodes = [];
    this.barcode = '';
    this.failBarcode = '';
    this.batchId = 0;
    this.failBatchId = 0;

    if (this.productId <= 0) return;

    this.gateEntryService.getQcProductBarcodes(this.productId, this.warehouseId, this.passBinId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success) {
            this.barcodes = res.data.barcodes || [];
            const defaultBarcodeNo = res.data.defaultBarcodeNo;
            if (defaultBarcodeNo) {
              if (!this.barcode) {
                this.barcode = defaultBarcodeNo;
                this.onBarcodeChange(null);
              }
              if (!this.failBarcode) {
                this.failBarcode = defaultBarcodeNo;
                this.onFailBarcodeChange(null);
              }
            }
          }
          this.cdr.detectChanges();
        },
        error: () => this.notify.error('Failed to load barcodes')
      });
  }

  // ── Barcode Selection ──
  onBarcodeChange(value: any): void {
    if (!this.barcode || this.productId <= 0) {
      this.batchId = 0;
      return;
    }
    this.gateEntryService.getQcBatchId(this.productId, this.barcode)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.batchId = res?.success ? (res.batchId || 0) : 0;
          this.cdr.detectChanges();
        }
      });
  }

  onFailBarcodeChange(value: any): void {
    if (!this.failBarcode || this.productId <= 0) {
      this.failBatchId = 0;
      return;
    }
    this.gateEntryService.getQcBatchId(this.productId, this.failBarcode)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.failBatchId = res?.success ? (res.batchId || 0) : 0;
          this.cdr.detectChanges();
        }
      });
  }

  // ── Save Quality Check ──
  async onSave(): Promise<void> {
    if (this.isProcessing) return;

    // Validation chain — exact Blazor order
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (this.expiryDate) {
      const expiry = new Date(this.expiryDate);
      expiry.setHours(0, 0, 0, 0);
      if (expiry < today) {
        this.notify.error('Expiry Date Cannot be less than Current Date');
        return;
      }
    }

    if (!this.gateEntryNo) {
      this.notify.error('Please select a Gate Entry No');
      return;
    }
    if (this.sourceDetailId <= 0) {
      this.notify.error('Please select a Product');
      return;
    }
    if (!this.qtyType) {
      this.notify.error('Please select Type');
      return;
    }
    if (this.passQuantity <= 0 && this.failQuantity <= 0) {
      this.notify.error('Please select Pass or Fail Quantity');
      return;
    }

    // Fail quantity validations
    if (this.failQuantity > 0) {
      if (!this.failBin) {
        this.notify.error('Fail Bin Not found for Warehouse');
        return;
      }
      if (!this.failBarcode) {
        this.notify.error('Please select Fail Barcode');
        return;
      }
      if (!this.reasonCode || this.reasonCode <= 0) {
        this.notify.error('Please select Fail Reason');
        return;
      }
      if (!this.comments) {
        this.notify.error('Please enter Comments');
        return;
      }
      // Check fail bin
      try {
        const binRes = await lastValueFrom(this.gateEntryService.checkQcBin(this.failBinId));
        if (binRes?.success && !binRes.valid) {
          this.notify.error(binRes.message || 'Fail Bin is invalid');
          return;
        }
      } catch {
        this.notify.error('Failed to validate Fail Bin');
        return;
      }
    } else if (this.passQuantity > 0) {
      if (!this.passBin) {
        this.notify.error('Pass Bin Not found for Warehouse');
        return;
      }
      if (!this.barcode) {
        this.notify.error('Please select Pass Barcode');
        return;
      }
      // Check pass bin
      try {
        const binRes = await lastValueFrom(this.gateEntryService.checkQcBin(this.passBinId));
        if (binRes?.success && !binRes.valid) {
          this.notify.error(binRes.message || 'Pass Bin is invalid');
          return;
        }
      } catch {
        this.notify.error('Failed to validate Pass Bin');
        return;
      }
    }

    // Re-fetch items to verify quantity
    this.isProcessing = true;
    try {
      const itemsRes = await lastValueFrom(this.gateEntryService.getQcGateEntryItems(this.gateEntryNo));
      if (!itemsRes?.success || !itemsRes.data) {
        this.notify.error('An Error occurred when Getting Quantity Info');
        this.isProcessing = false;
        return;
      }

      const selectedProduct = itemsRes.data.items?.find((p: any) => p.detailId === this.sourceDetailId);
      if (!selectedProduct) {
        this.notify.error('An Error occurred when Getting Quantity Info');
        this.isProcessing = false;
        return;
      }

      const totalQty = this.passQuantity + this.failQuantity;
      if (this.qtyType === 'Normal' && totalQty > selectedProduct.availableQtyForQc) {
        this.notify.error('Quantity Is Exceed from Available Quantity: ' + selectedProduct.availableQtyForQc);
        this.isProcessing = false;
        return;
      }
      if (this.qtyType === 'Foc' && totalQty > selectedProduct.availableFocQtyForQc) {
        this.notify.error('Quantity Is Exceed from Available Foc Quantity: ' + selectedProduct.availableFocQtyForQc);
        this.isProcessing = false;
        return;
      }
      if (this.qtyType === 'Tester' && totalQty > selectedProduct.availableTesterQtyForQc) {
        this.notify.error('Quantity Is Exceed from Available Tester Quantity: ' + selectedProduct.availableTesterQtyForQc);
        this.isProcessing = false;
        return;
      }

      // Build entries
      const entries: any[] = [];
      const baseEntry = {
        gateEntryNo: this.gateEntryNo,
        expiryDate: this.expiryDate || new Date().toISOString().split('T')[0],
        sourceType: this.sourceType,
        sourceNo: this.sourceNo,
        productId: this.productId,
        productName: this.productName,
        partyType: this.partyType,
        partyName: this.partyName,
        partyId: this.partyId,
        sourceMasterId: this.sourceMasterId,
        sourceDetailId: this.sourceDetailId,
        warehouseId: this.warehouseId,
        warehouseName: this.warehouseName,
        qtyType: this.qtyType,
        unitId: this.unitId,
        baseUnitId: this.baseUnitId,
        unitConversion: this.unitConversion,
        noOfDecimalPlaces: this.noOfDecimalPlaces,
        asnMasterId: this.asnMasterId,
        asnApplicableFor: this.asnApplicableFor
      };

      if (this.passQuantity > 0) {
        entries.push({
          ...baseEntry,
          status: 'Pass',
          quantity: this.passQuantity,
          bin: this.passBin,
          binId: this.passBinId,
          barcode: this.barcode,
          batchId: this.batchId,
          lotNo: this.barcode,
          failBarcode: '',
          failBatchId: 0
        });
      }

      if (this.failQuantity > 0) {
        entries.push({
          ...baseEntry,
          status: 'Fail',
          quantity: this.failQuantity,
          bin: this.failBin,
          binId: this.failBinId,
          reasonCode: this.reasonCode,
          comments: this.comments,
          barcode: '',
          batchId: 0,
          lotNo: this.barcode,
          failBarcode: this.failBarcode,
          failBatchId: this.failBatchId
        });
      }

      const saveRes = await lastValueFrom(this.gateEntryService.saveQualityCheck(entries));
      if (saveRes?.success) {
        this.notify.success(saveRes.message || 'Quality Check saved successfully');
        this.loadData();
      } else {
        this.notify.error(saveRes?.message || 'Error saving Quality Check');
      }
    } catch {
      this.notify.error('Error saving Quality Check');
    } finally {
      this.isProcessing = false;
      this.cdr.detectChanges();
    }
  }

  // ── Barcode Modal ──
  openBarcodeModal(applicableFor: string): void {
    if (this.productId <= 0) {
      this.notify.error('Select Product');
      return;
    }
    this.barcodeApplicableFor = applicableFor;
    const today = new Date();
    const futureDate = new Date();
    futureDate.setFullYear(futureDate.getFullYear() + 10);

    // Generate barcode number like Blazor's BarcodeNumberService (DateTime.Now.Ticks)
    const generatedBarcodeNo = Date.now().toString();

    this.productBarcode = {
      productId: this.productId,
      barcodeNo: generatedBarcodeNo,
      lotNo: '',
      serialNo: '',
      expiryDate: futureDate.toISOString().split('T')[0],
      unitPrice: 0,
      mrp: 0,
      unitOfMeasureCode: this.itemUOM || '',
      discount: 0,
      mfgDate: today.toISOString().split('T')[0],
      purchasePrice: 0,
      gateEntryNo: this.gateEntryNo || '',
      avgCost: 0,
      purchaseOrderNo: '',
      vendorNo: '',
      commissionAmount: 0,
      commissionPer: 0,
      purchaseType: 0,
      consignmentInvPostingGroup: '',
      variantCode: '',
      skuNo: this.itemSkuNo || '',
      description: this.productName || '',
      quantity: 0,
      purchaseQuantity: 0,
      defaultBarcode: false,
      applicableFor: applicableFor
    };
    this.showBarcodeModal = true;

    // Fetch product detail to pre-fill UnitPrice, MRP, PurchasePrice (like Blazor CreateBarcode)
    this.gateEntryService.getQcProductDetail(this.productId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res?.success && res.data) {
            this.productBarcode.unitPrice = res.data.salesRate || 0;
            this.productBarcode.mrp = res.data.mrp || 0;
            this.productBarcode.purchasePrice = res.data.purchaseRate || 0;
            if (res.data.skuNo) {
              this.productBarcode.skuNo = res.data.skuNo;
            }
            if (res.data.productName) {
              this.productBarcode.description = res.data.productName;
            }
            this.cdr.detectChanges();
          }
        }
      });
  }

  closeBarcodeModal(): void {
    this.showBarcodeModal = false;
    this.productBarcode = {};
  }

  async saveBarcode(): Promise<void> {
    if (!this.productBarcode.barcodeNo) {
      this.notify.error('BarcodeNo cannot be blank');
      return;
    }
    if (!this.productBarcode.skuNo) {
      this.notify.error('SkuNo cannot be blank');
      return;
    }
    if (!this.productBarcode.expiryDate) {
      this.notify.error('ExpiryDate cannot be blank');
      return;
    }
    const expiry = new Date(this.productBarcode.expiryDate);
    expiry.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (expiry <= today) {
      this.notify.error('ExpiryDate should be greater than current Date');
      return;
    }

    // Check if barcode already exists before saving
    try {
      const checkRes = await lastValueFrom(this.gateEntryService.checkQcBarcodeExists(this.productBarcode.barcodeNo));
      if (checkRes?.success && checkRes.exists) {
        this.notify.error('Barcode already exists');
        return;
      }
    } catch {
      this.notify.error('Failed to verify barcode');
      return;
    }

    try {
      const res = await lastValueFrom(this.gateEntryService.saveQcBarcode(this.productBarcode));
      if (res?.success) {
        this.notify.success('Barcode Saved successfully');
        // Reload barcodes and auto-select the new one
        this.gateEntryService.getQcProductBarcodes(this.productId, this.warehouseId, this.passBinId)
          .pipe(takeUntil(this.destroy$))
          .subscribe({
            next: (bRes) => {
              if (bRes?.success) {
                this.barcodes = bRes.data.barcodes || [];
                if (this.barcodeApplicableFor === 'Pass') {
                  this.barcode = this.productBarcode.barcodeNo;
                  this.onBarcodeChange(null);
                } else if (this.barcodeApplicableFor === 'Fail') {
                  this.failBarcode = this.productBarcode.barcodeNo;
                  this.onFailBarcodeChange(null);
                }
              }
              this.cdr.detectChanges();
            }
          });
        this.closeBarcodeModal();
      } else {
        this.notify.error(res?.message || 'Error saving barcode');
      }
    } catch {
      this.notify.error('Error saving barcode');
    }
  }

  // ── Helpers ──
  getProductImageUrl(): string {
    if (!this.productImagePath) return '';
    if (this.productImagePath.startsWith('http')) return this.productImagePath;
    return `${environment.apiUrl}${this.productImagePath}`;
  }

  private resetForm(): void {
    this.gateEntryNo = '';
    this.products = [];
    this.barcodes = [];
    this.resetProductFields();
  }

  private resetProductFields(): void {
    this.sourceDetailId = 0;
    this.qtyType = '';
    this.sourceDisplay = '';
    this.partyName = '';
    this.passBin = '';
    this.failBin = '';
    this.passBinId = 0;
    this.failBinId = 0;
    this.totalQtyDisplay = '';
    this.asnNo = '';
    this.itemUOM = '';
    this.itemCategory = '';
    this.clearProductFields();
    this.sourceType = '';
    this.sourceNo = '';
    this.partyType = '';
    this.partyId = 0;
    this.sourceMasterId = 0;
    this.warehouseId = 0;
    this.warehouseName = '';
    this.asnMasterId = 0;
    this.asnApplicableFor = '';
    this.expiryDate = '';
  }

  private clearProductFields(): void {
    this.productId = 0;
    this.productName = '';
    this.productImagePath = '';
    this.itemDescription = '';
    this.itemDescriptionRaw = '';
    this.itemBrand = '';
    this.itemSkuNo = '';
    this.itemQty = 0;
    this.availableQtyForQc = 0;
    this.alreadyQcPassQty = 0;
    this.alreadyQcFailQty = 0;
    this.passQuantityFromTotal = '';
    this.failQuantityFromTotal = '';
    this.passQuantity = 0;
    this.failQuantity = 0;
    this.reasonCode = null;
    this.comments = '';
    this.barcode = '';
    this.failBarcode = '';
    this.batchId = 0;
    this.failBatchId = 0;
    this.barcodes = [];
    this.unitId = 0;
    this.baseUnitId = 0;
    this.unitConversion = 0;
    this.noOfDecimalPlaces = 0;
  }
}
