import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';
import { ApiResponse, PaginatedResponse } from '@core/models/auth.models';
import { SalesMaster, SalesMasterView, SalesDetails, ProductView, SalesPaymentDetails } from '@core/models/sales.models';

@Injectable({
  providedIn: 'root'
})
export class SalesInvoiceService {
  private readonly endpoint = '/salesinvoice';

  constructor(private apiService: ApiService) {}

  /**
   * Get all sales invoices
   */
  getAll(): Observable<ApiResponse<SalesMasterView[]>> {
    return this.apiService.get<SalesMasterView[]>(`${this.endpoint}/list`);
  }

  /**
   * Get paginated sales invoices
   */
  getPaginated(pageNumber: number, pageSize: number, filters?: any): Observable<PaginatedResponse<SalesMasterView>> {
    return this.apiService.getPaginated<SalesMasterView>(`${this.endpoint}/list`, pageNumber, pageSize, filters);
  }

  /**
   * Get sales invoice by ID
   */
  getById(id: number): Observable<ApiResponse<SalesMaster>> {
    return this.apiService.get<SalesMaster>(`${this.endpoint}/${id}`);
  }

  /**
   * Get sales invoice with details
   */
  getDetails(id: number): Observable<ApiResponse<any>> {
    return this.apiService.get<any>(`${this.endpoint}/${id}/details`);
  }

  /**
   * Get sales invoice master view
   */
  getMasterView(id: number): Observable<ApiResponse<SalesMasterView>> {
    return this.apiService.get<SalesMasterView>(`${this.endpoint}/${id}/master`);
  }

  /**
   * Get sales invoice line items
   */
  getLineItems(id: number): Observable<ApiResponse<ProductView[]>> {
    return this.apiService.get<ProductView[]>(`${this.endpoint}/${id}/items`);
  }

  /**
   * Get sales invoice attributes
   */
  getAttributes(id: number, applicableFor: string): Observable<ApiResponse<any>> {
    return this.apiService.get<any>(`${this.endpoint}/${id}/attributes`, { applicableFor });
  }

  /**
   * Get payment allocations
   */
  getPaymentAllocations(id: number): Observable<ApiResponse<SalesPaymentDetails[]>> {
    return this.apiService.get<SalesPaymentDetails[]>(`${this.endpoint}/${id}/payments`);
  }

  /**
   * Get payment allocations by customer
   */
  getPaymentAllocationsByCustomer(ledgerId: number, warehouseId?: number): Observable<ApiResponse<SalesMasterView[]>> {
    const params = warehouseId ? { ledgerId, warehouseId } : { ledgerId };
    return this.apiService.get<SalesMasterView[]>(`${this.endpoint}/allocations/customer`, params);
  }

  /**
   * Create sales invoice
   */
  create(data: SalesMaster): Observable<ApiResponse<number>> {
    return this.apiService.post<number>(`${this.endpoint}`, data);
  }

  /**
   * Create with cash payment
   */
  createWithCashPayment(data: SalesMaster): Observable<ApiResponse<number>> {
    return this.apiService.post<number>(`${this.endpoint}/cash`, data);
  }

  /**
   * Update sales invoice
   */
  update(id: number, data: SalesMaster): Observable<ApiResponse<any>> {
    return this.apiService.put<any>(`${this.endpoint}/${id}`, data);
  }

  /**
   * Update sales invoice only
   */
  updateSalesInvoiceOnly(id: number, data: SalesMaster): Observable<ApiResponse<any>> {
    return this.apiService.put<any>(`${this.endpoint}/${id}/invoiceonly`, data);
  }

  /**
   * Approve sales invoice
   */
  approve(id: number, data: SalesMaster): Observable<ApiResponse<any>> {
    return this.apiService.post<any>(`${this.endpoint}/${id}/approve`, data);
  }

  /**
   * Approve sales invoice only
   */
  approveSalesInvoiceOnly(id: number, data: SalesMaster): Observable<ApiResponse<any>> {
    return this.apiService.post<any>(`${this.endpoint}/${id}/approve/invoiceonly`, data);
  }

  /**
   * Delete sales invoice
   */
  delete(id: number): Observable<ApiResponse<any>> {
    return this.apiService.delete<any>(`${this.endpoint}/${id}`);
  }

  /**
   * Get next serial number
   */
  getNextSerialNo(): Observable<ApiResponse<string>> {
    return this.apiService.get<string>(`${this.endpoint}/serial/next`);
  }

  /**
   * Check name exists
   */
  checkName(name: string): Observable<ApiResponse<boolean>> {
    return this.apiService.get<boolean>(`${this.endpoint}/check/name`, { name });
  }

  /**
   * Check name exists and get ID
   */
  checkNameId(name: string): Observable<ApiResponse<number>> {
    return this.apiService.get<number>(`${this.endpoint}/check/nameid`, { name });
  }

  /**
   * Search sales invoices
   */
  search(financialYearId: number): Observable<ApiResponse<SalesMasterView[]>> {
    return this.apiService.get<SalesMasterView[]>(`${this.endpoint}/search`, { financialYearId });
  }

  /**
   * Advanced search
   */
  advancedSearch(searchModel: any): Observable<ApiResponse<SalesMasterView[]>> {
    return this.apiService.post<SalesMasterView[]>(`${this.endpoint}/search/advanced`, searchModel);
  }

  /**
   * Update status
   */
  updateStatus(id: number, status: string): Observable<ApiResponse<any>> {
    return this.apiService.put<any>(`${this.endpoint}/${id}/status`, { status });
  }

  /**
   * Check order qty remaining
   */
  checkOrderQtyRemain(id: number): Observable<ApiResponse<boolean>> {
    return this.apiService.get<boolean>(`${this.endpoint}/${id}/order/qty`);
  }

  /**
   * Get already saved invoice details
   */
  getAlreadySavedDetails(salesOrderId: number): Observable<ApiResponse<ProductView[]>> {
    return this.apiService.get<ProductView[]>(`${this.endpoint}/${salesOrderId}/saved/details`);
  }

  /**
   * Count sales by date
   */
  countByDate(toDate: Date): Observable<ApiResponse<number>> {
    return this.apiService.get<number>(`${this.endpoint}/count`, { toDate: toDate.toISOString() });
  }

  /**
   * Get all by type
   */
  getAllByType(type: string): Observable<ApiResponse<SalesMasterView[]>> {
    return this.apiService.get<SalesMasterView[]>(`${this.endpoint}/type/${type}`);
  }

  /**
   * Get TCS received status
   */
  isTcsReceivedAlready(id: number): Observable<ApiResponse<boolean>> {
    return this.apiService.get<boolean>(`${this.endpoint}/${id}/tcs/received`);
  }

  /**
   * Get receipt master by ID
   */
  getReceiptMaster(id: number): Observable<ApiResponse<any>> {
    return this.apiService.get<any>(`${this.endpoint}/${id}/receipt`);
  }
}
