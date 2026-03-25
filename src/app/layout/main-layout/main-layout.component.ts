import { Component, OnInit, OnDestroy, HostListener, ChangeDetectorRef, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { trigger, state, style, animate, transition } from '@angular/animations';
import { Subject, of } from 'rxjs';
import { takeUntil, catchError, filter } from 'rxjs/operators';
import { AuthService } from '@core/authentication/auth.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { TenantStateService } from '@core/services/tenant-state.service';
import { environment } from '@environments/environment';
import { CompanyInfo, WarehouseInfo, ApiResponse, User } from '@core/models/auth.models';

export interface SidebarMenuItem {
  formName: string;
  label: string;
  route: string;
  queryParams?: { [key: string]: string };
}

export interface SidebarMenuGroup {
  key: string;
  label: string;
  icon: string;
  directLink?: boolean;
  items: SidebarMenuItem[];
}

@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './main-layout.component.html',
  styleUrls: ['./main-layout.component.scss'],
  animations: [
    trigger('submenuSlide', [
      state('closed', style({ height: '0', overflow: 'hidden' })),
      state('open', style({ height: '*', overflow: 'hidden' })),
      transition('closed <=> open', animate('200ms ease-in-out'))
    ])
  ]
})
export class MainLayoutComponent implements OnInit, OnDestroy {
  user: User | null = null;
  companyName = '';
  companyId = 0;
  warehouseName = '';
  warehouseId = 0;
  fiscalYear = '';
  expandedMenus: Set<string> = new Set();
  searchQuery = '';
  filteredMenuItems: SidebarMenuGroup[] = [];
  isSidebarOpen = true;
  isSidebarCollapsed = false;
  userMenuOpen = false;
  headerLoaded = false;
  notificationsOpen = false;
  unreadNotifications = 0;

  // Active menu tracking (longest-match + group-aware — handles same route in multiple groups)
  currentUrl = '';
  activeGroupKey = '';
  activeItemRoute = '';
  activeItemParams: { [key: string]: string } | undefined = undefined;

  @ViewChild('searchInput') searchInput!: ElementRef<HTMLInputElement>;

  // Company switching
  showCompanyModal = false;
  userCompanies: CompanyInfo[] = [];
  selectedCompanyId = 0;
  companySaving = false;
  companySearchQuery = '';
  companyDropdownOpen = false;

  // Warehouse switching
  showWarehouseModal = false;
  userWarehouses: WarehouseInfo[] = [];
  selectedWarehouseId = 0;
  warehouseSaving = false;
  warehouseSearchQuery = '';
  warehouseDropdownOpen = false;

