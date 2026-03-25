import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router, ActivatedRoute } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  EmployeeService, EmployeeModel, EmployeeLookups,
  DesignationLookup, SalaryPackageLookup, WarehouseLookup, EmployeeLookup,
  CategoryLookup, ShiftLookup, WorkWeekLookup, DepartmentLookup
} from '../../services/employee.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-employee-edit',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './employee-edit.component.html',
  styleUrls: ['./employee-edit.component.scss']
})
export class EmployeeEditComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private employeeId = 0;
  isLoadingPage = true;
  isSaving = false;
  isAllocating = false;
  notificationAccordionOpen = false;

  model: EmployeeModel = this.emptyModel();

  // Lookups
  designations: DesignationLookup[] = [];
  designationOptions: SelectOption[] = [];
  packages: SalaryPackageLookup[] = [];
  packageOptions: SelectOption[] = [];
  warehouses: WarehouseLookup[] = [];
  warehouseOptions: SelectOption[] = [];
  employees: EmployeeLookup[] = [];
  managerOptions: SelectOption[] = [];
  categories: CategoryLookup[] = [];
  categoryOptions: SelectOption[] = [];
  categoryColumns: ColumnDef[] = [
    { field: 'code', header: 'Code', width: '80px' },
    { field: 'label', header: 'Name', width: '150px' }
  ];
  shifts: ShiftLookup[] = [];
  shiftOptions: SelectOption[] = [];
  workWeeks: WorkWeekLookup[] = [];
  workWeekOptions: SelectOption[] = [];
  departments: DepartmentLookup[] = [];
  departmentOptions: SelectOption[] = [];

  constructor(
    private employeeService: EmployeeService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.employeeId = Number(this.route.snapshot.paramMap.get('id')) || 0;
    if (!this.employeeId) {
      this.notify.error('Invalid employee ID');
      this.router.navigate(['/app/payroll/employee']);
      return;
    }
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadData(): void {
    forkJoin({
      lookups: this.employeeService.getLookups(),
      employee: this.employeeService.getById(this.employeeId)
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: ({ lookups, employee }) => {
        if (lookups.success && lookups.data) {
          const d = lookups.data as EmployeeLookups;
          this.designations = d.designations ?? [];
          this.designationOptions = this.designations.map(i => ({ value: i.designationId, label: i.designationName }));
          this.packages = d.packages ?? [];
          this.packageOptions = this.packages.map(i => ({ value: i.salaryPackageId, label: i.salaryPackageName }));
          this.warehouses = d.warehouses ?? [];
          this.warehouseOptions = this.warehouses.map(i => ({ value: i.warehouseId, label: i.name }));
          this.employees = d.employees ?? [];
          this.managerOptions = this.employees.map(i => ({ value: i.employeeId, label: i.employeeName }));
          this.categories = d.categories ?? [];
          this.categoryOptions = this.categories.map(i => ({ value: i.employeeCategoryId, label: i.name, code: i.code }));
          this.shifts = d.shifts ?? [];
          this.shiftOptions = this.shifts.map(i => ({ value: i.workShiftMasterId, label: i.name }));
          this.workWeeks = d.workWeeks ?? [];
          this.workWeekOptions = this.workWeeks.map(i => ({ value: i.id, label: i.name }));
          this.departments = d.departments ?? [];
          this.departmentOptions = this.departments.map(i => ({ value: i.id, label: i.departmentName }));
        }
        if (employee.success && employee.data) {
          const e = employee.data;
          this.model = {
            employeeId: e.employeeId,
            employeeName: e.employeeName ?? '',
            employeeCode: e.employeeCode ?? '',
            designationId: e.designationId ?? 0,
            defaultPackageId: e.defaultPackageId ?? 0,
            warehouseId: e.warehouseId ?? 0,
            managerId: e.managerId ?? 0,
            dob: e.dob ? this.formatDate(e.dob) : '',
            maritalStatus: e.maritalStatus || 'Married',
            employeeCategoryId: e.employeeCategoryId ?? 0,
            employeeShiftId: e.employeeShiftId ?? 0,
            employeeWorkWeekPatternId: e.employeeWorkWeekPatternId ?? 0,
            employeeDefaultShiftId: e.employeeDefaultShiftId ?? 0,
            departmentId: e.departmentId ?? 0,
            gender: e.gender || 'Male',
            qualification: e.qualification ?? '',
            address: e.address ?? '',
            phoneNumber: e.phoneNumber ?? '',
            mobileNumber: e.mobileNumber ?? '',
            email: e.email ?? '',
            joiningDate: e.joiningDate ? this.formatDate(e.joiningDate) : '',
            salaryType: e.salaryType || 'Monthly',
            dailyWage: e.dailyWage ?? 0,
            dailyAttendanceRequired: e.dailyAttendanceRequired ?? false,
            enableUserActiveNotification: e.enableUserActiveNotification ?? false,
            notificationInterval: e.notificationInterval ?? 0,
            popupTimeFrame: e.popupTimeFrame ?? 0,
            popupMessage: e.popupMessage ?? '',
            isActive: e.isActive ?? true,
            narration: e.narration ?? ''
          };
        } else {
          this.notify.error('Employee not found');
          this.router.navigate(['/app/payroll/employee']);
          return;
        }
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingPage = false;
        this.notify.error('Failed to load employee data');
        this.cdr.detectChanges();
      }
    });
  }

  private formatDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }

  toggleNotificationAccordion(): void {
    this.notificationAccordionOpen = !this.notificationAccordionOpen;
  }

  private validate(): boolean {
    if (!this.model.employeeName?.trim()) {
      this.notify.warning('Enter Employee Name');
      return false;
    }
    if (!this.model.employeeCode?.trim()) {
      this.notify.warning('Enter Employee Code');
      return false;
    }
    if (!this.model.warehouseId || this.model.warehouseId <= 0) {
      this.notify.warning('Select Warehouse');
      return false;
    }
    if (!this.model.managerId || this.model.managerId <= 0) {
      this.notify.warning('Select Manager');
      return false;
    }
    if (!this.model.employeeShiftId || this.model.employeeShiftId <= 0) {
      this.notify.warning('Select Shift');
      return false;
    }
    if (!this.model.employeeCategoryId || this.model.employeeCategoryId <= 0) {
      this.notify.warning('Select Category');
      return false;
    }
    if (!this.model.employeeWorkWeekPatternId || this.model.employeeWorkWeekPatternId <= 0) {
      this.notify.warning('Select Work Week Pattern');
      return false;
    }
    if (!this.model.employeeDefaultShiftId || this.model.employeeDefaultShiftId <= 0) {
      this.notify.warning('Select Default Shift');
      return false;
    }
    if (!this.model.email?.trim()) {
      this.notify.warning('Enter Email');
      return false;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(this.model.email.trim())) {
      this.notify.warning('Enter a valid Email');
      return false;
    }
    if (this.model.enableUserActiveNotification) {
      if (!this.model.notificationInterval || this.model.notificationInterval < 1) {
        this.notify.warning('Notification Interval must be at least 1 minute (Notification Info)');
        return false;
      }
      if (!this.model.popupTimeFrame || this.model.popupTimeFrame < 1) {
        this.notify.warning('Popup Time Frame must be at least 1 minute (Notification Info)');
        return false;
      }
      if (!this.model.popupMessage?.trim()) {
        this.notify.warning('Enter Popup Message (Notification Info)');
        return false;
      }
    }
    return true;
  }

  save(): void {
    if (!this.permissions.require('Employee', 'edit')) return;
    if (!this.validate()) return;

    this.model.employeeName = this.model.employeeName.trim();
    this.model.employeeCode = this.model.employeeCode.trim();
    this.model.email = this.model.email.trim();

    // Ensure dates are valid ISO strings for C# DateTime deserialization
    if (!this.model.dob) this.model.dob = '0001-01-01';
    if (!this.model.joiningDate) this.model.joiningDate = '0001-01-01';

    this.isSaving = true;
    this.employeeService.checkDuplicate(this.model.employeeName, this.model.employeeCode, this.model.employeeId).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data === true) {
          this.isSaving = false;
          this.notify.error('Employee Name or Code already exists');
          this.cdr.detectChanges();
          return;
        }
        this.employeeService.update(this.model).pipe(takeUntil(this.destroy$)).subscribe({
          next: res => {
            this.isSaving = false;
            if (res.success) {
              this.notify.success(res.message || 'Updated successfully');
              this.router.navigate(['/app/payroll/employee']);
            } else {
              this.notify.error(res.message || 'Failed to update');
            }
            this.cdr.detectChanges();
          },
          error: (err) => {
            this.isSaving = false;
            this.notify.error('An error occurred while saving. Please try again.');
            this.cdr.detectChanges();
          }
        });
      },
      error: (err) => {
        this.isSaving = false;
        this.notify.error('An error occurred while checking duplicates. Please try again.');
        this.cdr.detectChanges();
      }
    });
  }

  allocateAccrual(): void {
    this.isAllocating = true;
    this.employeeService.allocateAccrual(this.model.employeeId).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.isAllocating = false;
        if (r.success) this.notify.success(r.message || 'Accrual leaves allocated');
        else this.notify.error(r.message || 'Failed to allocate');
        this.cdr.detectChanges();
      },
      error: () => {
        this.isAllocating = false;
        this.notify.error('An error occurred while allocating accrual leaves.');
        this.cdr.detectChanges();
      }
    });
  }

  private emptyModel(): EmployeeModel {
    return {
      employeeId: 0, employeeName: '', employeeCode: '', designationId: 0,
      defaultPackageId: 0, warehouseId: 0, managerId: 0, dob: '',
      maritalStatus: 'Married', employeeCategoryId: 0, employeeShiftId: 0,
      employeeWorkWeekPatternId: 0, employeeDefaultShiftId: 0, departmentId: 0,
      gender: 'Male', qualification: '', address: '', phoneNumber: '',
      mobileNumber: '', email: '', joiningDate: '', salaryType: 'Monthly',
      dailyWage: 0, dailyAttendanceRequired: false,
      enableUserActiveNotification: false, notificationInterval: 0,
      popupTimeFrame: 0, popupMessage: '', isActive: true, narration: ''
    };
  }
}
