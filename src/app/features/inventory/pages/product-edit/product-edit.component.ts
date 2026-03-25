import { Component, OnInit, OnDestroy, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-product-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './product-edit.component.html',
  styleUrls: ['./product-edit.component.scss']
})
export class ProductEditComponent implements OnInit, OnDestroy {
  @ViewChild('richEditor') richEditorRef!: ElementRef<HTMLDivElement>;
  private destroy$ = new Subject<void>();
  isLoading = true;
  isSaving = false;
  productId = 0;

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

  // ── Product model ──
  model: any = {};

  // ── Modals ──
  showMoreMenu = false;
  showVariantModal = false;
  showAttributesModal = false;
  showUnitModal = false;
  showUnitFormModal = false;

  // ── Variant / AddOn / Package details ──
  variantDetails: any[] = [];
  attributeDetails: any[] = [];
  unitDetails: any[] = [];

  // ── Variant modal filtered product list (excludes current product) ──
  filteredProducts: any[] = [];

  // ── UOM form model (matches Blazor ProductUnitOfMeasureMapping) ──
  uomModel: any = {};
  uomSaving = false;

  get totalPrice(): number {
    return Math.round(this.variantDetails.reduce((s, v) => s + (v.price || 0) * (v.qty || 1), 0) * 100) / 100;
  }

  get totalSpecialPrice(): number {
    return Math.round(this.variantDetails.reduce((s, v) => s + (v.specialPrice || 0) * (v.qty || 1), 0) * 100) / 100;
  }