  /**
   * Hardcoded sidebar menu — same sequence, same names as Blazor NavMenu.razor.
   * Permission checks use PermissionService.canShow(formName) in the template.
   * No API call needed — the structure is static, only visibility is dynamic.
   */
  readonly menu: SidebarMenuGroup[] = [
    {
      key: 'Product', label: 'Product', icon: 'bi bi-box-seam',
      items: [
        { formName: 'Product', label: 'Product', route: '/app/product' },
        { formName: 'Category', label: 'Category', route: '/app/category' },
        { formName: 'Brand', label: 'Brand', route: '/app/brand' },
        { formName: 'Unit', label: 'Unit', route: '/app/unit' },
        { formName: 'ProductUnitOfMeasure', label: 'Product UnitOfMeasure', route: '/app/ProductUnitOfMeasure' },
        { formName: 'Batch', label: 'Batch', route: '/app/batch' },
        { formName: 'Import Products Image', label: 'Import Products Images', route: '/app/ImportProductImages' },
        { formName: 'Import Product', label: 'Import Products', route: '/app/product-import' },
        { formName: 'Import Barcode', label: 'Import Barcodes', route: '/app/ImportBarcode' },
        { formName: 'Product Option Mapping', label: 'Product Option Mapping', route: '/app/ProductOptionMapping' },
        { formName: 'User Category Bin Mapping', label: 'User Category Bin Mapping', route: '/app/user-category-bin-mapping' },
      ]
    },
    {
      key: 'Indent', label: 'Indent', icon: 'bi bi-journal-text',
      items: [
        { formName: 'Indent', label: 'Indent', route: '/app/indent-list' },
        { formName: 'Indent Category Approval', label: 'Indent Category Approval', route: '/app/indent-category-approval' },
        { formName: 'MRS Details', label: 'MRS Details', route: '/app/mrs-details' },
      ]
    },
    {
      key: 'Purchase', label: 'Purchase', icon: 'bi bi-bag',
      items: [
        { formName: 'Purchase Quotation', label: 'Purchase Quotation', route: '/app/purchase/quotation' },
        { formName: 'Purchase Order', label: 'Purchase Order', route: '/app/purchase/order' },
        { formName: 'Purchase Invoice', label: 'Purchase Invoice', route: '/app/purchase/invoice' },
        { formName: 'Purchase Return', label: 'Purchase Return', route: '/app/purchase/return' },
        { formName: 'Supplier Payment', label: 'Supplier Payment', route: '/app/purchases/payments-made' },
        { formName: 'Supplier Advance Payment', label: 'Supplier Advance Payment', route: '/app/purchases/advance-payments-made' },
        { formName: 'Supplier', label: 'Supplier', route: '/app/supplier' },
        { formName: 'Purchase Status ASN', label: 'Purchase Status ASN', route: '/app/supplier-asn-status' },
        { formName: 'Purchase Forecast', label: 'Purchase Forecast', route: '/app/forecast/details', queryParams: { type: 'purchase' } },
      ]
    },
    {
      key: 'Warehouse Operations', label: 'Warehouse Operations', icon: 'bi bi-truck',
      items: [
        { formName: 'InboundGateEntry', label: 'Inbound Gate Entry', route: '/app/gateentry/manage' },
        { formName: 'PostedGateEntry', label: 'Posted Gate Entry', route: '/app/postedgateentry/manage' },
        { formName: 'InboundQualityCheck', label: 'Inbound Quality Check', route: '/app/qualitycheck/manage' },
        { formName: 'PostedQualityCheck', label: 'Posted Quality Check', route: '/app/postedqualitycheck/manage' },
        { formName: 'Warehouse Receipt', label: 'Warehouse Receipt', route: '/app/ReceiptGRN/manage' },
        { formName: 'Posted Warehouse Receipt', label: 'Posted Warehouse Receipt', route: '/app/PostedGRN/manage' },
        { formName: 'GateOut', label: 'Gate Out', route: '/app/gateoutentry/manage' },
        { formName: 'Print Barcode', label: 'Print Barcode', route: '/app/product/barcode' },
      ]
    },
    {
      key: 'Sales', label: 'Sales', icon: 'bi bi-receipt',
      items: [
        { formName: 'Sales Quotation', label: 'Sales Quotation', route: '/app/sales/quotation' },
        { formName: 'Sales Order', label: 'Sales Order', route: '/app/sales/order' },
        { formName: 'Sales Invoice', label: 'Sales Invoice', route: '/app/sales/invoice' },
        { formName: 'Sales Return', label: 'Sales Return', route: '/app/sales/return' },
        { formName: 'Pos', label: 'POS', route: '/app/pos' },
        { formName: 'Grocery POS', label: 'Grocery POS', route: '/app/groceryPos' },
        { formName: 'Customer Payment', label: 'Customer Payment', route: '/app/sales/payments-received' },
        { formName: 'Customer Advance Payment', label: 'Customer Advance Payment', route: '/app/sales/advance-payments-received' },
        { formName: 'Customer', label: 'Customer', route: '/app/customer' },
        { formName: 'Sales Forecast', label: 'Sales Forecast', route: '/app/forecast/details', queryParams: { type: 'sales' } },
      ]
    },
    {
      key: 'CRM', label: 'CRM', icon: 'bi bi-person-badge',
      items: [
        { formName: 'Lead Details', label: 'Lead Details', route: '/app/LeadDetails/manage' },
        { formName: 'Lead Activity', label: 'Lead Activity', route: '/app/LeadActivity/manage' },
        { formName: 'Department Master', label: 'Department Master', route: '/app/department/manage' },
        { formName: 'User Department Mapping', label: 'User Department Mapping Master', route: '/app/user-department/manage' },
        { formName: 'Sales Team', label: 'Sales Team', route: '/app/SalesTeam/manage' },
        { formName: 'Sales Representative', label: 'Sales Representative', route: '/app/SalesRepresentative/manage' },
        { formName: 'Sales Flow Details', label: 'Sales Flow Details', route: '/app/flowdetails/manage' },
      ]
    },
    {
      key: 'Stock Management', label: 'Stock Management', icon: 'bi bi-clipboard-data',
      items: [
        { formName: 'Stock Adjustment', label: 'Stock Adjustment', route: '/app/stock-adjustment' },
        { formName: 'Stock Transfer', label: 'Stock Transfer', route: '/app/stock-transfer' },
        { formName: 'Bin To Bin', label: 'Bin To Bin Transfer', route: '/app/bintobin' },
        { formName: 'Material Requisition', label: 'Material Requisition', route: '/app/MaterialRequisition' },
        { formName: 'Material Issue', label: 'Material Issue', route: '/app/MaterialIssue' },
        { formName: 'Material History', label: 'Material History', route: '/app/MaterialHistory' },
        { formName: 'Forecast Details', label: 'Forecast Details', route: '/app/forecast/details' },
      ]
    },
    {
      key: 'Manufacture', label: 'Manufacture', icon: 'bi bi-nut',
      items: [
        { formName: 'Plan Service/Assembly Order', label: 'Plan Service/Assembly Order', route: '/app/plan-assembled-item' },
        { formName: 'Release Service/Assembly Order', label: 'Release Service/Assembly Order', route: '/app/assembled-item' },
        { formName: 'Bill Of Material', label: 'Bill Of Material', route: '/app/bill-material' },
        { formName: 'Production Forecast', label: 'Production Forecast', route: '/app/forecast/details', queryParams: { type: 'production' } },
      ]
    },
    {
      key: 'Accounting', label: 'Accounting', icon: 'bi bi-calculator',
      items: [
        { formName: 'Journal Voucher', label: 'Journal Voucher', route: '/app/account/voucher' },
        { formName: 'Payment Voucher', label: 'Payment Voucher', route: '/app/account/payment-voucher' },
        { formName: 'Receive Voucher', label: 'Receive Voucher', route: '/app/account/receive-Voucher' },
        { formName: 'Chart Of Account', label: 'Chart Of Account', route: '/app/account/chart-of-account' },
        { formName: 'Cashier Handover', label: 'Cashier Handover', route: '/app/account/CashierHandover' },
        { formName: 'Expense Voucher', label: 'Expense Voucher', route: '/app/account/expense-voucher' },
        { formName: 'Reconcilation', label: 'Tax Reconcilation', route: '/app/reconcilation' },
        { formName: 'Payment', label: 'Tax Payment', route: '/app/paymentPage' },
        { formName: 'Financial Posting Setup', label: 'Financial Product Posting Setup', route: '/app/financialPostingGroup' },
        { formName: 'PostingGroup Warehouse Mapping', label: 'Product Posting Group Warehouse Mapping', route: '/app/PostingGroupWarehouseMapping' },
        { formName: 'Financial Business Posting Setup', label: 'Financial Business Posting Setup', route: '/app/financialBusinessPostingGroup' },
        { formName: 'Budget Details', label: 'Budget Details', route: '/app/budget/details' },
      ]
    },
    {
      key: 'Banking', label: 'Banking', icon: 'bi bi-bank',
      items: [
        { formName: 'Bank Reconciliation', label: 'Bank Reconciliation', route: '/app/bank/bank-reconcilation' },
        { formName: 'Bank Transaction', label: 'Bank Transaction', route: '/app/bank/transaction' },
        { formName: 'Bank Account', label: 'Cash & Bank Account', route: '/app/account/cash_bank' },
      ]
    },
    {
      key: 'Warehouse Configuration', label: 'Warehouse Configuration', icon: 'bi bi-gear-wide-connected',
      items: [
        { formName: 'Warehouse', label: 'Warehouse', route: '/app/warehouse' },
        { formName: 'Product Warehouse Mapping', label: 'Product Warehouse Mapping', route: '/app/ProductWarehouseMapping' },
        { formName: 'Zone', label: 'Zone', route: '/app/zonemaster/manage' },
        { formName: 'Bin', label: 'Bin', route: '/app/bin-manage' },
        { formName: 'Bin Type', label: 'Bin Type', route: '/app/bintype/manage' },
        { formName: 'Device', label: 'Device', route: '/app/devicemaster/manage' },
        { formName: 'User Warehouse Mapping', label: 'User Warehouse Mapping', route: '/app/Account/Manage/UserWarehouseMapping' },
        { formName: 'User Zone Mapping', label: 'User Zone Mapping (Bin To Bin)', route: '/app/userzonemapping/manage' },
      ]
    },
    {
      key: 'Resource', label: 'Resource', icon: 'bi bi-cpu',
      items: [
        { formName: 'Shift Master', label: 'Shift Master', route: '/app/shift/manage' },
        { formName: 'Resource Type', label: 'Resource Type', route: '/app/resourcetype/manage' },
        { formName: 'Resource', label: 'Resource', route: '/app/resource/manage' },
        { formName: 'Task Type', label: 'Task Type', route: '/app/tasktype/manage' },
        { formName: 'Task', label: 'Task', route: '/app/task/manage' },
        { formName: 'Resource Task Mapping', label: 'Resource Task Mapping', route: '/app/resourcetaskmapping/manage' },
        { formName: 'RepoResource Calendarrts', label: 'Resource Calendar', route: '/app/resource/calendar' },
        { formName: 'Resource Appointment Booking', label: 'Resource Appointment Booking', route: '/app/resourcebooking/manage' },
      ]
    },
    {
      key: 'Vendor Portal', label: 'Vendor Portal', icon: 'bi bi-shop',
      items: [
        { formName: 'Procurement Details', label: 'Procurement Details', route: '/app/vendor/procurement-details' },
        { formName: 'Purchase Quotation', label: 'Purchase Quotation', route: '/app/vendor/purchase/quotation' },
        { formName: 'Purchase Order ASN', label: 'Purchase Order ASN', route: '/app/purchase-asn/order' },
        { formName: 'Purchase ASN', label: 'Purchase ASN', route: '/app/purchase/asn' },
        { formName: 'Purchase ASN History', label: 'Purchase ASN History', route: '/app/purchase-asn/history' },
        { formName: 'Purchase Invoice', label: 'Purchase Invoice', route: '/app/vendor/purchase/invoice' },
      ]
    },
    {
      key: 'Vendor Management', label: 'Vendor Management', icon: 'bi bi-people-fill',
      items: [
        { formName: 'Workflow Flows', label: 'Workflow Flows', route: '/app/vendor-management/flows' },
        { formName: 'Vendor Invite', label: 'Vendor Invite', route: '/app/vendor-management/invites' },
        { formName: 'Vendor Invite Status', label: 'Vendor Invite Status', route: '/app/vendor-management/status' },
      ]
    },
    {
      key: 'Payroll', label: 'Payroll', icon: 'bi bi-currency-dollar',
      items: [
        { formName: 'Employee Check In', label: 'Employee Check In', route: '/app/payroll/employee-checkIn' },
        { formName: 'Employee Missed Attendance', label: 'Employee Missed Attendance', route: '/app/payroll/employee-missedCheckInList' },
        { formName: 'Employee', label: 'Employee', route: '/app/payroll/employee' },
        { formName: 'Designation', label: 'Designation', route: '/app/payroll/designation' },
        { formName: 'Pay Head', label: 'Pay Head', route: '/app/payroll/payhead' },
        { formName: 'Salary Package', label: 'Salary Package', route: '/app/payroll/salary-package' },
        { formName: 'Attendance List', label: 'Attendance List', route: '/app/payroll/attendance' },
        { formName: 'Daily Salary', label: 'Daily Salary', route: '/app/payroll/daily-salary' },
        { formName: 'Monthly Salary Setting', label: 'Monthly Salary Setting', route: '/app/payroll/monthly-setting' },
        { formName: 'Advance Payment', label: 'Advance Payment', route: '/app/payroll/advance-payment' },
        { formName: 'Bonus Deduction', label: 'Bonus Deduction', route: '/app/payroll/bonus-deduction' },
        { formName: 'Monthly Salary Voucher', label: 'Monthly Salary Voucher', route: '/app/payroll/salary-voucher' },
        { formName: 'Employee Category Master', label: 'Category Master', route: '/app/payroll/employee/category-master' },
        { formName: 'Employee Work Shift Master', label: 'Work Shift Master', route: '/app/payroll/employee/workshift-master' },
        { formName: 'Employee Work Week Pattern', label: 'Work Week Pattern', route: '/app/payroll/employee/work-week-pattern' },
        { formName: 'Employee Leave Type Master', label: 'Leave Type Master', route: '/app/payroll/employee/leave-type' },
        { formName: 'Employee Leave Rule Master', label: 'Leave Rule Master', route: '/app/payroll/employee/leave-rules' },
        { formName: 'Employee Leave Balance Master', label: 'Leave Balance Master', route: '/app/payroll/employee/leave-balance' },
        { formName: 'Employee Holiday Master', label: 'Holiday Master', route: '/app/payroll/employee/holidays-master' },
        { formName: 'Employee Shift Schedule Master', label: 'Shift Schedule Master', route: '/app/payroll/employee/shift-schedule' },
        { formName: 'Employee Attendance Rule Master', label: 'Attendance Rule Master', route: '/app/payroll/employee/attendance-rules' },
        { formName: 'Employee Leave Application Master', label: 'Leave Application', route: '/app/payroll/employee-leaveApplicationList' },
        { formName: 'My Attendance', label: 'My Attendance', route: '/app/payroll/my-attendance' },
      ]
    },
    {
      key: 'Reports', label: 'Reports', icon: 'bi bi-bar-chart-line', directLink: true,
      items: [
        { formName: 'Reports', label: 'Reports', route: '/app/reports' },
        { formName: 'Dynamic Reports', label: 'Dynamic Reports', route: '/app/dynamic-reports' },
      ]
    },
    {
      key: 'Manage Attributes', label: 'Manage Attributes', icon: 'bi bi-tags',
      items: [
        { formName: 'Attribute Master', label: 'Attribute Master', route: '/app/AttributeMaster' },
        { formName: 'Attribute Values', label: 'Attribute Values', route: '/app/AttributeValues' },
        { formName: 'Attribute Category', label: 'Attribute Category', route: '/app/AttributeCategoryList' },
        { formName: 'Attribute Dimension', label: 'Attribute Dimension', route: '/app/AttributeDimensionList' },
        { formName: 'Process Attribute Mapping', label: 'Process Attribute Mapping', route: '/app/AttributeProccessMapping' },
      ]
    },
    {
      key: 'Migration', label: 'Migration', icon: 'bi bi-arrow-left-right',
      items: [
        { formName: 'Purchase Order Migration', label: 'Purchase Order', route: '/app/purchase/order-migration' },
        { formName: 'Purchase Invoice Migration', label: 'Purchase Invoice', route: '/app/purchase/invoice-migration' },
        { formName: 'Purchase Payment Migration', label: 'Purchase Payment', route: '/app/purchase/payment-migration' },
        { formName: 'Purchase Return Migration', label: 'Purchase Return', route: '/app/purchase/invoice-return-migration' },
        { formName: 'Sale Order Migration', label: 'Sale Order', route: '/app/sales/order-migration' },
        { formName: 'Sale Invoice Migration', label: 'Sale Invoice', route: '/app/sales/invoice-migration' },
        { formName: 'Sale Payment Migration', label: 'Sale Payment', route: '/app/sales/payment-migration' },
        { formName: 'Sale Return Migration', label: 'Sale Return', route: '/app/sales/invoice-return-migration' },
      ]
    },
    {
      key: 'Settings', label: 'Setting', icon: 'bi bi-sliders',
      items: [
        { formName: 'Company', label: 'Company', route: '/app/company' },
        { formName: 'User Company Mapping', label: 'User Company Mapping', route: '/app/UserCompanyMapping' },
        { formName: 'User Report Mapping', label: 'User Report Mapping', route: '/app/UserReportMapping' },
        { formName: 'Currency', label: 'Currency', route: '/app/currency' },
        { formName: 'Financial Year', label: 'Financial Year', route: '/app/financial-year' },
        { formName: 'Invoice Setting', label: 'Invoice Setting', route: '/app/invoice-setting' },
        { formName: 'Payment Methods', label: 'Payment Methods', route: '/app/PaymentMethods' },
        { formName: 'Region Master', label: 'Region Master', route: '/app/RegionMaster' },
        { formName: 'Country Master', label: 'Country Master', route: '/app/CountryMaster' },
        { formName: 'State Master', label: 'State Master', route: '/app/StateMaster' },
        { formName: 'TaxArea Master', label: 'TaxArea Master', route: '/app/TaxArea' },
        { formName: 'Common Master', label: 'Common Master', route: '/app/CommonMaster' },
        { formName: 'Tax', label: 'Tax', route: '/app/tax' },
        { formName: 'TaxCalculate Master', label: 'TaxCalculate Master', route: '/app/TaxCalculateMaster' },
        { formName: 'Membership Details', label: 'Membership Details', route: '/app/MembershipPage' },
        { formName: 'ExpenseMaster Details', label: 'ExpenseMaster Details', route: '/app/ExpenseMasterList' },
        { formName: 'SalePurch Person Master', label: 'SalePurch Person Master', route: '/app/SalePurchPersonMaster' },
        { formName: 'TDS/TCS Master', label: 'TDS/TCS Master', route: '/app/TDSTCSMaster' },
        { formName: 'User Report Mapping', label: 'User Report Mapping', route: '/app/UserReportMapping' },
        { formName: 'User Party Mapping', label: 'User Party Mapping', route: '/app/userpartymapping/manage' },
      ]
    },
    {
      key: 'MyAccounts', label: 'My Account', icon: 'bi bi-person-circle',
      items: [
        { formName: 'Role & Permission', label: 'Role & Permission', route: '/app/role' },
        { formName: 'User', label: 'User', route: '/app/user' },
        { formName: 'Change Password', label: 'Change Password', route: '/app/change-password' },
        { formName: 'Change Profile', label: 'Change Profile', route: '/app/profile' },
      ]
    },
    {
      key: 'Subscriptions', label: 'Subscriptions', icon: 'bi bi-card-checklist', directLink: true,
      items: [
        { formName: 'Subscriptions', label: 'Subscriptions', route: '/app/active_subscription' },
      ]
    },
  ];

