import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

export interface EmployeeListItem {
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  designationName: string;
  address: string;
  phoneNumber: string;
  email: string;
}

export interface EmployeeModel {
  employeeId: number;
  employeeName: string;
  employeeCode: string;
  designationId: number;
  defaultPackageId: number;
  warehouseId: number;
  managerId: number;
  dob: string;
  maritalStatus: string;
  employeeCategoryId: number;
  employeeShiftId: number;
  employeeWorkWeekPatternId: number;
  employeeDefaultShiftId: number;
  departmentId: number;
  gender: string;
  qualification: string;
  address: string;
  phoneNumber: string;
  mobileNumber: string;
  email: string;
  joiningDate: string;
  salaryType: string;
  dailyWage: number;
  dailyAttendanceRequired: boolean;
  enableUserActiveNotification: boolean;
  notificationInterval: number;
  popupTimeFrame: number;
  popupMessage: string;
  isActive: boolean;
  narration: string;
}

export interface DesignationLookup { designationId: number; designationName: string; }
export interface SalaryPackageLookup { salaryPackageId: number; salaryPackageName: string; }
export interface WarehouseLookup { warehouseId: number; name: string; }
export interface EmployeeLookup { employeeId: number; employeeName: string; }
export interface CategoryLookup { employeeCategoryId: number; name: string; code: string; }
export interface ShiftLookup { workShiftMasterId: number; name: string; }
export interface WorkWeekLookup { id: number; name: string; }
export interface DepartmentLookup { id: number; departmentName: string; }

export interface EmployeeLookups {
  designations: DesignationLookup[];
  packages: SalaryPackageLookup[];
  warehouses: WarehouseLookup[];
  employees: EmployeeLookup[];
  categories: CategoryLookup[];
  shifts: ShiftLookup[];
  workWeeks: WorkWeekLookup[];
  departments: DepartmentLookup[];
}

export interface CompanyDefaults {
  enableAttendance: boolean;
  enableUserActiveNotification: boolean;
  notificationInterval: number;
  popupTimeFrame: number;
  popupMessage: string;
}

@Injectable({ providedIn: 'root' })
export class EmployeeService {
  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<EmployeeListItem[]>('/Employee/list');
  }

  getById(id: number): Observable<any> {
    return this.api.get<EmployeeModel>(`/Employee/${id}`);
  }

  getLookups(): Observable<any> {
    return this.api.get<EmployeeLookups>('/Employee/lookups');
  }

  getCompanyDefaults(): Observable<any> {
    return this.api.get<CompanyDefaults>('/Employee/company-defaults');
  }

  checkDuplicate(name: string, code: string, employeeId: number = 0): Observable<any> {
    return this.api.post<boolean>('/Employee/check-duplicate', { name, code, employeeId });
  }

  save(model: EmployeeModel): Observable<any> {
    return this.api.post<any>('/Employee', model);
  }

  update(model: EmployeeModel): Observable<any> {
    return this.api.put<any>('/Employee', model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`/Employee/${id}`);
  }

  allocateAccrual(employeeId: number): Observable<any> {
    return this.api.post<any>(`/Employee/allocate-accrual/${employeeId}`, {});
  }
}