  constructor(
    private api: ApiService,
    private notify: NotificationService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.productId = Number(this.route.snapshot.paramMap.get('id') ?? 0);
    if (!this.productId) {
      this.notify.error('Invalid product ID');
      this.router.navigate(['/app/product']);
      return;
    }
    this.loadLookups();
    this.loadProduct();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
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

  private loadProduct(): void {
    this.isLoading = true;
    this.api.get<any>(`/Product/${this.productId}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        const p = res.data;
        if (!p) {
          this.notify.error('Product not found');
          this.router.navigate(['/app/product']);
          return;
        }
        this.model = {
          productId: p.productId,
          productType: p.productType ?? 'Product',
          productName: p.productName ?? '',
          productCode: p.productCode ?? '',
          hsnCode: p.hsnCode ?? '',
          warehouseId: p.warehouseId ?? 0,
          groupId: p.groupId ?? 0,
          brandId: p.brandId ?? 0,
          unitId: p.unitId ?? 0,
          secondUnitId: p.secondUnitId ?? 0,
          purchaseUnitId: p.purchaseUnitId ?? 0,
          taxId: p.taxId ?? 0,
          skuNo: p.skuNo ?? '',
          purchaseRate: p.purchaseRate ?? 0,
          mrp: p.mrp ?? 0,
          salesRate: p.salesRate ?? 0,
          applicableOn: p.applicableOn ?? 'Rate',
          openingStock: p.openingStock ?? 0,
          exiparyDate: p.exiparyDate ? new Date(p.exiparyDate).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
          financialPostingGroupId: p.financialPostingGroupId ?? 0,
          purchaseTolerancePercent: p.purchaseTolerancePercent ?? 0,
          narration: p.narration ?? '',
          image: p.image ?? '',
          barcode: p.barcode ?? p.productCode ?? '',
          isActive: p.isActive ?? true,
          isBatch: p.isBatch ?? true,
          isSecondUnitEnable: p.isSecondUnitEnable ?? false,
          autoAssembly: p.autoAssembly ?? false,
          autoConsumption: p.autoConsumption ?? false,
          nonInventory: p.nonInventory ?? false,
          isEcommerce: p.isEcommerce ?? false,
          isVariant: p.isVariant ?? false,
          hasVariants: p.hasVariants ?? false,
          isPackage: p.isPackage ?? false,
          isAddOn: p.isAddOn ?? false,
          hasAddOn: p.hasAddOn ?? false,
          takeCustomerInfo: p.takeCustomerInfo ?? false,
          isPriceInclusiveTax: p.isPriceInclusiveTax ?? false,
          isMembershipDiscount: p.isMembershipDiscount ?? false,
          qtyAlert: p.qtyAlert ?? 0,
          attributeCategory: p.attributeCategory ?? '',
          addedDate: p.addedDate ?? new Date().toISOString(),
          priority: p.priority ?? 0
        };
        this.loadVariantDetails();
        this.loadAttributeDetails();
        this.loadUnitDetails();
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to load product');
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadVariantDetails(): void {
    this.api.get<any>(`/Product/${this.productId}/variant-details`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.variantDetails = (res.data ?? []).map((v: any) => ({
          entryNo: v.entryNo ?? 0,
          relatedProductId: v.relatedProductId,
          relatedProduct: v.relatedProduct ?? '',
          description: v.description ?? '',
          price: v.price ?? 0,
          qty: v.qty ?? 1,
          specialPrice: v.specialPrice ?? 0,
          foc: v.foc ?? false,
          type: v.type ?? 'SKU',
          option: v.option ?? ''
        }));
        this.cdr.detectChanges();
      }
    });
  }

  private loadAttributeDetails(): void {
    this.api.get<any>(`/Product/${this.productId}/attribute-details`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.attributeDetails = (res.data ?? []).map((v: any) => ({
          entryNo: v.entryNo ?? 0,
          relatedProductId: v.relatedProductId,
          relatedProduct: v.relatedProduct ?? '',
          description: v.description ?? '',
          dateValue: v.dateValue ?? '',
          sequenceNo: v.sequenceNo ?? 0,
          attributeType: '',
          attributeValuesList: []
        }));
        // Matches Blazor LoadData: resolve attributeType first, then for Date types
        // copy description (DB-stored "yyyy-MM-dd" string) into dateValue for the
        // <input type="date"> binding. DateValue is [NotMapped] so API returns null.
        this.attributeDetails.forEach((row) => {
          this.resolveAttributeType(row);
          if (row.attributeType === 'Date' && row.description) {
            row.dateValue = row.description;
          }
        });
        this.cdr.detectChanges();
      }
    });
  }

  private loadUnitDetails(): void {
    this.api.get<any>(`/Product/${this.productId}/unit-details`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.unitDetails = (res.data ?? []).map((v: any) => ({
          id: v.id ?? 0,
          productId: v.productId ?? this.productId,
          baseUnitId: v.baseUnitId ?? 0,
          unitId: v.unitId ?? 0,
          conversion: v.conversion ?? 1,
          packaging: v.packaging ?? 1,
          fromUnitId: v.fromUnitId ?? 0,
          fromUnitQuantity: v.fromUnitQuantity ?? 1,
          toUnitId: v.toUnitId ?? 0,
          toUnitQuantity: v.toUnitQuantity ?? 1
        }));
        this.cdr.detectChanges();
      }
    });
  }

  // ── Rich text editor ──
  execCmd(command: string): void {
    document.execCommand(command, false);
  }

  onEditorInput(event: Event): void {
    this.model.narration = (event.target as HTMLDivElement).innerHTML;
  }

  // ── Image upload ──
  onImageChange(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => { this.model.image = reader.result as string; this.cdr.detectChanges(); };
    reader.readAsDataURL(file);
  }

  // ── More dropdown — matches Blazor VariantDetailModalShow / CustomerInfoDetailModalShow ──

  /** Blazor VariantDetailModalShow: validates before opening, filters products */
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
    // Filter products to exclude the current product (matches Blazor)
    this.filteredProducts = this.allProducts.filter((p: any) => p.productId !== this.model.productId);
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
  openUnitDetailsModal(): void { this.showUnitModal = true; this.showMoreMenu = false; }
  closeUnitModal(): void { this.showUnitModal = false; }

  /** Blazor OnVariantCheckBoxChange: mutual exclusion + clear details */
  onVariantCheckBoxChange(): void {
    if (this.model.isVariant) {
      if ((this.model.isPackage || this.model.isAddOn) && this.variantDetails.length > 0) {
        if (!confirm('Details will be lost, Continue?')) {
          this.model.isVariant = false;
          return;
        }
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
        if (!confirm('Details will be lost, Continue?')) {
          this.model.isPackage = false;
          return;
        }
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
        if (!confirm('Details will be lost, Continue?')) {
          this.model.isAddOn = false;
          return;
        }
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

  // ── UOM — Blazor-matching individual save/edit/delete flow ──
  openUomAdd(): void {
    this.uomModel = {
      id: 0, productId: this.productId,
      fromUnitId: 0, fromUnitQuantity: 1,
      toUnitId: 0, toUnitQuantity: 1,
      conversion: 1, packaging: 1,
      baseUnitId: 0, unitId: 0
    };
    this.showUnitFormModal = true;
  }

  openUomEdit(row: any): void {
    this.uomModel = { ...row, productId: this.productId };
    this.showUnitFormModal = true;
  }

  closeUomForm(): void { this.showUnitFormModal = false; }

  /** Auto-calculate conversion — matches Blazor OnChangeUnitQuantity() */
  onUomFieldChange(): void {
    const m = this.uomModel;
    if (m.fromUnitQuantity <= 0) m.fromUnitQuantity = 1;
    if (m.toUnitQuantity <= 0) m.toUnitQuantity = 1;
    if (!m.fromUnitId || !m.toUnitId || !this.model.unitId) { m.conversion = 1; return; }
    if (m.fromUnitQuantity !== 1 && m.toUnitQuantity !== 1) { m.conversion = 1; return; }
    if (m.fromUnitId === m.toUnitId) {
      m.conversion = 1; m.fromUnitQuantity = 1; m.toUnitQuantity = 1;
      m.baseUnitId = m.fromUnitId; m.unitId = m.toUnitId;
      return;
    }
    if (m.fromUnitId === this.model.unitId) {
      m.conversion = Math.round((m.toUnitQuantity / m.fromUnitQuantity) * 1000000) / 1000000;
      m.baseUnitId = m.fromUnitId; m.unitId = m.toUnitId;
    } else if (m.toUnitId === this.model.unitId) {
      m.conversion = Math.round((m.fromUnitQuantity / m.toUnitQuantity) * 1000000) / 1000000;
      m.baseUnitId = m.toUnitId; m.unitId = m.fromUnitId;
    } else {
      m.conversion = 1;
    }
  }

  saveUom(): void {
    const m = this.uomModel;
    if (!m.fromUnitId || m.fromUnitId <= 0) { this.notify.error('Choose From Unit'); return; }
    if (!m.toUnitId || m.toUnitId <= 0) { this.notify.error('Choose To Unit'); return; }
    if (m.fromUnitId !== this.model.unitId && m.toUnitId !== this.model.unitId) {
      this.notify.error('Either From or To Unit Must be Product Unit'); return;
    }
    if (m.fromUnitQuantity !== 1 && m.toUnitQuantity !== 1) {
      this.notify.error('One of the unit quantities must be 1'); return;
    }
    if (m.conversion <= 0) { this.notify.error('Conversion cannot be less than 0'); return; }
    if (m.packaging <= 0) { this.notify.error('Packaging cannot be less than 0'); return; }

    this.onUomFieldChange();
    this.uomSaving = true;

    const dto = {
      id: m.id ?? 0, productId: m.productId,
      baseUnitId: m.baseUnitId, unitId: m.unitId,
      conversion: m.conversion, packaging: m.packaging,
      fromUnitId: m.fromUnitId, toUnitId: m.toUnitId,
      fromUnitQuantity: m.fromUnitQuantity, toUnitQuantity: m.toUnitQuantity
    };

    const req$ = dto.id > 0
      ? this.api.put<any>('/Unit/puom', dto)
      : this.api.post<any>('/Unit/puom', dto);

    req$.pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.uomSaving = false;
        if (res.success) {
          this.notify.success(dto.id > 0 ? 'Updated successfully' : 'Saved successfully');
          this.showUnitFormModal = false;
          this.loadUnitDetails();
        } else {
          this.notify.error(res.message ?? 'Failed to save');
        }
        this.cdr.detectChanges();
      },
      error: () => { this.uomSaving = false; this.cdr.detectChanges(); }
    });
  }

  deleteUom(row: any): void {
    if (!confirm('Are you sure you want to delete this unit mapping?')) return;
    this.api.delete<any>(`/Unit/puom/${row.id}`).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) {
          this.notify.success('Deleted successfully');
          this.loadUnitDetails();
        } else {
          this.notify.error(res.message ?? 'Failed to delete');
        }
        this.cdr.detectChanges();
      }
    });
  }

  getUnitName(unitId: number): string {
    const u = this.units.find((x: any) => x.unitId === unitId);
    return u ? u.unitName : '';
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
    const row = this.attributeDetails[index];
    const attr = this.allAttributes.find((a: any) => a.attributeID === row.relatedProductId);
    if (attr) {
      row.attributeType = attr.attributeType ?? 'Text';
      row.attributeValuesList = attr.attributeValuesList ?? [];
      row.relatedProduct = attr.attributeName ?? '';
      row.description = attr.defaultValue ?? '';
      if (attr.attributeType === 'Date' && attr.defaultValue) {
        row.dateValue = attr.defaultValue;
      }
    }
  }

  private resolveAttributeType(row: any): void {
    const attr = this.allAttributes.find((a: any) => a.attributeID === row.relatedProductId);
    if (attr) {
      row.attributeType = attr.attributeType ?? 'Text';
      row.attributeValuesList = attr.attributeValuesList ?? [];
    }
  }

  // ── Form submit ──
  onSubmit(): void {
    if (!this.permissions.require('Product', 'edit')) return;
    if (!this.model.productName?.trim()) { this.notify.warning('Product Name is required'); return; }
    if (!this.model.skuNo?.trim()) { this.notify.warning('SkuNo Cannot be blank'); return; }
    if (!this.model.warehouseId || this.model.warehouseId <= 0) { this.notify.warning('Please select a Warehouse'); return; }
    if (!this.model.groupId || this.model.groupId <= 0) { this.notify.warning('Please select a Category'); return; }
    if (!this.model.brandId || this.model.brandId <= 0) { this.notify.warning('Please select a Brand'); return; }
    if (!this.model.unitId || this.model.unitId <= 0) { this.notify.warning('Please select a Unit'); return; }
    if (!this.model.taxId || this.model.taxId <= 0) { this.notify.warning('Please select a Tax'); return; }
    if (this.model.isSecondUnitEnable && (!this.model.secondUnitId || this.model.secondUnitId <= 0)) {
      this.notify.error('Second Unit is required when IsSecondUnit is enabled'); return;
    }
    if (this.model.purchaseTolerancePercent < 0) { this.notify.error('Tolerance Percent Cannot be less than 0'); return; }
    if (this.model.purchaseTolerancePercent > 100) { this.notify.error('Tolerance Percent Cannot be greater than 100'); return; }
    if (this.model.isVariant && this.variantDetails.length === 0) { this.notify.error('Variant is selected, Please Add Details'); return; }
    if (this.model.isPackage && this.variantDetails.length === 0) { this.notify.error('Package is selected, Please Add Details'); return; }
    if (this.model.isAddOn && this.variantDetails.length === 0) { this.notify.error('AddOn is selected, Please Add Details'); return; }

    this.isSaving = true;
    this.checkSkuAndUpdate();
  }

  private checkSkuAndUpdate(): void {
    this.api.get<any>('/Product/check/sku-on-edit', { skuNo: this.model.skuNo, productId: this.productId }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.data === true) {
          this.notify.error('SkuNo Already Exists for Different Product');
          this.isSaving = false;
          this.cdr.detectChanges();
          return;
        }
        this.updateProduct();
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  private updateProduct(): void {
    this.model.barcode = this.model.productCode;
    this.model.modifyDate = new Date().toISOString();

    this.api.put<any>('/Product/update', this.model).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.success) {
          this.saveVariantDetails();
        } else {
          this.notify.error(res.message ?? 'Failed to update product');
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      },
      error: () => { this.isSaving = false; this.cdr.detectChanges(); }
    });
  }

  private saveVariantDetails(): void {
    // Blazor ALWAYS calls SaveProductVariantDetails — even when lists are empty.
    // Empty lists cause the service to DELETE existing records from the DB.
    const payload = {
      productId: this.productId,
      variantDetails: this.variantDetails.filter(v => v.relatedProductId).map(v => ({
        entryNo: v.entryNo ?? 0,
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
        entryNo: a.entryNo ?? 0,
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
    this.api.post<any>(`/Product/${this.productId}/variant-details`, payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: () => {
        this.isSaving = false;
        this.notify.success('Updated successfully');
        this.router.navigate(['/app/product']);
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.notify.success('Product updated (details save may have failed)');
        this.router.navigate(['/app/product']);
        this.cdr.detectChanges();
      }
    });
  }
}