  private api = `${environment.apiUrl}/${environment.apiVersion}`;
  private destroy$ = new Subject<void>();

  constructor(
    private authService: AuthService,
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private notify: NotificationService,
    private tenantState: TenantStateService,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.user = this.authService.getCurrentUser();

    if (!this.authService.isLoggedIn()) {
      this.router.navigate(['/auth/login']);
      return;
    }

    // Auto-collapse sidebar on smaller viewports at startup
    if (window.innerWidth <= 1024) {
      this.isSidebarOpen = false;
    } else if (window.innerWidth <= 1440) {
      this.isSidebarCollapsed = true;
    }

    this.loadHeaderData();
    this.checkLicenseStatus();

    // Refresh header when warehouse mappings change from child pages
    this.tenantState.onWarehouseChanged.pipe(
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.loadHeaderData();
    });

    // Refresh everything when current user's default company changes from child pages
    // NOTE: Do NOT call reloadCurrentRoute() here — the notifying child page needs to keep its state.
    this.tenantState.onCompanyChanged.pipe(
      takeUntil(this.destroy$)
    ).subscribe(async () => {
      await this.authService.refreshTokenAsync();
      await this.permissions.refresh();
      this.loadHeaderData();
      this.cdr.detectChanges();
    });

    // Cross-tab: another browser tab changed the default company — full refresh including route reload
    this.tenantState.onCrossTabCompanyChanged.pipe(
      takeUntil(this.destroy$)
    ).subscribe(async () => {
      await this.authService.refreshTokenAsync();
      await this.permissions.refresh();
      this.loadHeaderData();
      this.cdr.detectChanges();
      this.reloadCurrentRoute();
    });

