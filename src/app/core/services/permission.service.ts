import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';
import { catchError, retry, timeout } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { NotificationService } from './notification.service';
import { PrivilegeItem, PrivilegeGroup, ApiResponse } from '../models/auth.models';

export type PermissionAction = 'show' | 'add' | 'edit' | 'delete';

/**
 * localStorage keys for cached permissions.
 * Uses localStorage (not sessionStorage) so permissions survive browser close/reopen
 * while the user's auth token is still valid — avoids unnecessary DB hits.
 */
const PERM_CACHE_KEY = 'dblb_permissions';
const PERM_USER_KEY = 'dblb_permissions_user';

/**
 * Centralized route → Privilege FormName mapping.
 * Key  = Angular child route path (under /app)
 * Value = 'FormName' (defaults to Show) or 'FormName:action'
 *
 * This replaces Blazor's per-page CheckPermission with hardcoded FormName strings.
 * Correct FormNames sourced from GET /api/Privilege/menu (matching the sidebar).
 */
export const ROUTE_PERMISSIONS: Record<string, string> = {
  // ── Indent Module ──
  'indent-list':                       'Indent',
  'indent/add':                        'Indent:add',
  'indent/view/:id':                   'Indent',
  'indent/edit/:id':                   'Indent:edit',
  'indent-category-approval':         'Indent Category Approval',

  // ── Vendor Portal ──
  'vendor/procurement-details':        'Procurement Details',
  'vendor/purchase/quotation':         'Purchase Quotation ASN',
  'vendor/purchase/quotation/add':     'Purchase Quotation ASN:add',
  'vendor/purchase/quotation/view/:id':'Purchase Quotation ASN',
  'vendor/purchase/quotation/edit/:id':'Purchase Quotation ASN:edit',
  'purchase-asn/order':                'Purchase Order ASN',
  'purchase-asn/order/view/:id':       'Purchase Order ASN',

  // ── Product Module ──
  'product':                           'Product',
  'product/add':                       'Product:add',
  'product/edit/:id':                  'Product:edit',
  'category':                          'Category',
  'brand':                             'Brand',
  'unit':                              'Unit',
  'ProductUnitOfMeasure':              'ProductUnitOfMeasure',
  'batch':                             'Batch',
  'ImportProductImages':               'Import Products Image',
  'product-import':                    'Import Product',
  'ImportBarcode':                     'Import Barcode',
  'ProductOptionMapping':              'Product Option Mapping',
  'user-category-bin-mapping':         'User Category Bin Mapping',

  // ── Purchase Module ──
  'purchase/quotation':                'Purchase Quotation',
  'purchase/quotation/add':            'Purchase Quotation:add',
  'purchase/quotation/view/:id':       'Purchase Quotation',
  'purchase/quotation/edit/:id':       'Purchase Quotation:edit',
  'purchase/quotation/order/:id':      'Purchase Order:add',
  'purchase/order':                    'Purchase Order',
  'purchase/order/add':                'Purchase Order:add',
  'purchase/order/view/:id':           'Purchase Order',
  'purchase/order/edit/:id':           'Purchase Order:edit',
  'purchase/invoice':                  'Purchase Invoice',
  'purchase/invoice/add':              'Purchase Invoice:add',
  'purchase/invoice/view/:id':         'Purchase Invoice',
  'purchase/invoice/edit/:id':         'Purchase Invoice:edit',
  'purchase/invoice/:id':              'Purchase Invoice:add',
  'purchase/return':                   'Purchase Return',
  'purchase/return/add':               'Purchase Return:add',
  'purchase/return/view/:id':          'Purchase Return',
  'purchase/return/edit/:id':          'Purchase Return:edit',
  'purchase/return/:id':               'Purchase Return:add',

  // ── Supplier Payments ──
  'purchases/payments-made':           'Supplier Payment',
  'purchases/payments-made/add':       'Supplier Payment:add',
  'purchases/payments-made/view/:id':  'Supplier Payment',
  'purchases/payments-made/:id':       'Supplier Payment:add',
  'purchases/advance-payments-made':           'Supplier Advance Payment',
  'purchases/advance-payments-made/add':       'Supplier Advance Payment:add',
  'purchases/advance-payments-made/view/:id':  'Supplier Advance Payment',
  'purchases/advance-payments-allocation/:id': 'Supplier Advance Payment:edit',

  // ── Purchase ASN (Vendor Portal) ──
  'purchase/asn':                      'Purchase ASN',
  'purchase/asn/add':                  'Purchase ASN:add',
  'purchase/asn/edit/:id':             'Purchase ASN:edit',
  'purchase/asn/view/:id':             'Purchase ASN',
  'purchase-asn/history':              'Purchase ASN History',

  // ── Supplier / ASN ──
  'supplier':                          'Supplier',
  'supplier/add':                      'Supplier:add',
  'supplier/edit/:id':                 'Supplier:edit',
  'supplier-asn-status':               'Purchase Status ASN',

  // ── Sales Module ──
  'sales/invoice':                     'Sales Invoice',
  'sales/payments-received':           'Customer Payment',
  'customer':                          'Customer',

  // ── Stock Management ──
  'stock-adjustment':                  'Stock Adjustment',
  'stock-adjustment/add':              'Stock Adjustment:add',
  'stock-adjustment/view/:id':         'Stock Adjustment',

  // ── Warehouse Configuration ──
  'warehouse':                         'Warehouse',
  'ProductWarehouseMapping':           'Product Warehouse Mapping',
  'zonemaster/manage':                 'Zone',
  'bin-manage':                        'Bin',
  'bintype/manage':                    'Bin Type',
  'devicemaster/manage':               'Device',
  'Account/Manage/UserWarehouseMapping': 'User Warehouse Mapping',
  'userzonemapping/manage':            'User Zone Mapping',

  // ── Warehouse Operations ──
  'gateentry/manage':                  'InboundGateEntry',
  'postedgateentry/manage':            'InboundGateEntry',
  'qualitycheck/manage':               'InboundQualityCheck',
  'postedqualitycheck/manage':         'PostedQualityCheck',
  'ReceiptGRN/manage':                 'Warehouse Receipt',

  // ── Resource ──
  'shift/manage':                      'Shift Master',
  'resourcetype/manage':               'Resource Type',
  'tasktype/manage':                   'Task Type',

  // ── Payroll ──
  'payroll/designation':               'Designation',
  'payroll/payhead':                   'Pay Head',

  // ── Settings ──
  'company':                           'Company',
  'UserCompanyMapping':                'User Company Mapping',
  'currency':                          'Currency',
  'financial-year':                    'Financial Year',
  'invoice-setting':                   'Invoice Setting',
  'PaymentMethods':                    'Payment Methods',
  'RegionMaster':                      'Region Master',
  'CountryMaster':                     'Country Master',
  'StateMaster':                       'State Master',
  'TaxArea':                           'TaxArea Master',
  'CommonMaster':                      'Common Master',
  'tax':                               'Tax',
  'TaxCalculateMaster':                'TaxCalculate Master',
  'MembershipPage':                    'Membership Details',
  'ExpenseMasterList':                 'ExpenseMaster Details',
  'SalePurchPersonMaster':             'SalePurch Person Master',
  'TDSTCSMaster':                      'TDS/TCS Master',

  // ── Manage Attributes ──
  'AttributeMaster':                   'Attribute Master',
  'AttributeValues':                   'Attribute Values',
  'AttributeCategoryList':             'Attribute Category',
  'AttributeProccessMapping':          'Process Attribute Mapping',

  // ── My Account ──
  'user':                              'User',

  // ── Reports ──
  'reports':                           'Reports',
  'report/day-book':                   'Reports',
  'report/cash-book':                  'Reports',
  'report/bank-book':                  'Reports',
  'report/trial-balance':              'Reports',
  'report/ledger':                     'Reports',
  'report/balance-sheet':              'Reports',
  'report/profit-loss':                'Reports',
  'report/ledger-statement':           'Reports',
  'report/ledger-aging':               'Reports',
  'report/purchase-supplier':          'Reports',
  'report/purchase-item':              'Reports',
  'report/sales-customer':             'Reports',
  'report/sales-item':                 'Reports',
  'report/stock':                      'Reports',
  'report/stock-details':              'Reports',
  'report/inventory-ledger':           'Reports',
  'report/stock-aging':                'Reports',
  'report/stock-operation':            'Reports',
  'report/stock-operation-barcode':    'Reports',
  'report/top-profit-sku':             'Reports',
  'report/customer-receivable':        'Reports',
  'report/customer-aging':             'Reports',
  'report/customer-statement':         'Reports',
  'report/supplier-payable':           'Reports',
  'report/vendor-aging':               'Reports',
  'report/vendor-statement':           'Reports',
  'report/monthly-salary':             'Reports',
  'report/advance-payment':            'Reports',
  'report/bonus-deduction':            'Reports',

  // ── Dynamic Reports ──
  'dynamic-reports':                   'Reports',
  'dynamic-reports/view':              'Reports',

  // ── Vendor Management ──
  'vendor-management/flows':           'Workflow Flows',
  'vendor-management/invites':         'Vendor Invite',
  'vendor-management/status':          'Vendor Invite Status',
};

