import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { ApiResponse } from '@core/models/auth.models';
import { Company, Warehouse, CustomerSupplier, AccountGroup, Tax, Currency, FinancialYear, InvoiceSetting, CommonMaster } from '@core/models/master.models';

@Injectable({
  providedIn: 'root'
})
export class MasterDataService {
  private readonly endpoint = '/masterdata';

  constructor(private apiService: ApiService) {}

  /**
   * Get all companies
   */
  getCompanies(): Observable<ApiResponse<Company[]>> {
    return this.apiService.get<Company[]>(`${this.endpoint}/companies/list`);
  }

  /**
   * Get current company
   */
  getCurrentCompany(): Observable<ApiResponse<Company>> {
    return this.apiService.get<Company>(`${this.endpoint}/companies/current`);
  }

  /**
   * Get all warehouses
   */
  getWarehouses(): Observable<ApiResponse<Warehouse[]>> {
    return this.apiService.get<Warehouse[]>(`${this.endpoint}/warehouses/list`);
  }

  /**
   * Get warehouse by ID
   */
  getWarehouse(id: number): Observable<ApiResponse<Warehouse>> {
    return this.apiService.get<Warehouse>(`${this.endpoint}/warehouses/${id}`);
  }

  /**
   * Get all customers and suppliers
   */
  getCustomersSuppliers(type?: string): Observable<ApiResponse<CustomerSupplier[]>> {
    const params = type ? { type } : undefined;
    return this.apiService.get<CustomerSupplier[]>(`${this.endpoint}/customers-suppliers/list`, params);
  }

  /**
   * Get customers only
   */
  getCustomers(): Observable<ApiResponse<CustomerSupplier[]>> {
    return this.getCustomersSuppliers('Customer');
  }

  /**
   * Get suppliers only
   */
  getSuppliers(): Observable<ApiResponse<CustomerSupplier[]>> {
    return this.getCustomersSuppliers('Supplier');
  }

  /**
   * Get customer/supplier by ID
   */
  getCustomerSupplier(id: number): Observable<ApiResponse<CustomerSupplier>> {
    return this.apiService.get<CustomerSupplier>(`${this.endpoint}/customers-suppliers/${id}`);
  }

  /**
   * Get all account groups
   */
  getAccountGroups(): Observable<ApiResponse<AccountGroup[]>> {
    return this.apiService.get<AccountGroup[]>(`${this.endpoint}/account-groups/list`);
  }

  /**
   * Get all taxes
   */
  getTaxes(): Observable<ApiResponse<Tax[]>> {
    return this.apiService.get<Tax[]>(`${this.endpoint}/taxes/list`);
  }

  /**
   * Get tax by ID
   */
  getTax(id: number): Observable<ApiResponse<Tax>> {
    return this.apiService.get<Tax>(`${this.endpoint}/taxes/${id}`);
  }

  /**
   * Get all currencies
   */
  getCurrencies(): Observable<ApiResponse<Currency[]>> {
    return this.apiService.get<Currency[]>(`${this.endpoint}/currencies/list`);
  }

  /**
   * Get all financial years
   */
  getFinancialYears(): Observable<ApiResponse<FinancialYear[]>> {
    return this.apiService.get<FinancialYear[]>(`${this.endpoint}/financial-years/list`);
  }

  /**
   * Get invoice settings
   */
  getInvoiceSettings(): Observable<ApiResponse<InvoiceSetting[]>> {
    return this.apiService.get<InvoiceSetting[]>(`${this.endpoint}/invoice-settings/list`);
  }

  /**
   * Get common master data by type
   */
  getCommonMaster(type?: string): Observable<ApiResponse<CommonMaster[]>> {
    const params = type ? { type } : undefined;
    return this.apiService.get<CommonMaster[]>(`${this.endpoint}/common-master/list`, params);
  }
}
