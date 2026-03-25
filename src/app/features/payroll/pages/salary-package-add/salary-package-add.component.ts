import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { SalaryPackageService, PayHeadLookup, SalaryPackageDetailView } from '../../services/salary-package.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-salary-package-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './salary-package-add.component.html',
  styleUrls: ['./salary-package-add.component.scss']
})
export class SalaryPackageAddComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  private destroy$ = new Subject<void>();

  packageName = '';
  isActive = true;
  narration = '';

  payHeads: PayHeadLookup[] = [];
  lineItems: SalaryPackageDetailView[] = [];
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
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadLookups();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadLookups(): void {
    this.isLoading = true;
    this.service.getPayHeadLookups().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.payHeads = res?.data ?? [];
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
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
      salaryPackageId: 0,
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

    this.service.checkDuplicate(this.packageName.trim()).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.data === true) {
          this.isSaving = false;
          this.notify.warning('A salary package with this name already exists');
          this.cdr.detectChanges();
          return;
        }

        const payload = {
          salaryPackageName: this.packageName.trim(),
          isActive: this.isActive,
          narration: this.narration,
          totalAmount: this.totalAmount,
          listPackage: this.lineItems.map(item => ({
            salaryPackageDetailsId: 0,
            salaryPackageId: 0,
            payHeadId: item.payHeadId,
            amount: item.amount,
            narration: item.narration || ''
          })),
          listDelete: []
        };

        this.service.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
          next: (saveRes) => {
            this.isSaving = false;
            if (saveRes?.success) {
              this.notify.success(saveRes.message);
              this.router.navigate(['/app/payroll/salary-package']);
            } else {
              this.notify.error(saveRes?.message ?? 'Failed to save');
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
