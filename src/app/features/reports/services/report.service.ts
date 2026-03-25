import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

@Injectable({ providedIn: 'root' })
export class ReportService {
  private base = '/Report';

  constructor(private api: ApiService) {}

  // ── Lookups ──
  getCompanyInfo(): Observable<any> {
    return this.api.get(`${this.base}/lookups/company`);
  }
  getLedgers(): Observable<any> {
    return this.api.get(`${this.base}/lookups/ledgers`);
  }
  getLedgersByGroup(accountGroupId: number): Observable<any> {
    return this.api.get(`${this.base}/lookups/ledgers-by-group/${accountGroupId}`);
  }
  getVoucherTypes(): Observable<any> {
    return this.api.get(`${this.base}/lookups/voucher-types`);
  }
  getProducts(): Observable<any> {
    return this.api.get(`${this.base}/lookups/products`);
  }
  getCategories(): Observable<any> {
    return this.api.get(`${this.base}/lookups/categories`);
  }
  getEmployees(): Observable<any> {
    return this.api.get(`${this.base}/lookups/employees`);
  }
  getSalaryMonths(): Observable<any> {
    return this.api.get(`${this.base}/lookups/salary-months`);
  }
  getAccountGroups(): Observable<any> {
    return this.api.get(`${this.base}/lookups/account-groups`);
  }

