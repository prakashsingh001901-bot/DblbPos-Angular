import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil, finalize } from 'rxjs/operators';
import { GateEntryService } from '../../services/gate-entry.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';
import { AttributeAccordionComponent } from '@shared/components/attribute-accordion/attribute-accordion.component';

/**
 * Warehouse Receipt (GRN) Management — matches Blazor ReceiptGRNPage.razor
 *
 * Flow: Select Gate Entry + GRN Type → Load QC Details → Edit quantities/devices → Post
 */
@Component({
  selector: 'app-receipt-grn-manage',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent, AttributeAccordionComponent],
  templateUrl: './receipt-grn-manage.component.html',
  styleUrls: ['./receipt-grn-manage.component.scss']
})
export class ReceiptGrnManageComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isLoadingQcDetails = false;
  isPosting = false;

  get isBusy(): boolean {
    return this.isLoadingQcDetails || this.isPosting;
  }

  // ── Lookups ──
  warehouses: any[] = [];
  gateEntries: any[] = [];
  devices: any[] = [];
  defaultWarehouseId = 0;

  grnTypeOptions = [
    { text: 'Pass', value: 'Pass' },
    { text: 'Fail', value: 'Fail' }
  ];

  // ── Filters ──
  warehouseId = 0;
  gateEntryNo = '';
  qcType = '';
  deviceId = 0;

  // ── Grid data ──
  entries: any[] = [];

  // ── Attributes ──
  headerAttributes: any[] = [];
  footerAttributes: any[] = [];
  allAttributes: any[] = [];

  constructor(
    private gateEntryService: GateEntryService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone
  ) {}

  ngOnInit(): void {
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ═══════════════════════════════════════════════════
  //  Data Loading — subscribe pattern (matches gate-entry-manage / purchase-invoice-add)
  // ═══════════════════════════════════════════════════

  private loadLookups(): void {
    this.gateEntryService.getGrnLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.defaultWarehouseId = res.data.defaultWarehouseId;
          this.warehouseId = res.data.defaultWarehouseId;
          this.warehouses = res.data.warehouses || [];
          this.gateEntries = res.data.gateEntries || [];
          this.loadAttributes();
        } else {
          this.notify.error(res?.message || 'Failed to load lookups');
        }
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to load lookups');
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadAttributes(): void {
    if (this.warehouseId <= 0) {
      this.allAttributes = [];
      this.headerAttributes = [];
      this.footerAttributes = [];
      return;
    }
    this.gateEntryService.getGrnAttributes(this.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.allAttributes = (res.data || []).map((a: any) => ({
            ...a,
            defaultDateValue: a.defaultDateValue || ''
          }));
          this.headerAttributes = this.allAttributes
            .filter((a: any) => a.printArea === 'Header')
            .sort((a: any, b: any) => a.sequenceNo - b.sequenceNo);
          this.footerAttributes = this.allAttributes
            .filter((a: any) => a.printArea === 'Footer')
            .sort((a: any, b: any) => a.sequenceNo - b.sequenceNo);
        }
        this.cdr.detectChanges();
      },
      error: () => {
        // Attributes are optional — don't block the page
      }
    });
  }

  onWarehouseChange(): void {
    this.gateEntryNo = '';
    this.entries = [];
    this.devices = [];
    this.deviceId = 0;
    this.gateEntryService.getGrnGateEntries(this.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.gateEntries = res.data || [];
        }
        this.cdr.detectChanges();
      },
      error: () => {}
    });
    this.loadAttributes();
  }

  onDeviceHeaderChange(): void {
    for (const item of this.entries) {
      item.deviceId = this.deviceId;
    }
  }

  getDeviceName(deviceId: number): string {
    const device = this.devices.find((d: any) => d.deviceId === deviceId);
    return device?.deviceName || '';
  }

  // ═══════════════════════════════════════════════════
  //  QC Details — subscribe pattern (matches Blazor LoadData)
  // ═══════════════════════════════════════════════════

  onQcDetailsClick(): void {
    this.entries = [];
    this.devices = [];
    this.deviceId = 0;

    if (!this.gateEntryNo) {
      this.notify.error('Select Gate Entry No');
      return;
    }
    if (!this.qcType) {
      this.notify.error('Select GRN Type');
      return;
    }

    this.isLoadingQcDetails = true;
    this.cdr.detectChanges();

    this.gateEntryService.checkPartialQcOnGRN(this.gateEntryNo)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (checkRes: any) => {
          if (!checkRes?.isSuccess) {
            this.notify.error(checkRes?.message || 'Error checking QC status');
            this.stopQcLoading();
            return;
          }

          if (checkRes.isPartialQc) {
            this.ngZone.run(() => {
              this.notify.confirm(checkRes.message, { title: 'GRN' }).then((confirmed) => {
                if (!confirmed) {
                  this.stopQcLoading();
                  return;
                }
                this.loadQcDetails();
              }).catch(() => {
                this.stopQcLoading();
              });
            });
          } else {
            this.loadQcDetails();
          }
        },
        error: () => {
          this.notify.error('Error checking QC status');
          this.stopQcLoading();
        }
      });
  }

  private loadQcDetails(): void {
    this.gateEntryService.getGrnQcDetails(this.gateEntryNo, this.qcType, this.warehouseId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.entries = res?.data?.entries || [];
            this.devices = [{ deviceId: 0, deviceName: 'Select Device' }, ...(res?.data?.devices || [])];
            this.loadAttributes();
            if (!this.entries.length) {
              this.notify.info('No Data Found');
            }
          } else {
            this.notify.error(res?.message || 'Failed to load QC details');
          }
          this.stopQcLoading();
        },
        error: () => {
          this.notify.error('Failed to load QC details');
          this.stopQcLoading();
        }
      });
  }

  private stopQcLoading(): void {
    this.ngZone.run(() => {
      this.isLoadingQcDetails = false;
      this.cdr.detectChanges();
    });
  }

  // ═══════════════════════════════════════════════════
  //  Post GRN — subscribe pattern (matches purchase-invoice-add)
  // ═══════════════════════════════════════════════════

  onPostClick(): void {
    if (!this.validateForPost()) return;

    const itemsToPost = this.entries.filter((e: any) => e.quantity > 0);
    if (!itemsToPost.length) {
      this.notify.error('Nothing to Post');
      return;
    }

    // Client-side quantity validations
    for (const item of itemsToPost) {
      if (item.qcQuantity === item.quantityGRN) {
        this.notify.error('No Quantity Left to Post');
        return;
      }
      if (item.quantity > (item.qcQuantity - item.quantityGRN)) {
        this.notify.error('Quantity Exceeds Available QcQuantity to Post');
        return;
      }
    }

    this.isPosting = true;

    const attrPayload = this.allAttributes.map((a: any) => ({
      attributeID: a.attributeID,
      defaultValue: a.defaultValue,
      defaultDateValue: a.defaultDateValue || null
    }));

    this.gateEntryService.saveGrn({
      warehouseId: this.warehouseId,
      gateEntryNo: this.gateEntryNo,
      qcType: this.qcType,
      items: itemsToPost.map((e: any) => ({
        gateEntryNo: e.gateEntryNo,
        productId: e.productId,
        productName: e.productName,
        binId: e.binId,
        binCode: e.binCode,
        quantity: e.quantity,
        qcQuantity: e.qcQuantity,
        quantityGRN: e.quantityGRN,
        qcType: e.qcType || this.qcType,
        qtyType: e.qtyType,
        warehouseId: e.warehouseId,
        deviceId: e.deviceId,
        batchId: e.batchId,
        barcodeNo: e.barcodeNo,
        sourceMasterId: e.sourceMasterId,
        sourceDetailId: e.sourceDetailId,
        unitId: e.unitId,
        baseUnitId: e.baseUnitId,
        unitConversion: e.unitConversion,
        noOfDecimalPlaces: e.noOfDecimalPlaces,
        asnMasterId: e.asnMasterId,
        asnApplicableFor: e.asnApplicableFor || ''
      })),
      attributes: attrPayload
    }).pipe(
      takeUntil(this.destroy$),
      finalize(() => {
        this.isPosting = false;
        this.cdr.detectChanges();
      })
    ).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.notify.success(res.message || 'GRN Posted Successfully');
          this.resetForm();
        } else {
          this.notify.error(res?.message || 'Error posting GRN');
        }
      },
      error: () => {
        this.notify.error('Failed to post GRN');
      }
    });
  }

  onPostAllQcQtyClick(): void {
    if (!this.entries.length) {
      this.notify.error('Load QC Details first');
      return;
    }
    for (const item of this.entries) {
      item.quantity = item.qcQuantity - item.quantityGRN;
    }
    this.onPostClick();
  }

  private validateForPost(): boolean {
    if (!this.gateEntryNo) {
      this.notify.error('Select Gate Entry No');
      return false;
    }
    if (!this.qcType) {
      this.notify.error('Select GRN Type');
      return false;
    }
    if (!this.entries.length) {
      this.notify.error('Nothing to Post');
      return false;
    }
    return true;
  }

  private resetForm(): void {
    this.gateEntryNo = '';
    this.qcType = '';
    this.deviceId = 0;
    this.entries = [];
    this.devices = [];
    this.gateEntryService.getGrnGateEntries(this.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          this.gateEntries = res.data || [];
        }
        this.cdr.detectChanges();
      },
      error: () => {}
    });
    this.loadAttributes();
  }
}
