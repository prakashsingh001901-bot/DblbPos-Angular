import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { GateEntryService } from '../../services/gate-entry.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';

/**
 * Gate Entry Manage — matches Blazor InboundGateEntry.razor
 *
 * Form with cascading dropdowns:
 *  - ASN No selection auto-populates SourceType/PartyType/PartyCode/SourceNo
 *  - Source Type changes Party Type and loads party code list
 *  - Party Code loads source numbers
 *
 * Fields:
 *  Row 1: ASN No, Source Type, Party Type, Party Code, Source No
 *  Row 2: Bill No*, Bill Date*, LLRR No, LLRR Date
 *  Row 3: Vehicle No*, Total Quantity*, Total Value*, Warehouse (disabled)
 *  Row 4: Driver Name, Driver Phone No, Name Of Transporter
 */
@Component({
  selector: 'app-gate-entry-manage',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './gate-entry-manage.component.html',
  styleUrls: ['./gate-entry-manage.component.scss']
})
export class GateEntryManageComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoadingPage = true;
  isProcessing = false;

  // ── Lookups ──
  asnList: any[] = [];
  sourceTypeOptions: any[] = [
    { text: 'Purchase Order', value: 'Purchase Order' },
    { text: 'Sales Return', value: 'Sales Return' },
    { text: 'Transfer', value: 'Transfer' }
  ];
  partyCodeOptions: any[] = [];
  sourceNoOptions: any[] = [];
  warehouses: any[] = [];

  // ── ASN column defs for searchable-select grid dropdown ──
  asnColumns: ColumnDef[] = [
    { field: 'voucherNo', header: 'Voucher No', width: '140px' },
    { field: 'sourceType', header: 'Source Type', width: '140px' }
  ];

  // ── State flags — matches Blazor IsAsnSelected, IsPartyWarehouse ──
  isAsnSelected = false;
  isPartyWarehouse = false;
  defaultWarehouseId = 0;

  // ── Form model — matches Blazor PostedInboundGateEntry ──
  model: any = {
    tempId: 0,
    gateEntryNo: '',
    sourceType: 'Purchase Order',
    sourceNo: '',
    sourceMasterId: 0,
    partyType: 'Supplier',
    partyCode: 0,
    partyName: '',
    warehouseId: 0,
    billNo: '',
    billDate: '',
    llrrNo: '',
    llrrDate: '',
    vehicleNo: '',
    totalQuantity: 0,
    totalValue: 0,
    driverName: '',
    driverPhoneNo: '',
    nameOfTransporter: '',
    asnMasterId: 0,
    asnApplicableFor: ''
  };

  constructor(
    private gateEntryService: GateEntryService,
    private notification: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ═══════════════════════════════════════════════════
  //  Data Loading — matches Blazor LoadData()
  // ═══════════════════════════════════════════════════

  private loadData(): void {
    this.isLoadingPage = true;
    this.isAsnSelected = false;
    this.isPartyWarehouse = false;

    this.gateEntryService.getFormLookups()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          const d = res?.data ?? res;
          if (res?.success === false) {
            this.notification.error(res.message || 'Failed to load form data.', 'Validation Error');
            this.isLoadingPage = false;
            this.cdr.detectChanges();
            return;
          }

          this.defaultWarehouseId = d.defaultWarehouseId;
          this.warehouses = d.warehouses || [];
          this.asnList = (d.asnList || []).map((a: any, idx: number) => ({ ...a, tempId: idx + 1 }));

          // Reset model
          this.resetModel();
          this.model.gateEntryNo = d.gateEntryNo || '';
          this.model.warehouseId = this.defaultWarehouseId;
          this.model.sourceType = 'Purchase Order';

          // Load party codes for default source type
          this.handleSourceTypeChange(this.model.sourceType);

          this.isLoadingPage = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to load gate entry form data.');
          this.isLoadingPage = false;
          this.cdr.detectChanges();
        }
      });
  }

  private resetModel(): void {
    const today = new Date().toISOString().split('T')[0];
    this.model = {
      tempId: 0,
      gateEntryNo: '',
      sourceType: 'Purchase Order',
      sourceNo: '',
      sourceMasterId: 0,
      partyType: 'Supplier',
      partyCode: 0,
      partyName: '',
      warehouseId: this.defaultWarehouseId,
      billNo: '',
      billDate: today,
      llrrNo: '',
      llrrDate: today,
      vehicleNo: '',
      totalQuantity: 0,
      totalValue: 0,
      driverName: '',
      driverPhoneNo: '',
      nameOfTransporter: '',
      asnMasterId: 0,
      asnApplicableFor: ''
    };
    this.partyCodeOptions = [];
    this.sourceNoOptions = [];
    this.isAsnSelected = false;
    this.isPartyWarehouse = false;
  }

  // ═══════════════════════════════════════════════════
  //  ASN Selection — matches Blazor HandleAsnSelectionChange
  // ═══════════════════════════════════════════════════

  onAsnChange(tempId: any): void {
    if (!tempId || tempId === 0) {
      // Cleared — reload fresh
      this.loadData();
      return;
    }

    const selectedAsn = this.asnList.find(a => a.tempId === tempId);
    if (selectedAsn) {
      this.isAsnSelected = true;
      this.populateFromAsn(selectedAsn);
    } else {
      this.isAsnSelected = false;
      this.loadData();
    }
  }

  private populateFromAsn(asn: any): void {
    this.model.sourceType = asn.sourceType || 'Purchase Order';

    // Load party codes based on ASN source type, then set values
    this.handleSourceTypeChange(this.model.sourceType, () => {
      this.model.partyCode = asn.partyCode;
      this.onPartyCodeSet();
      this.model.sourceMasterId = asn.sourceMasterId;
      this.model.sourceNo = asn.sourceNo;
      this.model.billNo = asn.billNo || '';
      this.model.billDate = this.formatDate(asn.billDate);
      this.model.llrrNo = asn.llrrNo || '';
      this.model.llrrDate = this.formatDate(asn.llrrDate);
      this.model.vehicleNo = asn.vehicleNo || '';
      this.model.totalQuantity = asn.totalQuantity || 0;
      this.model.totalValue = asn.totalValue || 0;
      this.model.warehouseId = asn.warehouseId || this.defaultWarehouseId;
      this.model.driverName = asn.driverName || '';
      this.model.driverPhoneNo = asn.driverPhoneNo || '';
      this.model.nameOfTransporter = asn.nameOfTransporter || '';
      this.model.asnMasterId = asn.purchaseAsnId || 0;
      this.model.asnApplicableFor = asn.sourceType || '';
      this.cdr.detectChanges();
    });
  }

  // ═══════════════════════════════════════════════════
  //  Source Type — matches Blazor HandleSourceTypeSelectionChange
  // ═══════════════════════════════════════════════════

  handleSourceTypeChange(sourceType: any, callback?: () => void): void {
    if (!sourceType) return;

    this.model.partyCode = 0;
    this.model.partyName = '';
    this.isPartyWarehouse = false;
    this.sourceNoOptions = [];
    this.partyCodeOptions = [];

    if (sourceType === 'Purchase Order') {
      this.model.partyType = 'Supplier';
      this.gateEntryService.getLedgersByGroup(22)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            this.partyCodeOptions = (res?.data ?? []).map((l: any) => ({ text: l.text, valueInt: l.valueInt }));
            this.cdr.detectChanges();
            if (callback) callback();
          },
          error: () => {
            this.notification.error('Failed to load suppliers.');
            if (callback) callback();
          }
        });
    } else if (sourceType === 'Sales Return') {
      this.model.partyType = 'Customer';
      this.gateEntryService.getLedgersByGroup(26)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            this.partyCodeOptions = (res?.data ?? []).map((l: any) => ({ text: l.text, valueInt: l.valueInt }));
            this.cdr.detectChanges();
            if (callback) callback();
          },
          error: () => {
            this.notification.error('Failed to load customers.');
            if (callback) callback();
          }
        });
    } else if (sourceType === 'Transfer') {
      this.model.partyType = 'Warehouse';
      this.gateEntryService.getWarehouseParties()
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            this.partyCodeOptions = (res?.data ?? []).map((w: any) => ({ text: w.text, valueInt: w.valueInt }));
            this.model.partyCode = this.defaultWarehouseId;
            this.isPartyWarehouse = true;
            this.onPartyCodeSet();
            this.cdr.detectChanges();
            if (callback) callback();
          },
          error: () => {
            this.notification.error('Failed to load warehouses.');
            if (callback) callback();
          }
        });
    } else {
      if (callback) callback();
    }
  }

  onSourceTypeChange(value: any): void {
    this.model.sourceType = value;
    this.handleSourceTypeChange(value);
  }

  // ═══════════════════════════════════════════════════
  //  Party Code — matches Blazor HandlePartyCodeSelectionChange
  // ═══════════════════════════════════════════════════

  onPartyCodeChange(value: any): void {
    this.model.partyCode = value;
    this.onPartyCodeSet();
  }

  private onPartyCodeSet(): void {
    const selected = this.partyCodeOptions.find(p => p.valueInt === this.model.partyCode);
    this.model.partyName = selected?.text || '';

    // Load source numbers
    this.sourceNoOptions = [];
    if (this.model.partyCode > 0 && this.model.sourceType) {
      this.gateEntryService.getSourceNumbers(this.model.partyCode, this.model.sourceType, this.defaultWarehouseId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res: any) => {
            this.sourceNoOptions = (res?.data ?? []).map((s: any) => ({ text: s.text, valueInt: s.valueInt }));
            this.cdr.detectChanges();
          },
          error: () => {
            this.notification.error('Failed to load source numbers.');
          }
        });
    }
  }

  // ═══════════════════════════════════════════════════
  //  Save — matches Blazor SaveNewGateEntryModal + validations
  // ═══════════════════════════════════════════════════

  onSave(): void {
    // Validation chain — matches Blazor exactly
    if (!this.model.sourceType) {
      this.notification.error('Please select a Source Type.', 'Validation Error');
      return;
    }
    if (!this.model.partyCode || this.model.partyCode <= 0) {
      this.notification.error('Please select a Party Code.', 'Validation Error');
      return;
    }

    const selectedSource = this.sourceNoOptions.find(s => s.valueInt === this.model.sourceMasterId);
    const sourceNoText = selectedSource?.text || '';
    if (!sourceNoText || sourceNoText === 'Select') {
      this.notification.error('Please select a Source No.', 'Validation Error');
      return;
    }

    if (!this.model.billNo || !this.model.billNo.trim()) {
      this.notification.error('Bill No cannot be blank.', 'Validation Error');
      return;
    }
    if (!this.model.vehicleNo || !this.model.vehicleNo.trim()) {
      this.notification.error('Vehicle No cannot be blank.', 'Validation Error');
      return;
    }
    if (this.model.totalValue < 0) {
      this.notification.error('Please provide the Total Value.', 'Validation Error');
      return;
    }
    if (this.model.totalQuantity < 0) {
      this.notification.error('Please provide the Total Quantity.', 'Validation Error');
      return;
    }

    // Set sourceNo text
    this.model.sourceNo = sourceNoText;

    this.isProcessing = true;

    // Check if gate entry already exists — matches Blazor checkGateEntryAlreadyExists
    this.gateEntryService.checkExists(this.model)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: async (res: any) => {
          const d = res?.data ?? res;
          if (res?.exists === true || d?.exists === true) {
            const existing = d?.data ?? d;
            const msg = `Gate Entry already exists:\nGate Entry No: ${existing.gateEntryNo}\nAdded By: ${existing.addedBy}\nAdded Date: ${existing.addedDate}\n\nAre you sure you want to continue?`;

            const confirmed = await this.notification.confirm(msg, {
              title: 'Gate Entry',
              confirmText: 'Yes',
              cancelText: 'No'
            });

            if (confirmed) {
              this.postSave();
            } else {
              this.isProcessing = false;
              this.cdr.detectChanges();
            }
          } else {
            this.postSave();
          }
        },
        error: () => {
          this.notification.error('Failed to check gate entry existence.');
          this.isProcessing = false;
          this.cdr.detectChanges();
        }
      });
  }

  private postSave(): void {
    this.gateEntryService.save(this.model)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.notification.success(res.message || 'Gate Entry saved successfully.');
            this.loadData();
          } else {
            this.notification.error(res?.message || 'Failed to save gate entry.');
          }
          this.isProcessing = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notification.error('Failed to save gate entry.');
          this.isProcessing = false;
          this.cdr.detectChanges();
        }
      });
  }

  // ═══════════════════════════════════════════════════
  //  Helpers
  // ═══════════════════════════════════════════════════

  private formatDate(dateVal: any): string {
    if (!dateVal) return new Date().toISOString().split('T')[0];
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return new Date().toISOString().split('T')[0];
    return d.toISOString().split('T')[0];
  }
}
