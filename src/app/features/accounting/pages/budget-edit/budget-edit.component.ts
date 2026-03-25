import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { BudgetDetailsService } from '../../services/budget-details.service';
import { NotificationService } from '@core/services/notification.service';
import { AuthService } from '@core/authentication/auth.service';

interface BudgetRow {
  dimensionId: number;
  fieldValues: Record<string, string>;
  yearlyBudget: number;
  monthlyValues: Record<string, number>;   // key = 'YYYY-MM'
  existingDetailIds: Record<string, number>; // key = 'YYYY-MM'
  manuallyEditedMonths: string[];            // 'YYYY-MM'
  isLocked: boolean;
  isInitial: boolean;
  isNewAfterReopen: boolean;
}

interface MonthColumn {
  key: string;      // 'YYYY-MM' for lookups
  label: string;    // 'MMM-yy' display
  date: Date;
}

@Component({
  selector: 'app-budget-edit',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './budget-edit.component.html',
  styleUrls: ['./budget-edit.component.scss']
})
export class BudgetEditComponent implements OnInit, OnDestroy {
  budgetMasterId = 0;
  attributeCategoryNameId = 0;
  master: any = {};
  headerColumns: string[] = [];
  monthColumns: MonthColumn[] = [];
  rows: BudgetRow[] = [];
  dimensions: any[] = [];
  isLoading = true;
  isSaving = false;
  hasBudgetApproval = false;
  userEmail = '';
  private destroy$ = new Subject<void>();

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private budgetService: BudgetDetailsService,
    private notify: NotificationService,
    private auth: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const user = this.auth.getCurrentUser();
    this.userEmail = user?.email ?? '';

