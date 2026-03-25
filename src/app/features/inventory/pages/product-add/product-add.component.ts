import { Component, OnInit, OnDestroy, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-product-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './product-add.component.html',
  styleUrls: ['./product-add.component.scss']
})
export class ProductAddComponent implements OnInit, OnDestroy {
  @ViewChild('richEditor') richEditorRef!: ElementRef<HTMLDivElement>;
  private destroy$ = new Subject<void>();
  isSaving = false;
  showBarcodeSection = false;

  // ── Static option arrays for searchable-select ──
  productTypeOptions = [
    { text: 'Product', value: 'Product' },
    { text: 'Service', value: 'Service' },
    { text: 'RawMaterial', value: 'RawMaterial' }
  ];
  applicableOnOptions = [
    { text: 'Rate', value: 'Rate' },
    { text: 'MRP', value: 'MRP' }
  ];

  // ── Lookup data ──
  categories: any[] = [];
  units: any[] = [];
  brands: any[] = [];
  taxes: any[] = [];
  warehouses: any[] = [];
  financialPostingGroups: any[] = [];
  attributeCategories: any[] = [];
  allProducts: any[] = [];
  allAttributes: any[] = [];

  // ── Modals ──
  showMoreMenu = false;
  showVariantModal = false;
  showAttributesModal = false;

  // ── Variant / Attribute details ──
  variantDetails: any[] = [];
  attributeDetails: any[] = [];

  // ── Variant modal filtered product list ──
  filteredProducts: any[] = [];

  get totalPrice(): number {
    return Math.round(this.variantDetails.reduce((s, v) => s + (v.price || 0) * (v.qty || 1), 0) * 100) / 100;
  }

  get totalSpecialPrice(): number {
    return Math.round(this.variantDetails.reduce((s, v) => s + (v.specialPrice || 0) * (v.qty || 1), 0) * 100) / 100;
  }

  // ── Product model (matches Blazor Product entity) ──
  model: any = {
    productType: 'Product',
    productName: '',
    hsnCode: '',
    productCode: '',
    warehouseId: 0,
    groupId: 0,
    brandId: 0,
    unitId: 0,
    secondUnitId: 0,
    taxId: 0,
    skuNo: '',
    purchaseRate: 0,
    mrp: 0,
    salesRate: 0,
    applicableOn: 'Rate',
    openingStock: 0,
    exiparyDate: new Date().toISOString().split('T')[0],
    financialPostingGroupId: 0,
    purchaseTolerancePercent: 0,
    narration: '',
    image: '',
    attributeCategory: '',
    isSecondUnitEnable: false,
    autoAssembly: false,
    autoConsumption: false,
    nonInventory: false,
    isEcommerce: false,
    isVariant: false,
    isPackage: false,
    isAddOn: false,
    takeCustomerInfo: false,
    isPriceInclusiveTax: false,
    isMembershipDiscount: false
  };

  // ── Barcode model (matches Blazor ProductBarcode entity) ──
  barcode: any = {};

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.initBarcode();
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private initBarcode(): void {
    const ts = Date.now().toString().slice(-10);
    const rnd = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
    const barcodeNo = ts + rnd;

    this.model.productCode = barcodeNo;
    this.barcode = {
      barcodeNo: barcodeNo,
      lotNo: '',
      serialNo: '',
      expiryDate: '',
      unitPrice: 0,
      mrp: 0,
      unitOfMeasureCode: '',
      discount: 0,
      mfgDate: '',
      purchasePrice: 0,
      gateEntryNo: '',
      avgCost: 0,
      purchaseOrderNo: '',
      vendorNo: '',
      commissionAmount: 0,
      commissionPer: 0,
      purchaseType: 0,
      consignmentInvPostingGroup: '',
      variantCode: '',
      quantity: 0,
      purchaseQuantity: 0
    };
  }

  private loadLookups(): void {
    this.api.get<any>('/Product/categories/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.categories = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<any>('/Product/units/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.units = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<any>('/Product/brands/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.brands = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<any>('/Product/taxes/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.taxes = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<any>('/Product/warehouses/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.warehouses = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<any>('/Product/financial-posting-groups').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.financialPostingGroups = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<any>('/Product/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.allProducts = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<any>('/MasterData/attribute-categories/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.attributeCategories = res.data ?? []; this.cdr.detectChanges(); }
    });
    this.api.get<any>('/MasterData/attributes/list').pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => { this.allAttributes = res.data ?? []; this.cdr.detectChanges(); }
    });
  }

