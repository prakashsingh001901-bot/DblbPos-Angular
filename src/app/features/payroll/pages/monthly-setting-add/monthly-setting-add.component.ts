import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  MonthlySalarySettingService,
  PackageLookup,
  EmployeeSettingRow,
  MonthlySalarySaveModel
} from '../../services/monthly-salary-setting.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-monthly-setting-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './monthly-setting-add.component.html',
  styleUrls: ['./monthly-setting-add.component.scss']
})
export class MonthlySettingAddComponent implements OnInit, OnDestroy {
  isLoading = true;
  isSaving = false;
  isLoadingEmployees = false;
  private destroy$ = new Subject<void>();

  salaryMonth = '';
  packages: PackageLookup[] = [];
  employees: EmployeeSettingRow[] = [];

  get packageOptions(): { value: number; label: string }[] {
    return this.packages.map(p => ({ value: p.salaryPackageId, label: p.salaryPackageName }));
  }

  constructor(
    private service: MonthlySalarySettingService,
    private notify: NotificationService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const today = new Date();
    this.salaryMonth = this.toMonthStr(today);
    this.loadInitialData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadInitialData(): void {
    this.isLoading = true;
    const yearMonth = this.computeYearMonth(this.salaryMonth);

    forkJoin({
      packages: this.service.getPackages(),
      employees: this.service.getEmployees(yearMonth)
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.packages = res.packages?.data ?? [];
        this.employees = res.employees?.data ?? [];
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.cdr.detectChanges();
      }
    });
  }

  onMonthChange(): void {
    if (!this.salaryMonth) return;
    this.loadEmployeesForMonth();
  }

  private loadEmployeesForMonth(): void {
    const yearMonth = this.computeYearMonth(this.salaryMonth);
    this.isLoadingEmployees = true;
    this.service.getEmployees(yearMonth).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.employees = res?.data ?? [];
        this.isLoadingEmployees = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.employees = [];
        this.isLoadingEmployees = false;
        this.cdr.detectChanges();
      }
    });
  }

  save(): void {
    if (!this.salaryMonth) {
      this.notify.warning('Salary month is required');
      return;
    }
    if (!this.employees.length) {
      this.notify.warning('No employee data to save');
      return;
    }

    const hasAssignment = this.employees.some(e => e.salaryPackageId > 0);
    if (!hasAssignment) {
      this.notify.warning('Please assign at least one salary package');
      return;
    }

    this.isSaving = true;
    const yearMonth = this.computeYearMonth(this.salaryMonth);
    const [year, month] = this.salaryMonth.split('-').map(Number);
    const salaryDate = new Date(year, month - 1, 1);

    const payload: MonthlySalarySaveModel = {
      salaryMonth: salaryDate.toISOString(),
      yearMonth: yearMonth,
      details: this.employees.map(e => ({
        employeeId: e.employeeId,
        salaryPackageId: e.salaryPackageId,
        monthlySalaryId: e.monthlySalaryId,
        monthlySalaryDetailsId: e.monthlySalaryDetailsId
      }))
    };

    this.service.save(payload).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.isSaving = false;
        if (res?.success) {
          this.notify.success(res.message);
          this.router.navigate(['/app/payroll/monthly-setting']);
        } else {
          this.notify.error(res?.message ?? 'Transaction failed');
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  getPackageName(id: number): string {
    return this.packages.find(p => p.salaryPackageId === id)?.salaryPackageName ?? '';
  }

  private computeYearMonth(monthStr: string): string {
    if (!monthStr) return '';
    const [year, month] = monthStr.split('-').map(Number);
    const d = new Date(year, month - 1, 1);
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${monthNames[d.getMonth()]} ${d.getFullYear()}`;
  }

  private toMonthStr(d: Date): string {
    const y = d.getFullYear();
    const m = (d.getMonth() + 1).toString().padStart(2, '0');
    return `${y}-${m}`;
  }
}
