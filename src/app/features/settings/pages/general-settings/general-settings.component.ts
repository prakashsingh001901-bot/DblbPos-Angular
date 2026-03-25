import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { CompanyService } from '../../services/company.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-general-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchableSelectComponent],
  templateUrl: './general-settings.component.html',
  styleUrls: ['./general-settings.component.scss']
})
export class GeneralSettingsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  isSaving = false;

  model: any = {
    generalId: 0,
    showCurrency: 'Yes',
    discount: 'No Discount',
    negativeCash: 'Warn',
    negativeStock: 'Warn',
    showBatch: 'Yes',
    batchDate: 'Show',
    creditLimit: 'Warn',
    stockCalculationMode: 'FIFO',
    onOverdueSales: 'Do Nothing',
    onOverduePurchase: 'Do Nothing'
  };

  yesNoOptions = [
    { value: 'Yes', label: 'Yes' },
    { value: 'No', label: 'No' }
  ];

  discountOptions = [
    { value: 'No Discount', label: 'No Discount' },
    { value: 'Bill Discount', label: 'Bill Discount' },
    { value: 'Item Discount', label: 'Item Discount' }
  ];

  actionOptions = [
    { value: 'Reject', label: 'Reject' },
    { value: 'Warn', label: 'Warn' },
    { value: 'Do Nothing', label: 'Do Nothing' }
  ];

  stockModeOptions = [
    { value: 'FIFO', label: 'FIFO' }
  ];

  showHideOptions = [
    { value: 'Show', label: 'Show' },
    { value: 'Hide', label: 'Hide' }
  ];

  constructor(
    private companyService: CompanyService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    this.isLoading = true;
    this.companyService.getGeneralSetting().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data) {
          this.model = { ...r.data };
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  save(): void {
    this.isSaving = true;
    this.companyService.updateGeneralSetting(this.model).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isSaving = false;
        if (r.success) {
          this.notify.success('Updated successfully');
        } else {
          this.notify.error(r.message || 'Update failed');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.notify.error('Error updating settings');
        this.cdr.detectChanges();
      }
    });
  }
}