    this.route.params.pipe(takeUntil(this.destroy$)).subscribe(params => {
      this.budgetMasterId = +params['budgetMasterId'] || 0;
      this.attributeCategoryNameId = +params['attributeCategoryNameId'] || 0;
      this.loadPermissions();
      this.loadData();
    });
  }

  ngOnDestroy(): void { this.destroy$.next(); this.destroy$.complete(); }

  private loadPermissions(): void {
    if (!this.userEmail) return;
    this.budgetService.getUserPermissions(this.userEmail).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.data) this.hasBudgetApproval = res.data.budgetApproval ?? false;
        this.cdr.detectChanges();
      }
    });
  }

  private loadData(): void {
    this.isLoading = true;
    this.budgetService.loadBudgetDetails(this.budgetMasterId, this.attributeCategoryNameId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (!res?.success || !res?.data) {
            this.notify.error(res?.message ?? 'Budget master not found.');
            this.router.navigate(['/app/budget/details']);
            return;
          }

          const data = res.data;
          this.master = data.master;
          this.dimensions = data.dimensions ?? [];
          const existingDetails: any[] = data.existingDetails ?? [];

          this.buildMonthColumns();

          // Build header columns from dimensions
          this.headerColumns = [...new Set(this.dimensions.map((d: any) => d.attributeName))];

          // Group dimensions by dimensionId
          const dimGroups = new Map<number, any[]>();
          for (const d of this.dimensions) {
            if (!dimGroups.has(d.dimensionId)) dimGroups.set(d.dimensionId, []);
            dimGroups.get(d.dimensionId)!.push(d);
          }

          this.rows = [];

          if (existingDetails.length > 0) {
            // Group existing details by rowNo + attributeName
            const grouped = new Map<string, any[]>();
            for (const d of existingDetails) {
              const key = `${d.rowNo}|${d.attributeName}`;
              if (!grouped.has(key)) grouped.set(key, []);
              grouped.get(key)!.push(d);
            }

            for (const [, grp] of grouped) {
              const first = grp[0];
              const fieldParts = (first.attributeName ?? '').split('|');
              const fieldValues: Record<string, string> = {};
              this.headerColumns.forEach((col, i) => { fieldValues[col] = fieldParts[i] ?? ''; });

              const latest = grp.reduce((a: any, b: any) => a.budgeDetailsId > b.budgeDetailsId ? a : b);

              const monthlyValues: Record<string, number> = {};
              const existingIds: Record<string, number> = {};
              for (const mc of this.monthColumns) {
                const match = grp.find((x: any) => this.toMonthKey(x.date) === mc.key);
                monthlyValues[mc.key] = match ? match.monthlyBudget : 0;
                existingIds[mc.key] = match ? match.budgeDetailsId : 0;
              }

              this.rows.push({
                dimensionId: latest.dimensionId,
                fieldValues,
                yearlyBudget: latest.yearlyBudget,
                monthlyValues,
                existingDetailIds: existingIds,
                manuallyEditedMonths: [],
                isLocked: latest.isApproved && this.master.status !== 'Re-Open',
                isInitial: latest.isInitial,
                isNewAfterReopen: !latest.isInitial
              });
            }

            if (this.master.status === 'Re-Open') {
              this.loadReopenRows();
            }
          } else {
            // First-time creation
            for (const [dimId, dims] of dimGroups) {
              const fieldValues: Record<string, string> = {};
              for (const d of dims) { fieldValues[d.attributeName] = d.defaultValue ?? ''; }

              const monthlyValues: Record<string, number> = {};
              for (const mc of this.monthColumns) monthlyValues[mc.key] = 0;

              this.rows.push({
                dimensionId: dimId,
                fieldValues,
                yearlyBudget: 0,
                monthlyValues,
                existingDetailIds: {},
                manuallyEditedMonths: [],
                isLocked: false,
                isInitial: true,
                isNewAfterReopen: false
              });
            }
          }

          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.isLoading = false;
          this.notify.error('Failed to load budget details.');
          this.cdr.detectChanges();
        }
      });
  }

  private buildMonthColumns(): void {
    this.monthColumns = [];
    if (!this.master?.fromDate || !this.master?.toDate) return;

    const from = new Date(this.master.fromDate);
    const to = new Date(this.master.toDate);
    let iter = new Date(from.getFullYear(), from.getMonth(), 1);
    const end = new Date(to.getFullYear(), to.getMonth(), 1);

    const shortMonths = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

    while (iter <= end) {
      const key = `${iter.getFullYear()}-${String(iter.getMonth() + 1).padStart(2, '0')}`;
      const label = `${shortMonths[iter.getMonth()]}-${String(iter.getFullYear()).slice(-2)}`;
      this.monthColumns.push({ key, label, date: new Date(iter) });
      iter = new Date(iter.getFullYear(), iter.getMonth() + 1, 1);
    }
  }

  private toMonthKey(dateStr: string): string {
    const d = new Date(dateStr);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  get isDisabled(): boolean {
    return this.master?.status === 'Sent For Approval' || this.master?.status === 'Approved';
  }

  isRowDisabled(row: BudgetRow): boolean {
    return row.isLocked || this.isDisabled;
  }

  // ─── Yearly Budget Input ───

  onYearlyBudgetInput(row: BudgetRow, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    if (value === '-') return;

    const val = parseFloat(value) || 0;
    const isFreshCreate = this.master.status === 'Open' || !this.master.status;

    if (!row.isNewAfterReopen && (isFreshCreate || val < 0)) {
      if (val < 0) {
        this.notify.warning('Negative Yearly Budget is not allowed.', 'Validation');
        row.yearlyBudget = 0;
        this.cdr.detectChanges();
        return;
      }
    }

    row.yearlyBudget = val;

    if (row.yearlyBudget > 0) {
      for (const mc of this.monthColumns) {
        if ((row.monthlyValues[mc.key] ?? 0) < 0) {
          row.monthlyValues[mc.key] = 0;
          this.notify.warning('Monthly values cannot be negative when yearly budget is positive.', 'Validation');
        }
      }
    }

    row.manuallyEditedMonths = [];
    this.recalculateAutoMonths(row);
    this.cdr.detectChanges();
  }

  // ─── Monthly Value Change ───

  onMonthValueChanged(row: BudgetRow, monthKey: string, event: Event): void {
    let newVal = parseFloat((event.target as HTMLInputElement).value) || 0;
    const isFreshCreate = this.master.status === 'Open' || !this.master.status;

    if ((row.isInitial || isFreshCreate) && newVal < 0) {
      this.notify.warning('Negative monthly values are not allowed.', 'Validation');
      newVal = 0;
    }

    if (row.yearlyBudget > 0 && newVal < 0) {
      this.notify.warning('Negative monthly values are not allowed when yearly budget is positive.', 'Validation');
      newVal = 0;
    }

    row.monthlyValues[monthKey] = newVal;
    if (!row.manuallyEditedMonths.includes(monthKey)) {
      row.manuallyEditedMonths.push(monthKey);
    }

    this.recalculateAutoMonths(row);
    this.cdr.detectChanges();
  }

  // ─── Auto-Distribute Months ───

  private recalculateAutoMonths(row: BudgetRow): void {
    if (!this.monthColumns.length) return;

    const totalBudget = row.yearlyBudget;
    const manualMonths = row.manuallyEditedMonths;
    const manualSum = manualMonths.reduce((sum, m) => sum + (row.monthlyValues[m] ?? 0), 0);
    const autoMonthKeys = this.monthColumns.map(mc => mc.key).filter(k => !manualMonths.includes(k));
    const autoCount = autoMonthKeys.length;

    if (autoCount <= 0) return;

    const remaining = totalBudget - manualSum;
    const perMonth = Math.round((remaining / autoCount) * 100) / 100;

    for (const k of autoMonthKeys) {
      row.monthlyValues[k] = perMonth;
    }

    // Rounding adjustment
    const newTotal = Object.values(row.monthlyValues).reduce((a, b) => a + b, 0);
    const diff = Math.round((totalBudget - newTotal) * 100) / 100;
    if (Math.abs(diff) > 0.001) {
      const lastAuto = autoMonthKeys[autoMonthKeys.length - 1];
      if (lastAuto) row.monthlyValues[lastAuto] += diff;
    }
  }

  // ─── Save ───

  saveDetails(): void {
    if (!this.rows.length) { this.notify.error('No rows to save.'); return; }

    this.isSaving = true;
    const toSave: any[] = [];

    for (const row of this.rows) {
      if (row.isLocked) continue;

      const attributeName = Object.values(row.fieldValues).join('|');

      // Find dimension matching this row
      const matchDim = this.dimensions.find((d: any) => {
        const dimGroup = this.dimensions.filter((x: any) => x.dimensionId === d.dimensionId);
        const joined = dimGroup.map((x: any) => x.defaultValue ?? '').join('|');
        return d.attributeCategoryNameId === this.attributeCategoryNameId && joined === attributeName;
      });
      const dimensionId = matchDim ? matchDim.dimensionId : 0;

      for (const mc of this.monthColumns) {
        const id = row.existingDetailIds[mc.key] ?? 0;
        toSave.push({
          budgeDetailsId: id,
          budgetMasterId: this.budgetMasterId,
          dimensionId,
          date: mc.date.toISOString(),
          attributeName,
          yearlyBudget: row.yearlyBudget,
          monthlyBudget: row.monthlyValues[mc.key] ?? 0,
          tenantId: this.master.tenantId ?? '',
          isApproved: false
        });
      }
    }

    this.budgetService.saveBulk(toSave, this.master.status ?? 'Open')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          if (res.success) {
            this.notify.success(res.message ?? 'Budget saved successfully.');
            this.router.navigate(['/app/budget/details']);
          } else {
            this.notify.error(res.message ?? 'Failed to save budget.');
          }
          this.cdr.detectChanges();
        },
        error: () => { this.isSaving = false; this.cdr.detectChanges(); }
      });
  }

  // ─── Status Actions ───

  onSendForApproval(): void {
    if (this.master.status === 'Open' || this.master.status === 'Re-Open') {
      this.saveAndChangeStatus('Sent For Approval');
    } else {
      this.notify.error("Only budgets with status 'Open' can be sent for approval.", 'Action Not Allowed');
    }
  }

  onApprove(): void {
    if (this.master.status === 'Sent For Approval' || this.master.status === 'Re-Open') {
      this.saveAndChangeStatus('Approved');
    } else {
      this.notify.error("Only budgets with status 'Sent For Approval' or 'Re-Open' can be approved.", 'Action Not Allowed');
    }
  }

  onReject(): void {
    if (this.master.status === 'Sent For Approval') {
      this.changeStatus('Rejected');
    } else {
      this.notify.error("Only budgets with status 'Sent For Approval' can be rejected.", 'Action Not Allowed');
    }
  }

  onReopen(): void {
    if (this.master.status === 'Approved') {
      this.loadReopenRows();
      this.changeStatus('Re-Open');
    } else {
      this.notify.error("Only budgets with status 'Approved' can be reopened.", 'Action Not Allowed');
    }
  }

  private saveAndChangeStatus(newStatus: string): void {
    if (!this.rows.length) { this.notify.error('No rows to save.'); return; }

    this.isSaving = true;
    const toSave: any[] = [];

    for (const row of this.rows) {
      if (row.isLocked) continue;
      const attributeName = Object.values(row.fieldValues).join('|');
      const matchDim = this.dimensions.find((d: any) => {
        const dimGroup = this.dimensions.filter((x: any) => x.dimensionId === d.dimensionId);
        const joined = dimGroup.map((x: any) => x.defaultValue ?? '').join('|');
        return d.attributeCategoryNameId === this.attributeCategoryNameId && joined === attributeName;
      });
      const dimensionId = matchDim ? matchDim.dimensionId : 0;

      for (const mc of this.monthColumns) {
        const id = row.existingDetailIds[mc.key] ?? 0;
        toSave.push({
          budgeDetailsId: id,
          budgetMasterId: this.budgetMasterId,
          dimensionId,
          date: mc.date.toISOString(),
          attributeName,
          yearlyBudget: row.yearlyBudget,
          monthlyBudget: row.monthlyValues[mc.key] ?? 0,
          tenantId: this.master.tenantId ?? '',
          isApproved: false
        });
      }
    }

    this.budgetService.saveBulk(toSave, this.master.status ?? 'Open')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (saveRes) => {
          if (saveRes.success) {
            this.changeStatus(newStatus);
          } else {
            this.isSaving = false;
            this.notify.error(saveRes.message ?? 'Failed to save budget.');
            this.cdr.detectChanges();
          }
        },
        error: () => { this.isSaving = false; this.cdr.detectChanges(); }
      });
  }

  private changeStatus(newStatus: string): void {
    this.budgetService.changeStatus(this.budgetMasterId, newStatus, this.userEmail)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSaving = false;
          if (res.success) {
            this.notify.success(res.message ?? 'Budget status updated successfully.');
            this.router.navigate(['/app/budget/details']);
          } else {
            this.notify.error(res.message ?? 'Failed to update budget status.');
          }
          this.cdr.detectChanges();
        },
        error: () => { this.isSaving = false; this.cdr.detectChanges(); }
      });
  }

  // ─── Re-Open Logic ───

  private loadReopenRows(): void {
    // Lock all existing rows
    for (const row of this.rows) {
      row.isLocked = true;
    }

    // Create new editable copies from initial rows
    const newRows: BudgetRow[] = this.rows
      .filter(r => r.isInitial)
      .map(oldRow => ({
        dimensionId: oldRow.dimensionId,
        fieldValues: { ...oldRow.fieldValues },
        yearlyBudget: 0,
        monthlyValues: this.monthColumns.reduce((acc, mc) => { acc[mc.key] = 0; return acc; }, {} as Record<string, number>),
        existingDetailIds: {},
        manuallyEditedMonths: [],
        isLocked: false,
        isInitial: false,
        isNewAfterReopen: true
      }));

    this.rows = [...this.rows.filter(r => r.isLocked), ...newRows];
    this.cdr.detectChanges();
  }

  // ─── Status Helpers ───

  get showSaveAndSendForApproval(): boolean {
    return this.master?.status === 'Open' || !this.master?.status;
  }

  get showRejectAndApprove(): boolean {
    return this.master?.status === 'Sent For Approval' && this.hasBudgetApproval;
  }

  get showReopen(): boolean {
    return this.master?.status === 'Approved' && this.hasBudgetApproval;
  }

  get showSendForApprovalOnly(): boolean {
    return this.master?.status === 'Re-Open';
  }

  goBack(): void {
    this.router.navigate(['/app/budget/details']);
  }
}