    // Cross-tab: another browser tab changed the default warehouse — full refresh including route reload
    this.tenantState.onCrossTabWarehouseChanged.pipe(
      takeUntil(this.destroy$)
    ).subscribe(async () => {
      await this.authService.refreshTokenAsync();
      this.loadHeaderData();
      this.cdr.detectChanges();
      this.reloadCurrentRoute();
    });

    // Same-tab: financial year changed from a child page — refresh header to show new FY badge
    this.tenantState.onFinancialYearChanged.pipe(
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.loadHeaderData();
      this.cdr.detectChanges();
    });

    // Cross-tab: another browser tab changed the active financial year — refresh header + reload route
    this.tenantState.onCrossTabFinancialYearChanged.pipe(
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.loadHeaderData();
      this.cdr.detectChanges();
      this.reloadCurrentRoute();
    });

    // Load permissions so they're cached (in memory + localStorage)
    // before child routes activate — prevents race-condition "Access Denied" toasts.
    // Menu visibility is driven by permissions.canShow() checks in the template.
    this.permissions.loadPermissions().then(() => {
      this.autoExpandActiveMenu();
      this.cdr.detectChanges();
    });

    // Auto-expand active menu group on every navigation
    // On mobile/tablet, also close sidebar drawer after navigation
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      takeUntil(this.destroy$)
    ).subscribe(() => {
      this.autoExpandActiveMenu();
      if (window.innerWidth <= 1024) {
        this.isSidebarOpen = false;
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Close user menu & search when clicking outside — but NOT when modals are open */
  @HostListener('document:click', ['$event'])
  onDocumentClick(event: Event): void {
    // Don't process if a modal is open (let the modal handle its own events)
    if (this.showCompanyModal || this.showWarehouseModal) return;

    // Collapse sidebar flyouts on click outside
    const target0 = event.target as HTMLElement;
    if (this.isSidebarCollapsed && !target0.closest('.app-sidebar')) {
      this.expandedMenus.clear();
    }

    const target = event.target as HTMLElement;
    if (!target.closest('.user-dropdown')) {
      this.userMenuOpen = false;
    }
    if (!target.closest('.header-icon-btn')) {
      this.notificationsOpen = false;
    }
    if (!target.closest('.header-search')) {
      this.searchQuery = '';
      this.filteredMenuItems = [];
    }
  }

  /** Keyboard shortcut: Cmd/Ctrl+K to focus search */
  @HostListener('document:keydown', ['$event'])
  onKeyDown(event: KeyboardEvent): void {
    if ((event.metaKey || event.ctrlKey) && event.key === 'k') {
      event.preventDefault();
      this.focusSearch();
    }
  }

  /** User initials for avatar */
  get userInitials(): string {
    if (!this.user) return '?';
    const f = (this.user.firstName || '').charAt(0).toUpperCase();
    const l = (this.user.lastName || '').charAt(0).toUpperCase();
    if (f && l) return f + l;
    return (this.user.email || '?').charAt(0).toUpperCase();
  }

  /** Focus the search input */
  focusSearch(): void {
    this.searchInput?.nativeElement?.focus();
  }

  // ─── License / Package Check — matches Blazor MainLayout.razor OnInitializedAsync ───

  /**
   * Blazor MainLayout logic:
   * 1. Get company + package
   * 2. If packageType != "Lifetime":
   *    a. If expired → error notification + redirect to payment
   *    b. If <= 7 days until expiry → warning notification
   *    c. If trailDays > 0 and trial ending <= 7 days → info notification
   * 3. If "Lifetime" but financialYearId == 0 → just StateHasChanged (allow page to load)
   * 4. If no package → error notification + redirect to payment
   */
  private checkLicenseStatus(): void {
    const returnUrl = this.router.url;
    this.http.get<ApiResponse<any>>(`${this.api}/Company/license-status`).pipe(
      catchError((err: HttpErrorResponse) => {
        if (err.status === 0) {
          // Network error — server is unreachable (not a license issue)
          this.router.navigate(['/server-unavailable'], { queryParams: { returnUrl } });
          return of(null);
        }
        return of({ success: false, data: null } as any);
      }),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res === null) return; // network error — already redirected to server-unavailable
      if (!res.success || !res.data) {
        // No company found or API error — matches Blazor's package == null branch
        this.notify.error('No valid package found. Please upgrade or contact support.', 'Package Error');
        // Blazor: _navigation.NavigateTo("/membership/payment_gateways", true);
        this.router.navigate(['/membership/payment_gateways']);
        return;
      }

      const lic = res.data;

      if (lic.packageType !== 'Lifetime') {
        // 1. Expired — redirect to payment
        if (lic.isExpired) {
          this.notify.error('Your license has expired. Please upgrade your package.', 'License Expired');
          // Blazor: _navigation.NavigateTo("/membership/payment_gateways", true);
          this.router.navigate(['/membership/payment_gateways']);
          return;
        }

        // 2. Expiring soon (within 7 days)
        if (lic.daysUntilExpiry <= 7) {
          this.notify.warning(
            `Your license will expire in ${lic.daysUntilExpiry} day(s). Please upgrade your package.`,
            'License Expiring Soon'
          );
        }

        // 3. Trial ending soon (within 7 days)
        if (lic.trailDays > 0 && lic.daysUntilTrialEnd <= 7 && lic.daysUntilTrialEnd > 0) {
          this.notify.info(
            `Your trial period ends in ${lic.daysUntilTrialEnd} day(s).`,
            'Trial Ending Soon'
          );
        }
      }
      // If "Lifetime" and financialYearId == 0, Blazor just calls StateHasChanged — Angular doesn't need anything
      this.cdr.detectChanges();
    });
  }

  // ─── Header Data Loading ───

  private loadHeaderData(): void {
    const fallback = { success: false, message: '' } as ApiResponse<any>;

    // Load default company
    this.http.get<ApiResponse<CompanyInfo>>(`${this.api}/Company/default-company`).pipe(
      catchError(() => of(fallback)), takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res.success && res.data) {
        this.companyName = res.data.companyName;
        this.companyId = res.data.companyId;
      } else {
        this.companyName = 'No Company';
      }
      this.headerLoaded = true;
      this.cdr.detectChanges();
    });

    // Load default warehouse
    this.http.get<ApiResponse<WarehouseInfo>>(`${this.api}/Company/default-warehouse`).pipe(
      catchError(() => of(fallback)), takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res.success && res.data) {
        this.warehouseName = res.data.name;
        this.warehouseId = res.data.warehouseId;
      }
      this.cdr.detectChanges();
    });

    // Load financial year
    this.http.get<ApiResponse<any>>(`${this.api}/Company/financial-year`).pipe(
      catchError(() => of(fallback)), takeUntil(this.destroy$)
    ).subscribe((res) => {
      this.fiscalYear = (res.success && res.data) ? res.data.fiscalYear : '';
      this.cdr.detectChanges();
    });
  }


  // ─── Company Switching (matches Blazor HeaderMenu.razor) ───

  openCompanyModal(): void {
    if (this.showCompanyModal || this.showWarehouseModal) return;
    this.selectedCompanyId = this.companyId;
    this.companySaving = false;
    this.companySearchQuery = '';
    this.companyDropdownOpen = false;

    this.http.get<ApiResponse<CompanyInfo[]>>(`${this.api}/Company/user-companies`).pipe(
      catchError(() => of({ success: false, data: [] } as any)), takeUntil(this.destroy$)
    ).subscribe((res) => {
      this.userCompanies = (res.success && res.data) ? res.data : [];
      this.showCompanyModal = true;
      this.cdr.detectChanges();
    });
  }

  closeCompanyModal(): void {
    this.showCompanyModal = false;
    this.userCompanies = [];
    this.companyDropdownOpen = false;
    this.companySearchQuery = '';
    this.cdr.detectChanges();
  }

  get filteredCompanies(): CompanyInfo[] {
    if (!this.companySearchQuery) return this.userCompanies;
    const q = this.companySearchQuery.toLowerCase();
    return this.userCompanies.filter(c => c.companyName.toLowerCase().includes(q));
  }

  get selectedCompanyName(): string {
    const found = this.userCompanies.find(c => c.companyId === this.selectedCompanyId);
    return found ? found.companyName : '';
  }

  selectCompany(c: CompanyInfo): void {
    this.selectedCompanyId = c.companyId;
    this.companyDropdownOpen = false;
    this.companySearchQuery = '';
    this.cdr.detectChanges();
  }

  clearCompanySelection(event: Event): void {
    event.stopPropagation();
    this.selectedCompanyId = 0;
    this.cdr.detectChanges();
  }

  toggleCompanyDropdown(event: Event): void {
    event.stopPropagation();
    this.companyDropdownOpen = !this.companyDropdownOpen;
    this.companySearchQuery = '';
    this.cdr.detectChanges();
  }

  saveCompanyChange(): void {
    if (!this.selectedCompanyId || this.selectedCompanyId <= 0) return;
    this.companySaving = true;
    this.cdr.detectChanges();

    this.http.post<ApiResponse<any>>(`${this.api}/Company/set-default-company`, { id: this.selectedCompanyId }).pipe(
      catchError(() => of({ success: false, message: 'Failed' })), takeUntil(this.destroy$)
    ).subscribe(async (res) => {
      if (res.success) {
        // Refresh JWT token to pick up the new companyGuid claim — no logout needed
        await this.authService.refreshTokenAsync();
        this.showCompanyModal = false;
        this.companySaving = false;
        // Refresh permission cache for the new company context (re-fetches from DB API + updates localStorage)
        await this.permissions.refresh();
        // Reload header data with the new company context (menu auto-updates via canShow checks)
        this.loadHeaderData();
        this.cdr.detectChanges();
        // Force child route (e.g. dashboard) to re-initialize with new company data
        this.reloadCurrentRoute();
        // Notify other browser tabs so they refresh too
        this.tenantState.broadcastCompanyChanged();
      } else {
        this.companySaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ─── Warehouse Switching (matches Blazor HeaderMenu.razor) ───

  openWarehouseModal(): void {
    if (this.showCompanyModal || this.showWarehouseModal) return;
    this.selectedWarehouseId = this.warehouseId;
    this.warehouseSaving = false;
    this.warehouseSearchQuery = '';
    this.warehouseDropdownOpen = false;

    this.http.get<ApiResponse<WarehouseInfo[]>>(`${this.api}/Company/user-warehouses`).pipe(
      catchError(() => of({ success: false, data: [] } as any)), takeUntil(this.destroy$)
    ).subscribe((res) => {
      this.userWarehouses = (res.success && res.data) ? res.data : [];
      this.showWarehouseModal = true;
      this.cdr.detectChanges();
    });
  }

  closeWarehouseModal(): void {
    this.showWarehouseModal = false;
    this.userWarehouses = [];
    this.warehouseDropdownOpen = false;
    this.warehouseSearchQuery = '';
    this.cdr.detectChanges();
  }

  get filteredWarehouses(): WarehouseInfo[] {
    if (!this.warehouseSearchQuery) return this.userWarehouses;
    const q = this.warehouseSearchQuery.toLowerCase();
    return this.userWarehouses.filter(w => w.name.toLowerCase().includes(q));
  }

  get selectedWarehouseName(): string {
    const found = this.userWarehouses.find(w => w.warehouseId === this.selectedWarehouseId);
    return found ? found.name : '';
  }

  selectWarehouse(w: WarehouseInfo): void {
    this.selectedWarehouseId = w.warehouseId;
    this.warehouseDropdownOpen = false;
    this.warehouseSearchQuery = '';
    this.cdr.detectChanges();
  }

  clearWarehouseSelection(event: Event): void {
    event.stopPropagation();
    this.selectedWarehouseId = 0;
    this.cdr.detectChanges();
  }

  toggleWarehouseDropdown(event: Event): void {
    event.stopPropagation();
    this.warehouseDropdownOpen = !this.warehouseDropdownOpen;
    this.warehouseSearchQuery = '';
    this.cdr.detectChanges();
  }

  saveWarehouseChange(): void {
    if (!this.selectedWarehouseId || this.selectedWarehouseId <= 0) return;
    this.warehouseSaving = true;
    this.cdr.detectChanges();

    this.http.post<ApiResponse<any>>(`${this.api}/Company/set-default-warehouse`, { id: this.selectedWarehouseId }).pipe(
      catchError(() => of({ success: false, message: 'Failed' })), takeUntil(this.destroy$)
    ).subscribe(async (res) => {
      if (res.success) {
        // Refresh JWT token to pick up any updated claims — no logout needed
        await this.authService.refreshTokenAsync();
        this.showWarehouseModal = false;
        this.warehouseSaving = false;
        // Reload header data with the new warehouse context
        this.loadHeaderData();
        this.cdr.detectChanges();
        // Force child route (e.g. dashboard) to re-initialize with new warehouse data
        this.reloadCurrentRoute();
        // Notify other browser tabs so they refresh too
        this.tenantState.broadcastWarehouseChanged();
      } else {
        this.warehouseSaving = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ─── Menu ───

  /** Check if at least one item in a group has permission — equivalent to Blazor permissionDict.ContainsKey() */
  isGroupVisible(group: SidebarMenuGroup): boolean {
    return group.items.some(item => this.permissions.canShow(item.formName));
  }

  toggleMenu(key: string): void {
    if (this.expandedMenus.has(key)) {
      this.expandedMenus.delete(key);
    } else {
      this.expandedMenus.clear();
      this.expandedMenus.add(key);
    }
  }

  /**
   * Compute the single active menu item using a longest-match + group-aware strategy.
   * 1. Among all items whose route is a prefix of (or equals) the current URL,
   *    the item with the longest route wins.
   * 2. When the same route appears in multiple groups (e.g. Purchase Invoice in both
   *    Purchase and Vendor Portal), the item in the currently expanded group wins.
   * 3. Ties on the same route with different queryParams are broken by param match.
   */
  private computeActiveItem(): void {
    const fullUrl = this.router.url;
    const url = fullUrl.split('?')[0];
    this.currentUrl = url;

    const queryString = fullUrl.split('?')[1] || '';
    const currentParams = new URLSearchParams(queryString);

    // Collect all matching candidates
    const candidates: { groupKey: string; route: string; params?: { [key: string]: string }; queryMatch: boolean }[] = [];
    for (const group of this.menu) {
      for (const item of group.items) {
        if (url === item.route || url.startsWith(item.route + '/')) {
          const queryMatch = item.queryParams
            ? Object.entries(item.queryParams).every(([k, v]) => currentParams.get(k) === v)
            : false;
          candidates.push({ groupKey: group.key, route: item.route, params: item.queryParams, queryMatch });
        }
      }
    }

    if (candidates.length === 0) {
      this.activeGroupKey = '';
      this.activeItemRoute = '';
      this.activeItemParams = undefined;
      return;
    }

    // 1. Keep only longest-route matches
    const maxLen = Math.max(...candidates.map(c => c.route.length));
    let finalists = candidates.filter(c => c.route.length === maxLen);

    if (finalists.length === 1) {
      this.activeGroupKey = finalists[0].groupKey;
      this.activeItemRoute = finalists[0].route;
      this.activeItemParams = finalists[0].params;
      return;
    }

    // 2. Prefer the item in the currently expanded group (keeps context when same route is in multiple groups)
    const expandedMatch = finalists.find(c => this.expandedMenus.has(c.groupKey));
    if (expandedMatch) {
      this.activeGroupKey = expandedMatch.groupKey;
      this.activeItemRoute = expandedMatch.route;
      this.activeItemParams = expandedMatch.params;
      return;
    }

    // 3. Prefer query-parameter match
    const paramMatch = finalists.find(c => c.queryMatch);
    if (paramMatch) {
      this.activeGroupKey = paramMatch.groupKey;
      this.activeItemRoute = paramMatch.route;
      this.activeItemParams = paramMatch.params;
      return;
    }

    // 4. Fallback to first match
    this.activeGroupKey = finalists[0].groupKey;
    this.activeItemRoute = finalists[0].route;
    this.activeItemParams = finalists[0].params;
  }

  /** Check whether a menu item is the currently active one (group-aware) */
  isItemActive(groupKey: string, item: SidebarMenuItem): boolean {
    if (groupKey !== this.activeGroupKey || item.route !== this.activeItemRoute) return false;
    // Both have no queryParams
    if (!this.activeItemParams && !item.queryParams) return true;
    // Both have queryParams — compare
    if (this.activeItemParams && item.queryParams) {
      return JSON.stringify(this.activeItemParams) === JSON.stringify(item.queryParams);
    }
    // One has params, other doesn't
    return false;
  }

  /** Auto-expand the menu group that contains the active item (accordion — only one at a time) */
  private autoExpandActiveMenu(): void {
    this.computeActiveItem();
    if (this.activeGroupKey) {
      const group = this.menu.find(g => g.key === this.activeGroupKey);
      if (group && !group.directLink) {
        this.expandedMenus.clear();
        this.expandedMenus.add(this.activeGroupKey);
      }
    }
  }

  isMenuExpanded(key: string): boolean {
    return this.expandedMenus.has(key);
  }

  onSearchInput(): void {
    if (!this.searchQuery) {
      this.filteredMenuItems = [];
      return;
    }
    const query = this.searchQuery.toLowerCase();
    this.filteredMenuItems = this.menu
      .map(g => ({
        ...g,
        items: g.items.filter(i =>
          this.permissions.canShow(i.formName) && (
            i.label.toLowerCase().includes(query) ||
            i.formName.toLowerCase().includes(query) ||
            g.label.toLowerCase().includes(query)
          )
        )
      }))
      .filter(g => g.items.length > 0);
  }

  navigateTo(route: string, queryParams?: { [key: string]: string }): void {
    this.searchQuery = '';
    this.filteredMenuItems = [];
    if (queryParams && Object.keys(queryParams).length > 0) {
      this.router.navigate([route], { queryParams });
    } else {
      this.router.navigateByUrl(route);
    }
  }

  navigateToPOS(): void {
    this.router.navigate(['/app/pos']);
  }

  navigateToDashboard(): void {
    this.router.navigate(['/app/dashboard']);
  }

  toggleSidebar(): void {
    if (window.innerWidth <= 1024) {
      // Mobile/tablet: toggle overlay sidebar
      this.isSidebarOpen = !this.isSidebarOpen;
    } else {
      // Desktop: toggle between expanded and icon-only collapsed
      this.isSidebarCollapsed = !this.isSidebarCollapsed;
      if (this.isSidebarCollapsed) {
        this.expandedMenus.clear();
      } else {
        this.autoExpandActiveMenu();
      }
    }
  }

  /** Auto-collapse sidebar on tablet/mobile; restore on desktop */
  @HostListener('window:resize')
  onWindowResize(): void {
    const width = window.innerWidth;
    if (width <= 1024) {
      this.isSidebarOpen = false;
    } else {
      this.isSidebarOpen = true;
    }
  }

  /** Close sidebar when clicking the backdrop (tablet/mobile) */
  closeSidebarBackdrop(): void {
    if (window.innerWidth <= 1024) {
      this.isSidebarOpen = false;
    }
  }

  /** Force the current child route to destroy and re-create its component */
  private reloadCurrentRoute(): void {
    const currentUrl = this.router.url;
    this.router.navigateByUrl('/', { skipLocationChange: true }).then(() => {
      this.router.navigateByUrl(currentUrl);
    });
  }

  logout(): void {
    this.authService.logout();
  }


}
