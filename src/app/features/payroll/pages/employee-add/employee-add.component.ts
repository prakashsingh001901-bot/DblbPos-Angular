import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink, Router } from '@angular/router';
import { Subject, forkJoin } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  EmployeeService, EmployeeModel, EmployeeLookups, CompanyDefaults,
  DesignationLookup, SalaryPackageLookup, WarehouseLookup, EmployeeLookup,
  CategoryLookup, ShiftLookup, WorkWeekLookup, DepartmentLookup
} from '../../services/employee.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent, SelectOption, ColumnDef } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-employee-add',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './employee-add.component.html',
  styleUrls: ['./employee-add.component.scss']
})
export class EmployeeAddComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoadingPage = true;
  isSaving = false;
  notificationAccordionOpen = false;
  private isPopupMessageEdited = false;
  private popupMessageBackup = '';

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
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadData(): void {
    forkJoin({
      lookups: this.employeeService.getLookups(),
      defaults: this.employeeService.getCompanyDefaults()
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: ({ lookups, defaults }) => {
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
        if (defaults.success && defaults.data) {
          const c = defaults.data as CompanyDefaults;
          this.model.dailyAttendanceRequired = c.enableAttendance;
          this.model.enableUserActiveNotification = c.enableUserActiveNotification;
          this.model.notificationInterval = c.notificationInterval;
          this.model.popupTimeFrame = c.popupTimeFrame;
          this.popupMessageBackup = c.popupMessage;
        }
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoadingPage = false;
        this.cdr.detectChanges();
      }
    });
  }

  onNameChange(): void {
    if (!this.isPopupMessageEdited && this.model.employeeName) {
      this.model.employeeCode = this.model.employeeName.replace(/\s+/g, '').toUpperCase();
    }
    if (!this.isPopupMessageEdited) {
      this.model.popupMessage = 'Dear, ' + (this.model.employeeName || '') + ', ' + this.popupMessageBackup;
    }
  }

  onPopupMessageInput(): void {
    if (this.model.popupMessage && !this.isPopupMessageEdited) {
      this.isPopupMessageEdited = true;
    }
    this.popupMessageBackup = this.model.popupMessage;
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
    if (!this.permissions.require('Employee', 'add')) return;
    if (!this.validate()) return;

    this.model.employeeName = this.model.employeeName.trim();
    this.model.employeeCode = this.model.employeeCode.trim();
    this.model.email = this.model.email.trim();

    // Ensure dates are valid ISO strings for C# DateTime deserialization
    if (!this.model.dob) this.model.dob = '0001-01-01';
    if (!this.model.joiningDate) this.model.joiningDate = '0001-01-01';

    this.isSaving = true;
    this.employeeService.checkDuplicate(this.model.employeeName, this.model.employeeCode).pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        if (r.success && r.data === true) {
          this.isSaving = false;
          this.notify.error('Employee Name or Code already exists');
          this.cdr.detectChanges();
          return;
        }
        this.employeeService.save(this.model).pipe(takeUntil(this.destroy$)).subscribe({
          next: res => {
            this.isSaving = false;
            if (res.success) {
              this.notify.success(res.message || 'Saved successfully');
              this.router.navigate(['/app/payroll/employee']);
            } else {
              this.notify.error(res.message || 'Failed to save');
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