  // ── Rich text editor ──
  execCmd(command: string): void {
    document.execCommand(command, false);
  }

  onEditorInput(event: Event): void {
    this.model.narration = (event.target as HTMLDivElement).innerHTML;
  }

  onImageChange(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { this.model.image = reader.result as string; this.cdr.detectChanges(); };
    reader.readAsDataURL(file);
  }

  // ── More dropdown & modals — matches Blazor VariantDetailModalShow ──

  /** Blazor VariantDetailModalShow: validates before opening */
  openVariantDetailsModal(): void {
    this.showMoreMenu = false;
    if (!this.model.isVariant && !this.model.isPackage && !this.model.isAddOn) {
      this.notify.error('Please Select Package, Variant Or AddOn'); return;
    }
    const selectedCount = (this.model.isVariant ? 1 : 0) + (this.model.isPackage ? 1 : 0) + (this.model.isAddOn ? 1 : 0);
    if (selectedCount > 1) {
      this.notify.error('Please Select Only One Option: Package, Variant, Or AddOn'); return;
    }
    if (!this.model.warehouseId || this.model.warehouseId <= 0) {
      this.notify.error('Please Select Warehouse'); return;
    }
    if (!this.model.productName?.trim()) {
      this.notify.error('Please Enter ProductName'); return;
    }
    if (!this.model.skuNo?.trim()) {
      this.notify.error('Please Enter SkuNo'); return;
    }
    this.filteredProducts = [...this.allProducts];
    this.showVariantModal = true;
  }

  /** Blazor VariantDetailModalClose: if Package, sum prices → model.salesRate */
  closeVariantModal(): void {
    if (this.variantDetails.length > 0 && this.variantDetails[0]?.option === 'Package') {
      this.model.salesRate = this.variantDetails.reduce((sum: number, v: any) => sum + (v.price || 0), 0);
    }
    this.showVariantModal = false;
  }

  openAttributesModal(): void { this.showAttributesModal = true; this.showMoreMenu = false; }
  closeAttributesModal(): void { this.showAttributesModal = false; }

  /** Blazor OnVariantCheckBoxChange: mutual exclusion + clear details */
  onVariantCheckBoxChange(): void {
    if (this.model.isVariant) {
      if ((this.model.isPackage || this.model.isAddOn) && this.variantDetails.length > 0) {
        if (!confirm('Details will be lost, Continue?')) { this.model.isVariant = false; return; }
      }
      this.model.isPackage = false;
      this.model.isAddOn = false;
      this.variantDetails = [];
    } else {
      this.variantDetails = [];
    }
  }

  /** Blazor OnPackageCheckBoxChange: mutual exclusion + clear details */
  onPackageCheckBoxChange(): void {
    if (this.model.isPackage) {
      if ((this.model.isVariant || this.model.isAddOn) && this.variantDetails.length > 0) {
        if (!confirm('Details will be lost, Continue?')) { this.model.isPackage = false; return; }
      }
      this.model.isVariant = false;
      this.model.isAddOn = false;
      this.variantDetails = [];
    } else {
      this.variantDetails = [];
    }
  }

  /** Blazor OnAddOnCheckBoxChange: mutual exclusion + clear details */
  onAddOnCheckBoxChange(): void {
    if (this.model.isAddOn) {
      if ((this.model.isPackage || this.model.isVariant) && this.variantDetails.length > 0) {
        if (!confirm('Details will be lost, Continue?')) { this.model.isAddOn = false; return; }
      }
      this.model.isPackage = false;
      this.model.isVariant = false;
      this.variantDetails = [];
    } else {
      this.variantDetails = [];
    }
  }

