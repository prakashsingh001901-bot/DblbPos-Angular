import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject, lastValueFrom } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MaterialIssueService } from '../../services/material-issue.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

interface IssueDetail {
  materialIssueDetailsId: number;
  productId: number;
  productName: string;
  unitId: number;
  unitName: string;
  batchId: number;
  barcode: string;
  requestedQuantity: number;
  issuedQuantity: number;
  binId: number;
  issueBinId: number;
  baseUnitId: number;
  unitConversion: number;
  noOfDecimalplaces: number;
  totalQty: number;
}

@Component({
  selector: 'app-material-issue-action',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './material-issue-action.component.html',
  styleUrls: ['./material-issue-action.component.scss']
})
export class MaterialIssueActionComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  isLoading = true;
  isSaving = false;
  issueId = 0;

  master: any = null;
  details: IssueDetail[] = [];
  fromBins: any[] = [];
  yourRemarks = '';

  // Permission
  canEdit = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private svc: MaterialIssueService,
    private notify: NotificationService,
    private permission: PermissionService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.issueId = Number(this.route.snapshot.paramMap.get('id')) || 0;
    this.canEdit = this.permission.canEdit('Material Issue');
    if (this.issueId > 0) {
      this.loadData();
    } else {
      this.notify.error('Invalid material issue ID.');
      this.router.navigate(['/app/MaterialIssue']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get isOpen(): boolean {
    return this.master?.status === 'Open';
  }

  private loadData(): void {
    this.svc.getById(this.issueId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.master = res.data.master;
          this.details = (res.data.details || []).map((d: any) => ({
            ...d,
            totalQty: d.totalQty || 0
          }));
          this.yourRemarks = this.master.issuedRemarks || this.master.cancelledRemarks || '';
          this.loadBinsAndTotalQty();
        } else {
          this.notify.error(res?.message || 'Material issue not found.');
          this.master = null;
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      },
      error: () => {
        this.notify.error('Failed to load material issue.');
        this.master = null;
        this.isLoading = false;
      }
    });
  }

  private loadBinsAndTotalQty(): void {
    if (!this.master || this.master.warehouseId <= 0) {
      this.isLoading = false;
      this.cdr.detectChanges();
      return;
    }

    this.svc.getBinsByWarehouse(this.master.warehouseId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          this.fromBins = res.data.fromBins || [];
        }
        this.refreshTotalQty();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  private refreshTotalQty(): void {
    if (!this.master || this.master.fromBinId <= 0 || this.details.length === 0) {
      this.isLoading = false;
      this.cdr.detectChanges();
      return;
    }

    let pending = this.details.length;
    for (const item of this.details) {
      if (item.productId <= 0) {
        pending--;
        if (pending === 0) { this.isLoading = false; this.cdr.detectChanges(); }
        continue;
      }
      this.svc.getProductsByBin(this.master.fromBinId, this.master.warehouseId, item.productId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            if (res?.success && res.data) {
              const products: any[] = res.data;
              const match = products.find((p: any) => p.batchId === item.batchId);
              if (match) {
                const conversion = item.unitConversion > 0 ? item.unitConversion : 1;
                const decimals = item.noOfDecimalplaces > 0 ? item.noOfDecimalplaces : 2;
                item.totalQty = parseFloat(((match.qty || 0) * conversion).toFixed(decimals));
              }
            }
            pending--;
            if (pending === 0) { this.isLoading = false; this.cdr.detectChanges(); }
          },
          error: () => {
            pending--;
            if (pending === 0) { this.isLoading = false; this.cdr.detectChanges(); }
          }
        });
    }
  }

  onFromBinChanged(): void {
    if (!this.master) return;
    const selectedBin = this.fromBins.find(b => b.binId === this.master.fromBinId);
    this.master.fromBin = selectedBin?.code || '';

    // Check zone mapping
    if (this.master.fromBinId > 0 && this.master.toBinId > 0) {
      this.svc.checkZoneMapping(this.master.fromBinId, this.master.toBinId, this.master.warehouseId)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (res) => {
            if (res?.success && res.data && !res.data.isMapped) {
              this.notify.error(res.data.message || 'Zone mapping not found for selected bins.');
            }
          }
        });
    }

    this.refreshTotalQty();
  }

  async onIssue(): Promise<void> {
    if (!this.canEdit) {
      this.notify.error("You don't have permission to edit.");
      return;
    }
    if (this.isSaving) return;

    // Validations matching Blazor CheckValidation
    for (const item of this.details) {
      if (item.issuedQuantity < 0) {
        this.notify.error(`Issued Quantity cannot be less than 0 for Product: ${item.productName}`);
        return;
      }
      if (item.issuedQuantity > item.totalQty) {
        this.notify.error(`Issued Quantity cannot be greater than Total Qty for Product: ${item.productName}`);
        return;
      }
      if (item.issuedQuantity > item.requestedQuantity) {
        this.notify.error(`Issued Quantity cannot be greater than Requested Quantity for Product: ${item.productName}`);
        return;
      }
      if (item.unitId <= 0) {
        this.notify.error(`Unit Not Found: ${item.productName}`);
        return;
      }
    }

    // Validate warehouse & transit bin
    try {
      const warehouseRes = await lastValueFrom(this.svc.getWarehouse(this.master.warehouseId));
      if (!warehouseRes?.success || !warehouseRes.data) {
        this.notify.error('Unable to get Warehouse Details');
        return;
      }
      if (warehouseRes.data.transitBinId <= 0) {
        this.notify.error('Transit Bin is not Assigned on Warehouse');
        return;
      }

      const binRes = await lastValueFrom(this.svc.checkBin(warehouseRes.data.transitBinId));
      if (binRes?.success && binRes.data) {
        if (!binRes.data.exists) {
          this.notify.error('Transit Bin Not found in Bin Master');
          return;
        }
        if (binRes.data.blocked) {
          this.notify.error('Transit Bin Is Blocked');
          return;
        }
      }

      // Validate UOM conversions
      for (const item of this.details) {
        const convRes = await lastValueFrom(
          this.svc.getUnitConversion(item.productId, item.baseUnitId, item.unitId)
        );
        if (!convRes?.success || !convRes.data || convRes.data.conversion <= 0) {
          this.notify.error(`Valid Product UnitOfMeasure Not found for Product: ${item.productName}`);
          return;
        }
      }
    } catch {
      this.notify.error('Validation failed. Please try again.');
      return;
    }

    this.submitAction('Issued');
  }

  onCancel(): void {
    if (!this.canEdit) {
      this.notify.error("You don't have permission to edit.");
      return;
    }
    if (!this.yourRemarks.trim()) {
      this.notify.error('Enter Your Remarks');
      return;
    }
    this.submitAction('Cancelled');
  }

  private submitAction(type: string): void {
    this.isSaving = true;
    const request: any = {
      materialIssueMasterId: this.issueId,
      type,
      remarks: this.yourRemarks,
      fromBinId: this.master.fromBinId,
      details: this.details.map(d => ({
        materialIssueDetailsId: d.materialIssueDetailsId,
        issuedQuantity: d.issuedQuantity
      }))
    };

    this.svc.approveOrReject(request).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message || `Material issue ${type.toLowerCase()} successfully.`);
          this.router.navigate(['/app/MaterialIssue']);
        } else {
          this.notify.error(res?.message || `Failed to ${type.toLowerCase()} material issue.`);
        }
      },
      error: () => {
        this.isSaving = false;
        this.notify.error('An error occurred.');
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/app/MaterialIssue']);
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-CA');
  }
}
