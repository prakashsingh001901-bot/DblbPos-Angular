import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import {
  SupplierListItem, SupplierForm, SupplierAddress, SupplierContract,
  SupplierFormLookups
} from '@core/models/supplier.models';

/**
 * Supplier Service — matches Blazor ICustomerSupplier for Supplier type.
 * All endpoints map to SupplierController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class SupplierService {
  private readonly base = '/Supplier';

  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<SupplierListItem[]>(`${this.base}/list`);
  }

  getById(id: number): Observable<any> {
    return this.api.get<SupplierForm>(`${this.base}/${id}`);
  }

  getSerialNo(): Observable<any> {
    return this.api.get<string>(`${this.base}/serial-no`);
  }

  getFormLookups(): Observable<any> {
    return this.api.get<SupplierFormLookups>(`${this.base}/form-lookups`);
  }

  save(model: SupplierForm): Observable<any> {
    return this.api.post<any>(`${this.base}`, model);
  }

  update(model: SupplierForm): Observable<any> {
    return this.api.put<any>(`${this.base}`, model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }

  getAddresses(id: number): Observable<any> {
    return this.api.get<SupplierAddress[]>(`${this.base}/${id}/addresses`);
  }

  saveAddresses(id: number, addresses: SupplierAddress[], isUpdate: boolean): Observable<any> {
    return this.api.post<any>(`${this.base}/${id}/addresses`, { addresses, isUpdate });
  }

  /** Save single address — matches Blazor SaveSingleCustomerAddress (Edit mode) */
  saveSingleAddress(supplierId: number, address: SupplierAddress): Observable<any> {
    return this.api.post<any>(`${this.base}/${supplierId}/address`, address);
  }

  /** Delete single address — matches Blazor DeleteSingleCustomerAddress (Edit mode) */
  deleteSingleAddress(addressId: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/address/${addressId}`);
  }

  getContracts(id: number): Observable<any> {
    return this.api.get<SupplierContract[]>(`${this.base}/${id}/contracts`);
  }

  saveContracts(id: number, contracts: SupplierContract[]): Observable<any> {
    return this.api.post<any>(`${this.base}/${id}/contracts`, { contracts });
  }

  /** Save single contract — matches Blazor SaveSingleContract (Edit mode) */
  saveSingleContract(supplierId: number, contract: SupplierContract): Observable<any> {
    return this.api.post<any>(`${this.base}/${supplierId}/contract`, contract);
  }

  /** Delete single contract — matches Blazor DeleteSingleContract (Edit mode) */
  deleteSingleContract(contractId: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/contract/${contractId}`);
  }

  // ── ASN Status — matches Blazor SupplierASNStatusList.razor ──

  getAsnStatusList(ledgerId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${ledgerId}/asn-status`);
  }

  saveAsnStatusList(ledgerId: number, statuses: any[]): Observable<any> {
    return this.api.post<any>(`${this.base}/${ledgerId}/asn-status`, statuses);
  }

  toggleAsnStatusActive(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/asn-status/toggle-active`, model);
  }

  // ── Attributes — Vendor process, warehouseId = 0 ──

  /** Get attribute mappings for a supplier — tries saved first, then process defaults */
  getAttributeMappings(supplierId: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${supplierId}/attribute-mappings`);
  }

  /** Save attribute details for a supplier */
  saveAttributeDetails(supplierId: number, payload: any): Observable<any> {
    return this.api.post<any>(`${this.base}/${supplierId}/save-attribute-details`, payload);
  }
}