  /** Blazor OnAttributeCategoryChange: auto-populate attribute rows from category */
  onAttributeCategoryChange(): void {
    const categoryName = this.model.attributeCategory;
    this.attributeDetails = [];
    if (!categoryName) return;
    const selectCategory = this.attributeCategories.find((c: any) => c.attributeCategoryName === categoryName);
    if (selectCategory && selectCategory.listAttributeMasterDetails) {
      for (const attrDetail of selectCategory.listAttributeMasterDetails) {
        const attr = this.allAttributes.find((a: any) => a.attributeID === attrDetail.attributeID);
        if (attr) {
          const row: any = {
            relatedProductId: attr.attributeID,
            relatedProduct: attr.attributeName ?? '',
            description: attr.defaultValue ?? '',
            dateValue: '',
            sequenceNo: this.attributeDetails.length + 1,
            attributeType: attr.attributeType ?? 'Text',
            attributeValuesList: attr.attributeValuesList ?? []
          };
          if (attr.attributeType === 'Date' && attr.defaultValue) {
            row.dateValue = attr.defaultValue;
          }
          this.attributeDetails.push(row);
        }
      }
    }
    this.cdr.detectChanges();
  }

  // ── Variant details table ──
  addVariantRow(): void {
    this.variantDetails.push({ relatedProductId: null, description: '', price: 0, qty: 1, specialPrice: 0, foc: false, type: 'SKU', option: '' });
  }

  removeVariantRow(i: number): void {
    this.variantDetails.splice(i, 1);
  }

  onVariantProductChange(productId: any, index: number): void {
    const prod = this.filteredProducts.find((p: any) => p.productId === productId);
    if (prod) {
      this.variantDetails[index].description = prod.productName;
      this.variantDetails[index].specialPrice = prod.salesRate ?? 0;
      this.variantDetails[index].price = prod.salesRate ?? 0;
      this.variantDetails[index].relatedProductId = prod.productId;
      this.variantDetails[index].relatedProduct = prod.productName;
    }
  }

  // ── Attribute details table ──
  addAttributeRow(): void {
    this.attributeDetails.push({
      relatedProductId: null, relatedProduct: '', description: '', dateValue: '',
      sequenceNo: this.attributeDetails.length + 1,
      attributeType: '', attributeValuesList: []
    });
  }

  removeAttributeRow(i: number): void {
    this.attributeDetails.splice(i, 1);
  }

  onAttributeChange(attrId: any, index: number): void {
    const attr = this.allAttributes.find((a: any) => a.attributeID === attrId);
    if (attr) {
      this.attributeDetails[index].attributeType = attr.attributeType ?? 'Text';
      this.attributeDetails[index].attributeValuesList = attr.attributeValuesList ?? [];
      this.attributeDetails[index].relatedProduct = attr.attributeName ?? '';
      this.attributeDetails[index].description = attr.defaultValue ?? '';
      if (attr.attributeType === 'Date' && attr.defaultValue) {
        this.attributeDetails[index].dateValue = attr.defaultValue;
      }
    }
  }