/**
 * Centralized permission service — replaces Blazor's per-page CheckPermission pattern.
 *
 * Lifecycle:
 *   1. On login  → loadPermissions() fetches from DB API, caches in memory + localStorage
 *   2. On reload / browser reopen (user still logged in) → restores from localStorage instantly, NO DB hit
 *   3. On logout → clear() wipes memory + localStorage
 *   4. On company change → refresh() re-fetches from DB API, updates localStorage
 *   5. Different user login → stored user tag mismatches → old cache discarded, fresh DB fetch
 *
 * Usage in components:
 *   constructor(public permissions: PermissionService) {}
 *
 *   // Hide a button:    *ngIf="permissions.canAdd('Product')"
 *   // Guard an action:  if (!this.permissions.require('Product', 'delete')) return;
 */
@Injectable({ providedIn: 'root' })
export class PermissionService {
  private readonly API = `${environment.apiUrl}/${environment.apiVersion}/Privilege`;

  private cache = new Map<string, PrivilegeItem>();
  private loaded = false;
  private loadingPromise: Promise<void> | null = null;

  constructor(
    private http: HttpClient,
    private notify: NotificationService
  ) {
    // Restore from localStorage immediately so permissions are available
    // before any async API call completes (prevents race-condition "Access Denied").
    // If the stored user doesn't match the current logged-in user, skip restore
    // so that loadPermissions() fetches fresh from DB.
    this.restoreFromStorage();
  }