  // ── Accounting Reports ──
  getDayBook(fromDate: string, toDate: string, voucherTypeId = 0, ledgerId = 0, isDetails = false): Observable<any> {
    return this.api.get(`${this.base}/day-book?fromDate=${fromDate}&toDate=${toDate}&voucherTypeId=${voucherTypeId}&ledgerId=${ledgerId}&isDetails=${isDetails}`);
  }
  getCashBook(fromDate: string, toDate: string, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/cash-book?fromDate=${fromDate}&toDate=${toDate}&ledgerId=${ledgerId}`);
  }
  getBankBook(fromDate: string, toDate: string, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/bank-book?fromDate=${fromDate}&toDate=${toDate}&ledgerId=${ledgerId}`);
  }
  getTrialBalance(fromDate: string, toDate: string): Observable<any> {
    return this.api.get(`${this.base}/trial-balance?fromDate=${fromDate}&toDate=${toDate}`);
  }
  getLedgerReport(fromDate: string, toDate: string, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/ledger?fromDate=${fromDate}&toDate=${toDate}&ledgerId=${ledgerId}`);
  }
  getBalanceSheet(fromDate: string, toDate: string): Observable<any> {
    return this.api.get(`${this.base}/balance-sheet?fromDate=${fromDate}&toDate=${toDate}`);
  }
  getProfitLoss(fromDate: string, toDate: string): Observable<any> {
    return this.api.get(`${this.base}/profit-loss?fromDate=${fromDate}&toDate=${toDate}`);
  }
  getLedgerStatement(fromDate: string, toDate: string, accountGroupId = 0, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/ledger-statement?fromDate=${fromDate}&toDate=${toDate}&accountGroupId=${accountGroupId}&ledgerId=${ledgerId}`);
  }
  getLedgerAging(toDate: string, agingInterval = 30, numberOfBuckets = 4, ledgerId = 0, accountGroupId = 0): Observable<any> {
    return this.api.get(`${this.base}/ledger-aging?toDate=${toDate}&agingInterval=${agingInterval}&numberOfBuckets=${numberOfBuckets}&ledgerId=${ledgerId}&accountGroupId=${accountGroupId}`);
  }

  // ── Purchase Reports ──
  getPurchaseBySupplier(fromDate: string, toDate: string, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/purchase-supplier?fromDate=${fromDate}&toDate=${toDate}&ledgerId=${ledgerId}`);
  }
  getPurchaseByItem(fromDate: string, toDate: string, productId = 0, warehouseId = 0): Observable<any> {
    return this.api.get(`${this.base}/purchase-item?fromDate=${fromDate}&toDate=${toDate}&productId=${productId}&warehouseId=${warehouseId}`);
  }

  // ── Sales Reports ──
  getSalesByCustomer(fromDate: string, toDate: string, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/sales-customer?fromDate=${fromDate}&toDate=${toDate}&ledgerId=${ledgerId}`);
  }
  getSalesByItem(fromDate: string, toDate: string, productId = 0, warehouseId = 0): Observable<any> {
    return this.api.get(`${this.base}/sales-item?fromDate=${fromDate}&toDate=${toDate}&productId=${productId}&warehouseId=${warehouseId}`);
  }

  // ── Inventory Reports ──
  getStockReport(groupId = 0, productId = 0): Observable<any> {
    return this.api.get(`${this.base}/stock?groupId=${groupId}&productId=${productId}`);
  }
  getStockDetails(fromDate: string, toDate: string, productId = 0, warehouseId = 0, categoryId = 0, brandId = 0): Observable<any> {
    return this.api.get(`${this.base}/stock-details?fromDate=${fromDate}&toDate=${toDate}&productId=${productId}&warehouseId=${warehouseId}&categoryId=${categoryId}&brandId=${brandId}`);
  }
  getInventoryLedger(fromDate: string, toDate: string, productId = 0, warehouseId = 0, categoryId = 0, brandId = 0): Observable<any> {
    return this.api.get(`${this.base}/inventory-ledger?fromDate=${fromDate}&toDate=${toDate}&productId=${productId}&warehouseId=${warehouseId}&categoryId=${categoryId}&brandId=${brandId}`);
  }
  getStockAging(toDate: string, productId = 0, warehouseId = 0, agingPeriodType = 'Days', agingInterval = 30, categoryId = 0, brandId = 0): Observable<any> {
    return this.api.get(`${this.base}/stock-aging?toDate=${toDate}&productId=${productId}&warehouseId=${warehouseId}&agingPeriodType=${agingPeriodType}&agingInterval=${agingInterval}&categoryId=${categoryId}&brandId=${brandId}`);
  }
  getStockOperation(fromDate: string, toDate: string, productId = 0, warehouseId = 0, categoryId = 0, brandId = 0): Observable<any> {
    return this.api.get(`${this.base}/stock-operation?fromDate=${fromDate}&toDate=${toDate}&productId=${productId}&warehouseId=${warehouseId}&categoryId=${categoryId}&brandId=${brandId}`);
  }
  getStockOperationBarcode(fromDate: string, toDate: string, productId = 0, warehouseId = 0, groupId = 0, brandId = 0): Observable<any> {
    return this.api.get(`${this.base}/stock-operation-barcode?fromDate=${fromDate}&toDate=${toDate}&productId=${productId}&warehouseId=${warehouseId}&groupId=${groupId}&brandId=${brandId}`);
  }
  getTopProfitSKUs(fromDate: string, toDate: string, productId = 0, warehouseId = 0, groupId = 0, brandId = 0): Observable<any> {
    return this.api.get(`${this.base}/top-profit-sku?fromDate=${fromDate}&toDate=${toDate}&productId=${productId}&warehouseId=${warehouseId}&groupId=${groupId}&brandId=${brandId}`);
  }

  // ── Receivable Reports ──
  getCustomerReceivable(fromDate: string, toDate: string, accountGroupId = 0, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/customer-receivable?fromDate=${fromDate}&toDate=${toDate}&accountGroupId=${accountGroupId}&ledgerId=${ledgerId}`);
  }
  getCustomerAging(toDate: string, agingInterval = 30, numberOfBuckets = 4, ledgerId = 0, accountGroupId = 26): Observable<any> {
    return this.api.get(`${this.base}/customer-aging?toDate=${toDate}&agingInterval=${agingInterval}&numberOfBuckets=${numberOfBuckets}&ledgerId=${ledgerId}&accountGroupId=${accountGroupId}`);
  }
  getCustomerStatement(fromDate: string, toDate: string, accountGroupId = 26, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/customer-statement?fromDate=${fromDate}&toDate=${toDate}&accountGroupId=${accountGroupId}&ledgerId=${ledgerId}`);
  }

  // ── Payable Reports ──
  getSupplierPayable(fromDate: string, toDate: string, accountGroupId = 0, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/supplier-payable?fromDate=${fromDate}&toDate=${toDate}&accountGroupId=${accountGroupId}&ledgerId=${ledgerId}`);
  }
  getVendorAging(toDate: string, agingInterval = 30, numberOfBuckets = 4, ledgerId = 0, accountGroupId = 22): Observable<any> {
    return this.api.get(`${this.base}/vendor-aging?toDate=${toDate}&agingInterval=${agingInterval}&numberOfBuckets=${numberOfBuckets}&ledgerId=${ledgerId}&accountGroupId=${accountGroupId}`);
  }
  getVendorStatement(fromDate: string, toDate: string, accountGroupId = 22, ledgerId = 0): Observable<any> {
    return this.api.get(`${this.base}/vendor-statement?fromDate=${fromDate}&toDate=${toDate}&accountGroupId=${accountGroupId}&ledgerId=${ledgerId}`);
  }

  // ── Payroll Reports ──
  getMonthlySalary(fromDate: string, toDate: string, employeeId = 0, month = ''): Observable<any> {
    return this.api.get(`${this.base}/monthly-salary?fromDate=${fromDate}&toDate=${toDate}&employeeId=${employeeId}&month=${encodeURIComponent(month)}`);
  }
  getAdvancePayment(fromDate: string, toDate: string, employeeId = 0, month = ''): Observable<any> {
    return this.api.get(`${this.base}/advance-payment?fromDate=${fromDate}&toDate=${toDate}&employeeId=${employeeId}&month=${encodeURIComponent(month)}`);
  }
  getBonusDeduction(fromDate: string, toDate: string, employeeId = 0, month = ''): Observable<any> {
    return this.api.get(`${this.base}/bonus-deduction?fromDate=${fromDate}&toDate=${toDate}&employeeId=${employeeId}&month=${encodeURIComponent(month)}`);
  }
}