  onSubmit(): void {
    if (!this.permissions.require('Product', 'add')) return;
    if (!this.model.productName?.trim()) { this.notify.warning('Product Name is required'); return; }
    if (!this.model.warehouseId || this.model.warehouseId <= 0) { this.notify.warning('Please select a Warehouse'); return; }
    if (!this.model.groupId || this.model.groupId <= 0) { this.notify.warning('Please select a Category'); return; }
    if (!this.model.brandId || this.model.brandId <= 0) { this.notify.warning('Please select a Brand'); return; }
    if (!this.model.unitId || this.model.unitId <= 0) { this.notify.warning('Please select a Unit'); return; }
    if (!this.model.taxId || this.model.taxId <= 0) { this.notify.warning('Please select a Tax'); return; }
    if (this.model.isSecondUnitEnable && (!this.model.secondUnitId || this.model.secondUnitId <= 0)) {
      this.notify.error('Second Unit is required when IsSecondUnit is enabled'); return;
    }
    if (this.model.purchaseTolerancePercent < 0) { this.notify.error('Tolerance Percent cannot be less than 0'); return; }
    if (this.model.purchaseTolerancePercent > 100) { this.notify.error('Tolerance Percent cannot be greater than 100'); return; }
    if (!this.barcode.barcodeNo?.trim()) { this.notify.warning('BarcodeNo cannot be blank'); return; }
    if (this.model.isVariant && this.variantDetails.length === 0) { this.notify.error('Variant is selected, Please Add Details'); return; }
    if (this.model.isPackage && this.variantDetails.length === 0) { this.notify.error('Package is selected, Please Add Details'); return; }
    if (this.model.isAddOn && this.variantDetails.length === 0) { this.notify.error('AddOn is selected, Please Add Details'); return; }

    this.isSaving = true;

    this.api.get<any>('/Product/check/name', { name: this.model.productName }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.data === true) {
          this.notify.error('Name already exists');
          this.isSaving = false;
          this.cdr.detectChanges();
          return;
        }
        this.checkBarcodeAndSave();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  private checkBarcodeAndSave(): void {
    this.api.get<any>('/Product/check/barcode', { barcodeNo: this.barcode.barcodeNo }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.data === true) {
          this.notify.error('Barcode already exists');
          this.isSaving = false;
          this.cdr.detectChanges();
          return;
        }
        if (this.model.skuNo?.trim()) {
          this.checkSkuAndSave();
        } else {
          this.saveProduct();
        }
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  private checkSkuAndSave(): void {
    this.api.get<any>('/Product/check/sku', { skuNo: this.model.skuNo }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.data === true) {
          this.notify.error('SkuNo Already Exists for Different Product');
          this.isSaving = false;
          this.cdr.detectChanges();
          return;
        }
        this.saveProduct();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  private saveProduct(): void {
    this.barcode.skuNo = this.model.skuNo;
    this.barcode.description = this.model.productName;
    this.barcode.unitPrice = this.barcode.unitPrice || this.model.salesRate;
    this.barcode.purchasePrice = this.barcode.purchasePrice || this.model.purchaseRate;
    this.barcode.mrp = this.barcode.mrp || this.model.mrp;

    const selectedUnit = this.units.find((u: any) => u.unitId === this.model.unitId);
    if (selectedUnit) {
      this.barcode.unitOfMeasureCode = selectedUnit.unitName;
    }

    const payload = {
      product: this.model,
      barcode: this.barcode
    };

    this.api.post<any>('/Product/save-with-barcode', payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) {
          const newProductId = res.data;
          if (newProductId && (this.variantDetails.length > 0 || this.attributeDetails.length > 0)) {
            this.saveVariantDetailsForAdd(newProductId);
          } else {
            this.isSaving = false;
            this.notify.success('Product saved successfully');
            this.router.navigate(['/app/product']);
          }
        } else {
          this.notify.error(res.message ?? 'Failed to save product');
          this.isSaving = false;
        }
        this.cdr.detectChanges();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  private saveVariantDetailsForAdd(productId: number): void {
    const payload = {
      productId: productId,
      variantDetails: this.variantDetails.filter(v => v.relatedProductId).map(v => ({
        entryNo: 0,
        relatedProductId: v.relatedProductId ?? 0,
        relatedProduct: v.relatedProduct ?? '',
        description: v.description ?? '',
        price: v.price ?? 0,
        qty: v.qty ?? 1,
        specialPrice: v.specialPrice ?? 0,
        foc: v.foc ?? false,
        type: v.type ?? 'SKU',
        option: v.option ?? '',
        sequenceNo: v.sequenceNo ?? 0
      })),
      customerInfoDetails: this.attributeDetails.filter(a => a.relatedProductId).map(a => ({
        entryNo: 0,
        relatedProductId: a.relatedProductId ?? 0,
        relatedProduct: a.relatedProduct ?? '',
        description: a.attributeType === 'Date' && a.dateValue ? a.dateValue : (a.description ?? ''),
        price: a.price ?? 0,
        qty: a.qty ?? 1,
        specialPrice: a.specialPrice ?? 0,
        foc: a.foc ?? false,
        type: 'SKU',
        option: 'Customer Information',
        sequenceNo: a.sequenceNo ?? 0
      }))
    };
    this.api.post<any>(`/Product/${productId}/variant-details`, payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.isSaving = false;
        this.notify.success('Product saved successfully');
        this.router.navigate(['/app/product']);
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.notify.success('Product saved (details save may have failed)');
        this.router.navigate(['/app/product']);
        this.cdr.detectChanges();
      }
    });
  }
}