  /**
   * Load & cache all permissions. Safe to call multiple times — only
   * fetches from DB once per session. Returns a promise so the route guard can await it.
   * On failure, falls back to localStorage cache if available.
   */
  loadPermissions(): Promise<void> {
    if (this.loaded) return Promise.resolve();
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = new Promise<void>((resolve) => {
      this.http.get<ApiResponse<PrivilegeGroup[]>>(`${this.API}/user-permissions`).pipe(
        timeout(environment.timeout || 30000),
        retry(1),
        catchError(() => of({ success: false, data: [] } as any))
      ).subscribe(res => {
        if (res.success && res.data) {
          this.cache.clear();
          for (const group of res.data) {
            for (const item of group.items) {
              this.cache.set(item.formName.toLowerCase(), item);
            }
          }
          this.loaded = true;
          this.saveToStorage();
        } else if (this.cache.size > 0) {
          // API failed but we have localStorage cache — use it
          this.loaded = true;
        }
        // If both API and cache are empty, loaded stays false so next navigation retries
        this.loadingPromise = null;
        resolve();
      });
    });

    return this.loadingPromise;
  }

  /** Clear cached permissions (called on logout). Wipes memory + localStorage. */
  clear(): void {
    this.cache.clear();
    this.loaded = false;
    this.loadingPromise = null;
    try {
      localStorage.removeItem(PERM_CACHE_KEY);
      localStorage.removeItem(PERM_USER_KEY);
    } catch { /* ignore */ }
  }

