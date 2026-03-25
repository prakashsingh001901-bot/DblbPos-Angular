import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  SalaryPackageService,
  PayHeadLookup,
  SalaryPackageDetailView,
  DeleteItem
} from '../../services/salary-package.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-salary-package-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './salary-package-edit.component.html',
  styleUrls: ['./salary-package-edit.component.scss']
})
export class SalaryPackageEditComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  private destroy$ = new Subject<void>();
  private packageId = 0;

  packageName = '';
  isActive = true;
  narration = '';

  payHeads: PayHeadLookup[] = [];
  lineItems: SalaryPackageDetailView[] = [];
  deletedItems: DeleteItem[] = [];
  private nextId = 1;

  selectedPayHeadId = 0;
  selectedType = '';
  selectedAmount = 0;

  get payHeadOptions(): { value: number; label: string }[] {
    return this.payHeads.map(p => ({ value: p.payHeadId, label: p.payHeadName }));
  }

  get totalAmount(): number {
    return this.lineItems.reduce((sum, item) => sum + (item.amount || 0), 0);
  }

  constructor(
    private service: SalaryPackageService,
    private notify: NotificationService,
    private route: ActivatedRoute,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.packageId = Number(this.route.snapshot.paramMap.get('id')) || 0;
    if (!this.packageId) {
      this.notify.error('Invalid salary package ID');
      this.router.navigate(['/app/payroll/salary-package']);
      return;
    }
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    this.isLoading = true;
    forkJoin({
      master: this.service.getById(this.packageId),
      details: this.service.getDetails(this.packageId),
      payHeads: this.service.getPayHeadLookups()
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res.master?.success && res.master.data) {
          const m = res.master.data;
          this.packageName = m.salaryPackageName || '';
          this.isActive = m.isActive ?? true;
          this.narration = m.narration || '';
        }

        this.payHeads = res.payHeads?.data ?? [];

        if (res.details?.success && res.details.data) {
          this.lineItems = (res.details.data as any[]).map((d, i) => ({
            id: i + 1,
            salaryPackageDetailsId: d.salaryPackageDetailsId,
            salaryPackageId: d.salaryPackageId,
            payHeadId: d.payHeadId,
            amount: d.amount,
            payHeadName: d.payHeadName || '',
            type: d.type || '',
            narration: d.narration || ''
          }));
          this.nextId = this.lineItems.length + 1;
        }

        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.notify.error('Failed to load salary package data');
        this.cdr.detectChanges();
      }
    });
  }

  onPayHeadChange(payHeadId: number): void {
    this.selectedPayHeadId = payHeadId;
    const ph = this.payHeads.find(p => p.payHeadId === payHeadId);
    this.selectedType = ph?.type ?? '';
  }

  addLineItem(): void {
    if (!this.selectedPayHeadId || this.selectedPayHeadId === 0) {
      this.notify.warning('Please select a pay head');
      return;
    }
    if (!this.selectedAmount || this.selectedAmount <= 0) {
      this.notify.warning('Amount must be greater than 0');
      return;
    }

    const ph = this.payHeads.find(p => p.payHeadId === this.selectedPayHeadId);
    if (!ph) return;

    const item: SalaryPackageDetailView = {
      id: this.nextId++,
      salaryPackageDetailsId: 0,
      salaryPackageId: this.packageId,
      payHeadId: this.selectedPayHeadId,
      amount: this.selectedAmount,
      payHeadName: ph.payHeadName,
      type: ph.type,
      narration: ''
    };

    this.lineItems = [...this.lineItems, item];
    this.selectedPayHeadId = 0;
    this.selectedType = '';
    this.selectedAmount = 0;
    this.cdr.detectChanges();
  }

  removeLineItem(item: SalaryPackageDetailView): void {
    if (item.salaryPackageDetailsId > 0) {
      this.deletedItems.push({ salaryPackageDetailsId: item.salaryPackageDetailsId });
    }
    this.lineItems = this.lineItems.filter(i => i.id !== item.id);
    this.cdr.detectChanges();
  }

  save(): void {
    if (!this.packageName?.trim()) {
      this.notify.warning('Package name is required');
      return;
    }
    if (this.lineItems.length === 0) {
      this.notify.warning('Please add at least one pay head item');
      return;
    }

    this.isSaving = true;

    this.service.checkDuplicate(this.packageName.trim(), this.packageId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.data === true) {
          this.isSaving = false;
          this.notify.warning('A salary package with this name already exists');
          this.cdr.detectChanges();
          return;
        }

        const payload = {
          salaryPackageId: this.packageId,
          salaryPackageName: this.packageName.trim(),
          isActive: this.isActive,
          narration: this.narration,
          totalAmount: this.totalAmount,
          listPackage: this.lineItems.map(item => ({
            salaryPackageDetailsId: item.salaryPackageDetailsId || 0,
            salaryPackageId: this.packageId,
            payHeadId: item.payHeadId,
            amount: item.amount,
            narration: item.narration || ''
          })),
          listDelete: this.deletedItems
        };

        this.service.update(this.packageId, payload).pipe(takeUntil(this.destroy$)).subscribe({
          next: (saveRes) => {
            this.isSaving = false;
            if (saveRes?.success) {
              this.notify.success(saveRes.message);
              this.router.navigate(['/app/payroll/salary-package']);
            } else {
              this.notify.error(saveRes?.message ?? 'Failed to update');
            }
            this.cdr.detectChanges();
          },
          error: () => {
            this.isSaving = false;
            this.notify.error('An error occurred while saving');
            this.cdr.detectChanges();
          }
        });
      },
      error: () => {
        this.isSaving = false;
        this.notify.error('An error occurred while checking duplicates');
        this.cdr.detectChanges();
      }
    });
  }

  fmtCurrency(value: number): string {
    return (value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
}
