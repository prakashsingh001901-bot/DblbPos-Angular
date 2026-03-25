import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { MasterDataService } from '../../services/master-data.service';
import { SearchableSelectComponent, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';
import {
  AttributeProcessMappingService,
  ProcessMaster,
  ProcessAttribute
} from '../../services/attribute-process-mapping.service';

interface AvailableAttribute {
  attributeID: number;
  attributeName: string;
  printArea: string;
}

interface SelectedAttribute {
  attributeID: number;
  attributeName: string;
  printArea: string;
  sequenceNo: number;
  isPrintable: boolean;
}

@Component({
  selector: 'app-attribute-process-mapping',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './attribute-process-mapping.component.html',
  styleUrls: ['./attribute-process-mapping.component.scss']
})
export class AttributeProcessMappingComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  // Processes that are common across all warehouses (no warehouse selection needed)
  private readonly warehouseExemptProcesses = new Set(['Vendor', 'Customer']);

  // Dropdowns
  processes: ProcessMaster[] = [];
  warehouses: any[] = [];
  selectedProcess: string | null = null;
  selectedWarehouseId: number | null = null;

  // Process dropdown columns
  processColumns: ColumnDef[] = [
    { field: 'processName', header: 'Process Name', width: '260px' }
  ];

  // Warehouse dropdown columns
  warehouseColumns: ColumnDef[] = [
    { field: 'name', header: 'Name', width: '260px' }
  ];

  // Dual-panel lists
  allAttributes: AvailableAttribute[] = [];
  selectedAttributes: SelectedAttribute[] = [];

  // Search
  allAttributesSearch = '';
  selectedAttributesSearch = '';

  // Loading
  isLoading = true;
  isProcessing = false;

  // Permissions
  canShow = false;
  canAdd = false;
  canEdit = false;
  canDelete = false;

  constructor(
    private mappingService: AttributeProcessMappingService,
    private masterDataService: MasterDataService,
    private notify: NotificationService,
    private permissions: PermissionService,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {
    this.canShow = this.permissions.canShow('Process Attribute Mapping');
    this.canAdd = this.permissions.canAdd('Process Attribute Mapping');
    this.canEdit = this.permissions.canEdit('Process Attribute Mapping');
    this.canDelete = this.permissions.canDelete('Process Attribute Mapping');

    if (!this.canShow) {
      this.notify.info("You don't have permission to view this page");
      this.isLoading = false;
      return;
    }
    this.loadInitialData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadInitialData(): void {
    this.isLoading = true;

    this.mappingService.getProcesses()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.processes = res.data || [];
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load processes');
          this.cdr.detectChanges();
        }
      });

    this.masterDataService.getWarehouses()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.warehouses = res.data || [];
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to load warehouses');
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  get isWarehouseExempt(): boolean {
    return !!this.selectedProcess && this.warehouseExemptProcesses.has(this.selectedProcess);
  }

  onProcessChange(val: any): void {
    this.zone.run(() => {
      this.selectedProcess = val || null;
      if (this.isWarehouseExempt) {
        this.selectedWarehouseId = 0;
      } else {
        this.selectedWarehouseId = null;
      }
      this.loadAttributesForSelection();
      this.cdr.detectChanges();
    });
  }

  onWarehouseChange(val: any): void {
    this.zone.run(() => {
      this.selectedWarehouseId = val || null;
      this.loadAttributesForSelection();
      this.cdr.detectChanges();
    });
  }

  private loadAttributesForSelection(): void {
    this.allAttributes = [];
    this.selectedAttributes = [];

    if (!this.selectedProcess) {
      return;
    }

    // For non-exempt processes, warehouse must be selected
    if (!this.isWarehouseExempt && (!this.selectedWarehouseId || this.selectedWarehouseId <= 0)) {
      return;
    }

    const effectiveWarehouseId = this.isWarehouseExempt ? 0 : this.selectedWarehouseId!;

    this.isProcessing = true;

    // Load all attributes
    this.mappingService.getAllAttributes()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            const all: AvailableAttribute[] = (res.data || []).map((a: any) => ({
              attributeID: a.attributeID,
              attributeName: a.attributeName,
              printArea: a.printArea || ''
            }));

            // Load selected attributes
            this.mappingService.getSelectedAttributes(this.selectedProcess!, effectiveWarehouseId)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (selRes: any) => {
                  if (selRes?.success) {
                    this.selectedAttributes = (selRes.data || []).map((s: any) => ({
                      attributeID: s.attributeID,
                      attributeName: s.attributeName,
                      printArea: s.printArea || '',
                      sequenceNo: s.sequenceNo,
                      isPrintable: s.isPrintable
                    }));

                    // Remove selected from available
                    const selectedIds = new Set(this.selectedAttributes.map(s => s.attributeID));
                    this.allAttributes = all.filter(a => !selectedIds.has(a.attributeID));
                  }
                  this.isProcessing = false;
                  this.cdr.detectChanges();
                },
                error: () => {
                  this.notify.error('Failed to load selected attributes');
                  this.isProcessing = false;
                  this.cdr.detectChanges();
                }
              });
          } else {
            this.isProcessing = false;
            this.cdr.detectChanges();
          }
        },
        error: () => {
          this.notify.error('Failed to load attributes');
          this.isProcessing = false;
          this.cdr.detectChanges();
        }
      });
  }

  get filteredAllAttributes(): AvailableAttribute[] {
    if (!this.allAttributesSearch) return this.allAttributes;
    const search = this.allAttributesSearch.toLowerCase();
    return this.allAttributes.filter(a => a.attributeName.toLowerCase().includes(search));
  }

  get filteredSelectedAttributes(): SelectedAttribute[] {
    let list = [...this.selectedAttributes];
    if (this.selectedAttributesSearch) {
      const search = this.selectedAttributesSearch.toLowerCase();
      list = list.filter(a => a.attributeName.toLowerCase().includes(search));
    }
    return list.sort((a, b) => {
      const pa = (a.printArea || '').localeCompare(b.printArea || '');
      return pa !== 0 ? pa : a.sequenceNo - b.sequenceNo;
    });
  }

  get showPanels(): boolean {
    if (!this.selectedProcess) return false;
    if (this.isWarehouseExempt) return true;
    return !!this.selectedWarehouseId && this.selectedWarehouseId > 0;
  }

  addAttribute(item: AvailableAttribute): void {
    if (!this.canAdd) {
      this.notify.info("You don't have permission to add");
      return;
    }

    if (!this.isWarehouseExempt && (!this.selectedWarehouseId || this.selectedWarehouseId <= 0)) {
      this.notify.info('Please select a Warehouse');
      return;
    }

    const effectiveWarehouseId = this.isWarehouseExempt ? 0 : this.selectedWarehouseId!;

    // Calculate next sequence number for same PrintArea
    let maxSeqNo = 0;
    const samePrintArea = this.selectedAttributes.filter(a => a.printArea === item.printArea);
    if (samePrintArea.length > 0) {
      maxSeqNo = Math.max(...samePrintArea.map(a => a.sequenceNo));
    }

    this.isProcessing = true;
    this.mappingService.addMapping({
      processName: this.selectedProcess!,
      attributeId: item.attributeID,
      warehouseId: effectiveWarehouseId,
      seqNo: maxSeqNo + 1,
      printArea: item.printArea
    })
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.notify.success('Attribute added successfully');
            this.loadAttributesForSelection();
          } else {
            // If already exists, just reload
            this.loadAttributesForSelection();
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          const msg = err?.error?.message || 'Failed to add attribute';
          this.notify.error(msg);
          this.isProcessing = false;
          this.cdr.detectChanges();
        }
      });
  }

  removeAttribute(item: SelectedAttribute): void {
    if (!this.canDelete) {
      this.notify.info("You don't have permission to delete");
      return;
    }

    if (!this.isWarehouseExempt && (!this.selectedWarehouseId || this.selectedWarehouseId <= 0)) {
      this.notify.info('Please select a Warehouse');
      return;
    }

    const effectiveWarehouseId = this.isWarehouseExempt ? 0 : this.selectedWarehouseId!;

    this.isProcessing = true;
    this.mappingService.removeMapping({
      processName: this.selectedProcess!,
      attributeId: item.attributeID,
      warehouseId: effectiveWarehouseId,
      printArea: item.printArea
    })
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.notify.success('Attribute removed successfully');
            this.loadAttributesForSelection();
          } else {
            this.notify.error(res?.message || 'Failed to remove attribute');
            this.isProcessing = false;
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          const msg = err?.error?.message || 'Failed to remove attribute';
          this.notify.error(msg);
          this.isProcessing = false;
          this.cdr.detectChanges();
        }
      });
  }

  changePrintable(item: SelectedAttribute): void {
    if (!this.canEdit) {
      this.notify.info("You don't have permission to edit");
      return;
    }

    const effectiveWarehouseId = this.isWarehouseExempt ? 0 : this.selectedWarehouseId!;

    this.mappingService.togglePrintable({
      attributeId: item.attributeID,
      isPrintable: !item.isPrintable,
      processName: this.selectedProcess!,
      warehouseId: effectiveWarehouseId,
      printArea: item.printArea
    })
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.loadAttributesForSelection();
          } else {
            this.notify.error(res?.message || 'Failed to update printable status');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.notify.error('Failed to update printable status');
          this.cdr.detectChanges();
        }
      });
  }

  updateSequenceNumbers(): void {
    if (!this.canEdit) {
      this.notify.info("You don't have permission to edit");
      return;
    }

    if (!this.isWarehouseExempt && (!this.selectedWarehouseId || this.selectedWarehouseId <= 0)) {
      this.notify.warning('Please select a Warehouse');
      return;
    }

    if (!this.selectedAttributes || this.selectedAttributes.length === 0) {
      this.notify.warning('Nothing to update');
      return;
    }

    // Validate per PrintArea: no duplicates and sequential order (1,2,3...)
    const distinctPrintAreas = [...new Set(this.selectedAttributes.map(a => a.printArea))];

    for (const printArea of distinctPrintAreas) {
      const filtered = this.selectedAttributes.filter(a => a.printArea === printArea);
      const seqNos = filtered.map(a => a.sequenceNo);

      // Check duplicates
      const uniqueSeqs = new Set(seqNos);
      if (uniqueSeqs.size !== seqNos.length) {
        this.notify.error(`Duplicate sequence numbers found for PrintArea '${printArea}'! Please ensure unique numbers.`);
        return;
      }

      // Check sequential order
      const sorted = [...seqNos].sort((a, b) => a - b);
      for (let i = 0; i < sorted.length; i++) {
        if (sorted[i] !== i + 1) {
          this.notify.error(`Invalid sequence numbers for PrintArea '${printArea}'! Ensure numbers are in order (e.g., 1, 2, 3).`);
          return;
        }
      }
    }

    // Build payload matching AttributeMasterDetails shape expected by backend
    const payload = this.selectedAttributes.map(a => ({
      attributeID: a.attributeID,
      attributeName: a.attributeName,
      sequenceNo: a.sequenceNo,
      printArea: a.printArea,
      isPrintable: a.isPrintable
    }));

    const effectiveWarehouseId = this.isWarehouseExempt ? 0 : this.selectedWarehouseId!;

    this.isProcessing = true;
    this.mappingService.updateSequences(payload, effectiveWarehouseId, this.selectedProcess!)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.notify.success('Sequence numbers updated successfully');
            this.loadAttributesForSelection();
          } else {
            this.notify.error(res?.message || 'Failed to update sequence numbers');
            this.isProcessing = false;
          }
          this.cdr.detectChanges();
        },
        error: (err: any) => {
          const msg = err?.error?.message || 'Error occurred, please reload and try again';
          this.notify.error(msg);
          this.isProcessing = false;
          this.cdr.detectChanges();
        }
      });
  }
}