  /** Force refresh permissions from DB API (called after company change). */
  async refresh(): Promise<void> {
    this.loaded = false;
    this.loadingPromise = null;
    await this.loadPermissions();
  }

  /**
   * Restore permissions from localStorage (synchronous).
   * Only restores if the stored user matches the currently logged-in user
   * (prevents cross-user contamination when different users log in on same browser).
   * Uses localStorage so permissions survive browser close/reopen.
   */
  private restoreFromStorage(): void {
    try {
      const currentUser = this.getCurrentUserEmail();
      if (!currentUser) return; // No user logged in — nothing to restore

      const storedUser = localStorage.getItem(PERM_USER_KEY);
      if (storedUser !== currentUser) {
        // Different user or no stored user — discard stale data
        localStorage.removeItem(PERM_CACHE_KEY);
        localStorage.removeItem(PERM_USER_KEY);
        return;
      }

      const raw = localStorage.getItem(PERM_CACHE_KEY);
      if (!raw) return;
      const items: PrivilegeItem[] = JSON.parse(raw);
      if (!Array.isArray(items) || items.length === 0) return;
      this.cache.clear();
      for (const item of items) {
        this.cache.set(item.formName.toLowerCase(), item);
      }
      this.loaded = true;
    } catch {
      // Corrupt data — ignore, will be fetched from API
    }
  }

  /** Persist current permissions + user tag to localStorage. */
  private saveToStorage(): void {
    try {
      const items = Array.from(this.cache.values());
      localStorage.setItem(PERM_CACHE_KEY, JSON.stringify(items));
      const currentUser = this.getCurrentUserEmail();
      if (currentUser) {
        localStorage.setItem(PERM_USER_KEY, currentUser);
      }
    } catch {
      // Storage full or unavailable — ignore
    }
  }

  /** Get the current logged-in user's email from localStorage (same source as AuthService). */
  private getCurrentUserEmail(): string | null {
    try {
      const userStr = localStorage.getItem('user');
      if (!userStr) return null;
      const user = JSON.parse(userStr);
      return user?.email || null;
    } catch {
      return null;
    }
  }

  /**
   * Check if user has a specific permission.
   * Items present in the cache have ShowAction=true (server filters this).
   */
  can(formName: string, action: PermissionAction = 'show'): boolean {
    const item = this.cache.get(formName.toLowerCase());
    if (!item) return false;

    switch (action) {
      case 'show':   return true;
      case 'add':    return item.addAction;
      case 'edit':   return item.editAction;
      case 'delete': return item.deleteAction;
      default:       return false;
    }
  }

  canShow(formName: string): boolean   { return this.can(formName, 'show'); }
  canAdd(formName: string): boolean    { return this.can(formName, 'add'); }
  canEdit(formName: string): boolean   { return this.can(formName, 'edit'); }
  canDelete(formName: string): boolean { return this.can(formName, 'delete'); }

  /**
   * Check permission and show a professional toast if denied.
   * Returns true if allowed — use for guarding user actions.
   *
   * Example: if (!this.permissions.require('Product', 'delete')) return;
   */
  require(formName: string, action: PermissionAction = 'show'): boolean {
    if (this.can(formName, action)) return true;

    const labels: Record<PermissionAction, string> = {
      show: 'view', add: 'create', edit: 'modify', delete: 'delete'
    };
    this.notify.warning(
      `You do not have permission to ${labels[action]} ${formName}. Please contact your administrator.`,
      'Access Denied'
    );
    return false;
  }

  /** Whether permissions have been loaded. */
  get isLoaded(): boolean { return this.loaded; }
}
