import { Routes } from '@angular/router';
import { authGuard, noAuthGuard, tenantGuard, superAdminGuard, permissionGuard } from './core/authentication/auth.guard';

// Lazy-load helper for the "Coming Soon" placeholder
const comingSoon = () => import('./shared/pages/coming-soon/coming-soon.component').then(m => m.ComingSoonComponent);

export const routes: Routes = [
  // Public homepage (same as Blazor FrontLayout "/" route)
  {
    path: '',
    pathMatch: 'full',
    runGuardsAndResolvers: 'always',
    loadComponent: () => import('./features/public/pages/public-home/public-home.component').then(m => m.PublicHomeComponent)
  },

  // ─── Public pages (match Blazor FrontMenu exactly) ───
  {
    path: 'about',
    loadComponent: () => import('./features/public/pages/about/about.component').then(m => m.AboutComponent)
  },
  {
    path: 'feature',
    loadComponent: () => import('./features/public/pages/feature-page/feature-page.component').then(m => m.FeaturePageComponent)
  },
  {
    path: 'pricing',
    loadComponent: () => import('./features/public/pages/pricing-page/pricing-page.component').then(m => m.PricingPageComponent)
  },
  {
    path: 'blog',
    loadComponent: () => import('./features/public/pages/blog-list/blog-list.component').then(m => m.BlogListComponent)
  },
  {
    path: 'faq',
    loadComponent: () => import('./features/public/pages/faq/faq.component').then(m => m.FaqComponent)
  },
  {
    path: 'contact',
    loadComponent: () => import('./features/public/pages/contact/contact.component').then(m => m.ContactComponent)
  },
  // Policy pages (match Blazor routes)
  {
    path: 'terms-condition',
    loadComponent: () => import('./features/public/pages/custom-page/custom-page.component').then(m => m.CustomPageComponent),
    data: { pageId: 2, defaultTitle: 'Terms & Condition' }
  },
  {
    path: 'privacy-policy',
    loadComponent: () => import('./features/public/pages/custom-page/custom-page.component').then(m => m.CustomPageComponent),
    data: { pageId: 1, defaultTitle: 'Privacy Policy' }
  },
  {
    path: 'general-policy',
    loadComponent: () => import('./features/public/pages/custom-page/custom-page.component').then(m => m.CustomPageComponent),
    data: { pageId: 3, defaultTitle: 'General Policy' }
  },

  // Auth routes
  {
    path: 'force-change-password',
    loadComponent: () => import('./features/auth/pages/force-change-password/force-change-password.component').then(m => m.ForceChangePasswordComponent)
  },
  {
    path: 'auth/login',
    canActivate: [noAuthGuard],
    loadComponent: () => import('./features/auth/pages/login/login.component').then(m => m.LoginComponent)
  },
  {
    path: 'auth/register',
    canActivate: [noAuthGuard],
    loadComponent: () => import('./features/auth/pages/register/register.component').then(m => m.RegisterComponent)
  },

  // ─── Blazor legacy redirects ───
  // Blazor NavMenu uses /account/manage/UserWarehouseMapping (not under /app).
  // PrivilegePageMaster DB stores this URL, so the sidebar navigates here.
  // Redirect to the correct /app child route so the MainLayout renders properly.
  {
    path: 'account/manage/UserWarehouseMapping',
    redirectTo: 'app/Account/Manage/UserWarehouseMapping',
    pathMatch: 'full'
  },

  // ─── Membership Payment (standalone, no layout) ───
  // Matches Blazor /membership/payment_gateways (uses @layout EmptyLayout — no sidebar/header)
  // MainLayout.razor redirects expired licenses here
  {
    path: 'membership/payment_gateways',
    canActivate: [authGuard],
    loadComponent: () => import('./features/subscription/pages/payment-gateways/payment-gateways.component').then(m => m.PaymentGatewaysComponent)
  },

  // ═══════════════════════════════════════════════════════════════
  // App routes — matches Blazor MainLayout.razor (strRole != "SuperAdmin")
  // tenantGuard blocks SuperAdmin from accessing /app/* (redirects to /saas/dashboard)
  // ═══════════════════════════════════════════════════════════════
  {
    path: 'app',
    canActivate: [authGuard, tenantGuard],
    canActivateChild: [permissionGuard],
    loadComponent: () => import('./layout/main-layout/main-layout.component').then(m => m.MainLayoutComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },

      // ─── Dashboard ───
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/pages/dashboard/dashboard.component').then(m => m.DashboardComponent)
      },
      {
        path: 'InitialSetup',
        loadComponent: () => import('./features/settings/pages/initial-setup/initial-setup.component').then(m => m.InitialSetupComponent)
      },
      {
        path: 'initial-setup',
        redirectTo: 'InitialSetup',
        pathMatch: 'full'
      },

      // ─── Product Module ───
      {
        path: 'product',
        loadComponent: () => import('./features/inventory/pages/product-list/product-list.component').then(m => m.ProductListComponent)
      },
      { path: 'product/add', loadComponent: () => import('./features/inventory/pages/product-add/product-add.component').then(m => m.ProductAddComponent) },
      { path: 'product/edit/:id', loadComponent: () => import('./features/inventory/pages/product-edit/product-edit.component').then(m => m.ProductEditComponent) },
      {
        path: 'category',
        loadComponent: () => import('./features/inventory/pages/category-list/category-list.component').then(m => m.CategoryListComponent)
      },
      {
        path: 'brand',
        loadComponent: () => import('./features/inventory/pages/brand-list/brand-list.component').then(m => m.BrandListComponent)
      },
      {
        path: 'unit',
        loadComponent: () => import('./features/inventory/pages/unit-list/unit-list.component').then(m => m.UnitListComponent)
      },
      { path: 'ProductUnitOfMeasure', loadComponent: () => import('./features/inventory/pages/product-uom-list/product-uom-list.component').then(m => m.ProductUomListComponent) },
      {
        path: 'batch',
        loadComponent: () => import('./features/inventory/pages/batch-list/batch-list.component').then(m => m.BatchListComponent)
      },
      { path: 'ImportProductImages', loadComponent: () => import('./features/inventory/pages/import-product-images/import-product-images.component').then(m => m.ImportProductImagesComponent) },
      { path: 'product-import', loadComponent: () => import('./features/inventory/pages/import-products/import-products.component').then(m => m.ImportProductsComponent) },
      { path: 'ImportBarcode', loadComponent: () => import('./features/inventory/pages/import-barcodes/import-barcodes.component').then(m => m.ImportBarcodesComponent) },
      { path: 'ProductOptionMapping', loadComponent: () => import('./features/inventory/pages/product-option-mapping/product-option-mapping.component').then(m => m.ProductOptionMappingComponent) },
      { path: 'user-category-bin-mapping', loadComponent: () => import('./features/inventory/pages/user-category-bin-mapping/user-category-bin-mapping.component').then(m => m.UserCategoryBinMappingComponent) },

      // ─── Indent Module ───
      {
        path: 'indent-list',
        loadComponent: () => import('./features/indent/pages/indent-list/indent-list.component').then(m => m.IndentListComponent)
      },
      {
        path: 'indent/add',
        loadComponent: () => import('./features/indent/pages/indent-add/indent-add.component').then(m => m.IndentAddComponent)
      },
      {
        path: 'indent/view/:id',
        loadComponent: () => import('./features/indent/pages/indent-view/indent-view.component').then(m => m.IndentViewComponent)
      },
      {
        path: 'indent/edit/:id',
        loadComponent: () => import('./features/indent/pages/indent-edit/indent-edit.component').then(m => m.IndentEditComponent)
      },
      { path: 'indent-category-approval', loadComponent: () => import('./features/indent/pages/indent-category-approval/indent-category-approval.component').then(m => m.IndentCategoryApprovalComponent) },
      { path: 'mrs-details', loadComponent: () => import('./features/indent/pages/indent-mrs-list/indent-mrs-list.component').then(m => m.IndentMrsListComponent) },
      { path: 'vendor/procurement-details', loadComponent: () => import('./features/indent/pages/procurement-request-list/procurement-request-list.component').then(m => m.ProcurementRequestListComponent) },

      // ─── Purchase Module ───
      {
        path: 'purchase/quotation',
        loadComponent: () => import('./features/purchase/pages/purchase-quotation-list/purchase-quotation-list.component').then(m => m.PurchaseQuotationListComponent)
      },
      {
        path: 'purchase/quotation/add',
        loadComponent: () => import('./features/purchase/pages/purchase-quotation-add/purchase-quotation-add.component').then(m => m.PurchaseQuotationAddComponent)
      },
      {
        path: 'purchase/quotation/view/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-quotation-view/purchase-quotation-view.component').then(m => m.PurchaseQuotationViewComponent)
      },
      {
        path: 'purchase/quotation/edit/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-quotation-edit/purchase-quotation-edit.component').then(m => m.PurchaseQuotationEditComponent)
      },
      {
        path: 'purchase/quotation/order/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-order-quotation-add/purchase-order-quotation-add.component').then(m => m.PurchaseOrderQuotationAddComponent)
      },
      {
        path: 'purchase/order',
        loadComponent: () => import('./features/purchase/pages/purchase-order-list/purchase-order-list.component').then(m => m.default)
      },
      {
        path: 'purchase/order/add',
        loadComponent: () => import('./features/purchase/pages/purchase-order-add/purchase-order-add.component').then(m => m.PurchaseOrderAddComponent)
      },
      {
        path: 'purchase/order/view/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-order-view/purchase-order-view.component').then(m => m.default)
      },
      {
        path: 'purchase/order/edit/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-order-edit/purchase-order-edit.component').then(m => m.PurchaseOrderEditComponent)
      },
      {
        path: 'purchase/invoice',
        loadComponent: () => import('./features/purchase/pages/purchase-invoice-list/purchase-invoice-list.component').then(m => m.PurchaseInvoiceListComponent)
      },
      {
        path: 'purchase/invoice/add',
        loadComponent: () => import('./features/purchase/pages/purchase-invoice-add/purchase-invoice-add.component').then(m => m.PurchaseInvoiceAddComponent)
      },
      {
        path: 'purchase/invoice/view/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-invoice-view/purchase-invoice-view.component').then(m => m.PurchaseInvoiceViewComponent)
      },
      {
        path: 'purchase/invoice/edit/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-invoice-edit/purchase-invoice-edit.component').then(m => m.PurchaseInvoiceEditComponent)
      },
      {
        path: 'purchase/invoice/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-invoice-add/purchase-invoice-add.component').then(m => m.PurchaseInvoiceAddComponent)
      },
      {
        path: 'purchase/return',
        loadComponent: () => import('./features/purchase/pages/purchase-return-list/purchase-return-list.component').then(m => m.PurchaseReturnListComponent)
      },
      {
        path: 'purchase/return/add',
        loadComponent: () => import('./features/purchase/pages/purchase-return-add/purchase-return-add.component').then(m => m.PurchaseReturnAddComponent)
      },
      {
        path: 'purchase/return/view/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-return-view/purchase-return-view.component').then(m => m.PurchaseReturnViewComponent)
      },
      {
        path: 'purchase/return/edit/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-return-edit/purchase-return-edit.component').then(m => m.PurchaseReturnEditComponent)
      },
      {
        path: 'purchase/return/:id',
        loadComponent: () => import('./features/purchase/pages/purchase-return-add/purchase-return-add.component').then(m => m.PurchaseReturnAddComponent)
      },
      { path: 'purchases/payments-made', loadComponent: () => import('./features/accounting/pages/supplier-payment-list/supplier-payment-list.component').then(m => m.SupplierPaymentListComponent) },
      { path: 'purchases/payments-made/add', loadComponent: () => import('./features/accounting/pages/supplier-payment-add/supplier-payment-add.component').then(m => m.SupplierPaymentAddComponent) },
      { path: 'purchases/payments-made/view/:id', loadComponent: () => import('./features/accounting/pages/supplier-payment-view/supplier-payment-view.component').then(m => m.SupplierPaymentViewComponent) },
      { path: 'purchases/payments-made/:id', loadComponent: () => import('./features/accounting/pages/supplier-payment-add/supplier-payment-add.component').then(m => m.SupplierPaymentAddComponent) },
      { path: 'purchases/advance-payments-made', loadComponent: () => import('./features/accounting/pages/supplier-advance-payment-list/supplier-advance-payment-list.component').then(m => m.SupplierAdvancePaymentListComponent) },
      { path: 'purchases/advance-payments-made/add', loadComponent: () => import('./features/accounting/pages/supplier-advance-payment-add/supplier-advance-payment-add.component').then(m => m.SupplierAdvancePaymentAddComponent) },
      { path: 'purchases/advance-payments-made/view/:id', loadComponent: () => import('./features/accounting/pages/supplier-advance-payment-view/supplier-advance-payment-view.component').then(m => m.SupplierAdvancePaymentViewComponent) },
      { path: 'purchases/advance-payments-allocation/:id', loadComponent: () => import('./features/accounting/pages/supplier-advance-payment-allocation/supplier-advance-payment-allocation.component').then(m => m.SupplierAdvancePaymentAllocationComponent) },
      {
        path: 'supplier',
        loadComponent: () => import('./features/accounting/pages/supplier-list/supplier-list.component').then(m => m.SupplierListComponent)
      },
      {
        path: 'supplier/add',
        loadComponent: () => import('./features/accounting/pages/supplier-add/supplier-add.component').then(m => m.SupplierAddComponent)
      },
      {
        path: 'supplier/edit/:id',
        loadComponent: () => import('./features/accounting/pages/supplier-edit/supplier-edit.component').then(m => m.SupplierEditComponent)
      },
      { path: 'supplier-asn-status', loadComponent: () => import('./features/accounting/pages/supplier-asn-status/supplier-asn-status.component').then(m => m.SupplierAsnStatusComponent) },

      // ─── Warehouse Operations ───
      { path: 'gateentry/manage', loadComponent: () => import('./features/warehouse-operations/pages/gate-entry-manage/gate-entry-manage.component').then(m => m.GateEntryManageComponent) },
      { path: 'postedgateentry/manage', loadComponent: () => import('./features/warehouse-operations/pages/posted-gate-entry-list/posted-gate-entry-list.component').then(m => m.PostedGateEntryListComponent) },
      { path: 'qualitycheck/manage', loadComponent: () => import('./features/warehouse-operations/pages/quality-check-manage/quality-check-manage.component').then(m => m.QualityCheckManageComponent) },
      { path: 'postedqualitycheck/manage', loadComponent: () => import('./features/warehouse-operations/pages/posted-quality-check-list/posted-quality-check-list.component').then(m => m.PostedQualityCheckListComponent) },
      { path: 'ReceiptGRN/manage', loadComponent: () => import('./features/warehouse-operations/pages/receipt-grn-manage/receipt-grn-manage.component').then(m => m.ReceiptGrnManageComponent) },
      { path: 'PostedGRN/manage', loadComponent: () => import('./features/warehouse-operations/pages/posted-grn-list/posted-grn-list.component').then(m => m.PostedGrnListComponent), data: { title: 'Posted Warehouse Receipt' } },
      { path: 'gateoutentry/manage', loadComponent: () => import('./features/warehouse-operations/pages/gate-out-manage/gate-out-manage.component').then(m => m.GateOutManageComponent), data: { title: 'Gate Out' } },
      { path: 'product/barcode', loadComponent: () => import('./features/inventory/pages/print-barcode/print-barcode.component').then(m => m.PrintBarcodeComponent), data: { title: 'Print Barcode' } },

      // ─── Sales Module ───
      { path: 'sales/quotation', loadComponent: comingSoon, data: { title: 'Sales Quotation' } },
      { path: 'sales/order', loadComponent: comingSoon, data: { title: 'Sales Order' } },
      {
        path: 'sales/invoice',
        loadComponent: () => import('./features/sales/pages/sales-list/sales-list.component').then(m => m.SalesListComponent)
      },
      { path: 'sales/return', loadComponent: comingSoon, data: { title: 'Sales Return' } },
      { path: 'pos', loadComponent: comingSoon, data: { title: 'POS' } },
      { path: 'groceryPos', loadComponent: comingSoon, data: { title: 'Grocery POS' } },
      { path: 'sales/payments-received', loadComponent: () => import('./features/accounting/pages/payment-in-list/payment-in-list.component').then(m => m.PaymentInListComponent) },
      { path: 'sales/advance-payments-received', loadComponent: comingSoon, data: { title: 'Customer Advance Payment' } },
      {
        path: 'customer',
        loadComponent: () => import('./features/accounting/pages/customer-list/customer-list.component').then(m => m.CustomerListComponent)
      },

      // ─── CRM Module ───
      { path: 'LeadDetails/manage', loadComponent: comingSoon, data: { title: 'Lead Details' } },
      { path: 'LeadActivity/manage', loadComponent: comingSoon, data: { title: 'Lead Activity' } },
      { path: 'department/manage', loadComponent: comingSoon, data: { title: 'Department Master' } },
      { path: 'user-department/manage', loadComponent: comingSoon, data: { title: 'User Department Mapping' } },
      { path: 'SalesTeam/manage', loadComponent: comingSoon, data: { title: 'Sales Team' } },
      { path: 'SalesRepresentative/manage', loadComponent: comingSoon, data: { title: 'Sales Representative' } },
      { path: 'flowdetails/manage', loadComponent: comingSoon, data: { title: 'Sales Flow Details' } },

      // ─── Stock Management ───
      {
        path: 'stock-adjustment',
        loadComponent: () => import('./features/inventory/pages/stock-adjustment-list/stock-adjustment-list.component').then(m => m.StockAdjustmentListComponent),
        data: { title: 'Stock Adjustment' }
      },
      {
        path: 'stock-adjustment/add',
        loadComponent: () => import('./features/inventory/pages/stock-adjustment-add/stock-adjustment-add.component').then(m => m.StockAdjustmentAddComponent),
        data: { title: 'Add Stock Adjustment' }
      },
      {
        path: 'stock-adjustment/view/:id',
        loadComponent: () => import('./features/inventory/pages/stock-adjustment-view/stock-adjustment-view.component').then(m => m.StockAdjustmentViewComponent),
        data: { title: 'View Stock Adjustment' }
      },
      {
        path: 'stock-adjustment/edit/:id',
        loadComponent: () => import('./features/inventory/pages/stock-adjustment-edit/stock-adjustment-edit.component').then(m => m.StockAdjustmentEditComponent),
        data: { title: 'Edit Stock Adjustment' }
      },
      {
        path: 'stock-transfer',
        loadComponent: () => import('./features/inventory/pages/stock-transfer-list/stock-transfer-list.component').then(m => m.StockTransferListComponent),
        data: { title: 'Stock Transfer' }
      },
      {
        path: 'stock-transfer/add',
        loadComponent: () => import('./features/inventory/pages/stock-transfer-add/stock-transfer-add.component').then(m => m.StockTransferAddComponent),
        data: { title: 'Add Stock Transfer' }
      },
      {
        path: 'stock-transfer/edit/:id',
        loadComponent: () => import('./features/inventory/pages/stock-transfer-edit/stock-transfer-edit.component').then(m => m.StockTransferEditComponent),
        data: { title: 'Edit Stock Transfer' }
      },
      {
        path: 'stock-transfer/view/:id',
        loadComponent: () => import('./features/inventory/pages/stock-transfer-view/stock-transfer-view.component').then(m => m.StockTransferViewComponent),
        data: { title: 'View Stock Transfer' }
      },
      {
        path: 'bintobin',
        loadComponent: () => import('./features/inventory/pages/bin-to-bin-list/bin-to-bin-list.component').then(m => m.BinToBinListComponent),
        data: { title: 'Bin To Bin Transfer' }
      },
      {
        path: 'bintobin/add',
        loadComponent: () => import('./features/inventory/pages/bin-to-bin-add/bin-to-bin-add.component').then(m => m.BinToBinAddComponent),
        data: { title: 'Add Bin To Bin Transfer' }
      },
      {
        path: 'bintobin/view/:id',
        loadComponent: () => import('./features/inventory/pages/bin-to-bin-view/bin-to-bin-view.component').then(m => m.BinToBinViewComponent),
        data: { title: 'View Bin To Bin Transfer' }
      },
      {
        path: 'MaterialRequisition',
        loadComponent: () => import('./features/inventory/pages/material-requisition-list/material-requisition-list.component').then(m => m.MaterialRequisitionListComponent),
        data: { title: 'Material Requisition' }
      },
      {
        path: 'MaterialRequisition/add',
        loadComponent: () => import('./features/inventory/pages/material-requisition-add/material-requisition-add.component').then(m => m.MaterialRequisitionAddComponent),
        data: { title: 'Add Material Requisition' }
      },
      {
        path: 'MaterialRequisition/edit/:id',
        loadComponent: () => import('./features/inventory/pages/material-requisition-add/material-requisition-add.component').then(m => m.MaterialRequisitionAddComponent),
        data: { title: 'Edit Material Requisition' }
      },
      {
        path: 'MaterialRequisition/view/:id',
        loadComponent: () => import('./features/inventory/pages/material-requisition-view/material-requisition-view.component').then(m => m.MaterialRequisitionViewComponent),
        data: { title: 'View Material Requisition' }
      },
      {
        path: 'MaterialIssue',
        loadComponent: () => import('./features/inventory/pages/material-issue-list/material-issue-list.component').then(m => m.MaterialIssueListComponent),
        data: { title: 'Material Issue' }
      },
      {
        path: 'MaterialIssue/action/:id',
        loadComponent: () => import('./features/inventory/pages/material-issue-action/material-issue-action.component').then(m => m.MaterialIssueActionComponent),
        data: { title: 'Material Issue Action' }
      },
      {
        path: 'MaterialHistory',
        loadComponent: () => import('./features/inventory/pages/material-history-list/material-history-list.component').then(m => m.MaterialHistoryListComponent),
        data: { title: 'Material History' }
      },
      { path: 'forecast/details', loadComponent: comingSoon, data: { title: 'Forecast Details' } },
      { path: 'forecast/manage', loadComponent: comingSoon, data: { title: 'Forecast' } },

      // ─── Manufacture ───
      { path: 'plan-assembled-item', loadComponent: () => import('./features/manufacture/pages/plan-assembled-item-list/plan-assembled-item-list.component').then(m => m.PlanAssembledItemListComponent), data: { title: 'Plan Service/Assembly Order' } },
      { path: 'plan-assembled-item/add', loadComponent: () => import('./features/manufacture/pages/plan-assembled-item-add/plan-assembled-item-add.component').then(m => m.PlanAssembledItemAddComponent), data: { title: 'Add Plan Service/Assembly Order' } },
      { path: 'plan-assembled-item/view/:id', loadComponent: () => import('./features/manufacture/pages/plan-assembled-item-view/plan-assembled-item-view.component').then(m => m.PlanAssembledItemViewComponent), data: { title: 'View Plan Service/Assembly Order' } },
      { path: 'plan-assembled-item/edit/:id', loadComponent: () => import('./features/manufacture/pages/plan-assembled-item-edit/plan-assembled-item-edit.component').then(m => m.PlanAssembledItemEditComponent), data: { title: 'Edit Plan Service/Assembly Order' } },
      { path: 'assembled-item', loadComponent: () => import('./features/manufacture/pages/release-assembled-item-list/release-assembled-item-list.component').then(m => m.ReleaseAssembledItemListComponent), data: { title: 'Release Service/Assembly Order' } },
      { path: 'assembled-item/view/:id', loadComponent: () => import('./features/manufacture/pages/release-assembled-item-view/release-assembled-item-view.component').then(m => m.ReleaseAssembledItemViewComponent), data: { title: 'View Release Service/Assembly Order' } },
      { path: 'assembled-item/add', loadComponent: () => import('./features/manufacture/pages/assembled-item-add/assembled-item-add.component').then(m => m.AssembledItemAddComponent), data: { title: 'Add Release Service/Assembly Order' } },
      { path: 'assembled-item/edit/:id', loadComponent: () => import('./features/manufacture/pages/assembled-item-edit/assembled-item-edit.component').then(m => m.AssembledItemEditComponent), data: { title: 'Edit Release Service/Assembly Order' } },
      { path: 'bill-material', loadComponent: () => import('./features/inventory/pages/bill-of-material-list/bill-of-material-list.component').then(m => m.BillOfMaterialListComponent), data: { title: 'Bill Of Material' } },
      { path: 'bill-material/add', loadComponent: () => import('./features/inventory/pages/bill-of-material-add/bill-of-material-add.component').then(m => m.BillOfMaterialAddComponent), data: { title: 'Add Bill Of Material' } },
      { path: 'bill-material/edit/:id', loadComponent: () => import('./features/inventory/pages/bill-of-material-edit/bill-of-material-edit.component').then(m => m.BillOfMaterialEditComponent), data: { title: 'Edit Bill Of Material' } },

      // ─── Accounting ───
      { path: 'account/voucher', loadComponent: () => import('./features/accounting/pages/journal-voucher-list/journal-voucher-list.component').then(m => m.JournalVoucherListComponent), data: { title: 'Journal Voucher' } },
      { path: 'account/voucher/add', loadComponent: () => import('./features/accounting/pages/journal-voucher-add/journal-voucher-add.component').then(m => m.JournalVoucherAddComponent), data: { title: 'Add Journal Voucher' } },
      { path: 'account/voucher/edit/:id', loadComponent: () => import('./features/accounting/pages/journal-voucher-edit/journal-voucher-edit.component').then(m => m.JournalVoucherEditComponent), data: { title: 'Edit Journal Voucher' } },
      { path: 'account/voucher/view/:id', loadComponent: () => import('./features/accounting/pages/journal-voucher-view/journal-voucher-view.component').then(m => m.JournalVoucherViewComponent), data: { title: 'View Journal Voucher' } },
      { path: 'account/payment-voucher', loadComponent: () => import('./features/accounting/pages/payment-voucher-list/payment-voucher-list.component').then(m => m.PaymentVoucherListComponent), data: { title: 'Payment Voucher' } },
      { path: 'account/payment-voucher/add', loadComponent: () => import('./features/accounting/pages/payment-voucher-add/payment-voucher-add.component').then(m => m.PaymentVoucherAddComponent), data: { title: 'Add Payment Voucher' } },
      { path: 'account/payment-voucher/edit/:id', loadComponent: () => import('./features/accounting/pages/payment-voucher-edit/payment-voucher-edit.component').then(m => m.PaymentVoucherEditComponent), data: { title: 'Edit Payment Voucher' } },
      { path: 'account/payment-voucher/view/:id', loadComponent: () => import('./features/accounting/pages/payment-voucher-view/payment-voucher-view.component').then(m => m.PaymentVoucherViewComponent), data: { title: 'View Payment Voucher' } },
      { path: 'account/receive-Voucher', loadComponent: () => import('./features/accounting/pages/receive-voucher-list/receive-voucher-list.component').then(m => m.ReceiveVoucherListComponent), data: { title: 'Receive Voucher' } },
      { path: 'account/receive-Voucher/add', loadComponent: () => import('./features/accounting/pages/receive-voucher-add/receive-voucher-add.component').then(m => m.ReceiveVoucherAddComponent), data: { title: 'Add Receive Voucher' } },
      { path: 'account/receive-Voucher/edit/:id', loadComponent: () => import('./features/accounting/pages/receive-voucher-edit/receive-voucher-edit.component').then(m => m.ReceiveVoucherEditComponent), data: { title: 'Edit Receive Voucher' } },
      { path: 'account/receive-Voucher/view/:id', loadComponent: () => import('./features/accounting/pages/receive-voucher-view/receive-voucher-view.component').then(m => m.ReceiveVoucherViewComponent), data: { title: 'View Receive Voucher' } },
      { path: 'account/chart-of-account', loadComponent: () => import('./features/accounting/pages/chart-of-account/chart-of-account.component').then(m => m.ChartOfAccountComponent), data: { title: 'Chart Of Account' } },
      { path: 'account/CashierHandover', loadComponent: () => import('./features/accounting/pages/cashier-handover/cashier-handover.component').then(m => m.CashierHandoverComponent), data: { title: 'Cashier Handover' } },
      { path: 'account/expense-voucher', loadComponent: () => import('./features/accounting/pages/expense-voucher-list/expense-voucher-list.component').then(m => m.ExpenseVoucherListComponent), data: { title: 'Expense Voucher' } },
      { path: 'account/expense-voucher/add', loadComponent: () => import('./features/accounting/pages/expense-voucher-add/expense-voucher-add.component').then(m => m.ExpenseVoucherAddComponent), data: { title: 'Add Expense Voucher' } },
      { path: 'account/expense-voucher/edit/:id', loadComponent: () => import('./features/accounting/pages/expense-voucher-edit/expense-voucher-edit.component').then(m => m.ExpenseVoucherEditComponent), data: { title: 'Edit Expense Voucher' } },
      { path: 'account/expense-voucher/view/:id', loadComponent: () => import('./features/accounting/pages/expense-voucher-view/expense-voucher-view.component').then(m => m.ExpenseVoucherViewComponent), data: { title: 'View Expense Voucher' } },
      { path: 'reconcilation', loadComponent: () => import('./features/accounting/pages/tax-reconciliation/tax-reconciliation.component').then(m => m.TaxReconciliationComponent), data: { title: 'Tax Reconciliation' } },
      { path: 'paymentPage', loadComponent: () => import('./features/accounting/pages/tax-payment/tax-payment.component').then(m => m.TaxPaymentComponent), data: { title: 'Tax Payment' } },
      { path: 'financialPostingGroup', loadComponent: () => import('./features/settings/pages/financial-posting-group-list/financial-posting-group-list.component').then(m => m.FinancialPostingGroupListComponent), data: { title: 'Financial Product Posting Setup' } },
      { path: 'PostingGroupWarehouseMapping', loadComponent: () => import('./features/settings/pages/posting-group-warehouse-mapping/posting-group-warehouse-mapping.component').then(m => m.PostingGroupWarehouseMappingComponent), data: { title: 'Product Posting Group Warehouse Mapping' } },
      { path: 'financialBusinessPostingGroup', loadComponent: () => import('./features/settings/pages/financial-business-posting-group-list/financial-business-posting-group-list.component').then(m => m.FinancialBusinessPostingGroupListComponent), data: { title: 'Financial Business Posting Setup' } },
      { path: 'budget/details/:budgetMasterId/:attributeCategoryNameId', loadComponent: () => import('./features/accounting/pages/budget-edit/budget-edit.component').then(m => m.BudgetEditComponent), data: { title: 'Budget Details' } },
      { path: 'budget/details', loadComponent: () => import('./features/accounting/pages/budget-list/budget-list.component').then(m => m.BudgetListComponent), data: { title: 'Budget' } },

      // ─── Banking ───
      { path: 'bank/bank-reconcilation', loadComponent: () => import('./features/accounting/pages/bank-reconciliation/bank-reconciliation.component').then(m => m.BankReconciliationComponent), data: { title: 'Bank Reconciliation' } },
      { path: 'bank/transaction', loadComponent: () => import('./features/accounting/pages/bank-transaction-list/bank-transaction-list.component').then(m => m.BankTransactionListComponent), data: { title: 'Bank Transaction' } },
      { path: 'bank/transaction/add', loadComponent: () => import('./features/accounting/pages/bank-transaction-add/bank-transaction-add.component').then(m => m.BankTransactionAddComponent), data: { title: 'Add Bank Transaction' } },
      { path: 'bank/transaction/edit/:id', loadComponent: () => import('./features/accounting/pages/bank-transaction-edit/bank-transaction-edit.component').then(m => m.BankTransactionEditComponent), data: { title: 'Edit Bank Transaction' } },
      { path: 'account/cash_bank', loadComponent: () => import('./features/accounting/pages/cash-bank-account/cash-bank-account.component').then(m => m.CashBankAccountComponent), data: { title: 'Cash & Bank Account' } },

      // ─── Warehouse Configuration ───
      {
        path: 'warehouse',
        loadComponent: () => import('./features/inventory/pages/warehouse-list/warehouse-list.component').then(m => m.WarehouseListComponent)
      },
      {
        path: 'ProductWarehouseMapping',
        loadComponent: () => import('./features/inventory/pages/product-warehouse-mapping/product-warehouse-mapping.component').then(m => m.ProductWarehouseMappingComponent)
      },
      {
        path: 'zonemaster/manage',
        loadComponent: () => import('./features/inventory/pages/zone-list/zone-list.component').then(m => m.ZoneListComponent)
      },
      { path: 'bin-manage', loadComponent: () => import('./features/inventory/pages/bin-list/bin-list.component').then(m => m.BinListComponent) },
      {
        path: 'bintype/manage',
        loadComponent: () => import('./features/inventory/pages/bin-type-list/bin-type-list.component').then(m => m.BinTypeListComponent)
      },
      {
        path: 'devicemaster/manage',
        loadComponent: () => import('./features/inventory/pages/device-list/device-list.component').then(m => m.DeviceListComponent)
      },
      {
        path: 'Account/Manage/UserWarehouseMapping',
        loadComponent: () => import('./features/inventory/pages/user-warehouse-mapping/user-warehouse-mapping.component').then(m => m.UserWarehouseMappingComponent)
      },
      {
        path: 'userzonemapping/manage',
        loadComponent: () => import('./features/inventory/pages/user-zone-mapping/user-zone-mapping.component').then(m => m.UserZoneMappingComponent)
      },

      // ─── Resource ───
      {
        path: 'shift/manage',
        loadComponent: () => import('./features/inventory/pages/shift-list/shift-list.component').then(m => m.ShiftListComponent)
      },
      {
        path: 'resourcetype/manage',
        loadComponent: () => import('./features/inventory/pages/resource-type-list/resource-type-list.component').then(m => m.ResourceTypeListComponent)
      },
      { path: 'resource/manage', loadComponent: comingSoon, data: { title: 'Resource' } },
      {
        path: 'tasktype/manage',
        loadComponent: () => import('./features/inventory/pages/task-type-list/task-type-list.component').then(m => m.TaskTypeListComponent)
      },
      { path: 'task/manage', loadComponent: comingSoon, data: { title: 'Task' } },
      { path: 'resourcetaskmapping/manage', loadComponent: comingSoon, data: { title: 'Resource Task Mapping' } },
      { path: 'resource/calendar', loadComponent: comingSoon, data: { title: 'Resource Calendar' } },
      { path: 'resourcebooking/manage', loadComponent: comingSoon, data: { title: 'Resource Appointment Booking' } },

      // ─── Vendor Portal ───
      { path: 'vendor/purchase/quotation', loadComponent: () => import('./features/purchase/pages/vendor-quotation-list/vendor-quotation-list.component').then(m => m.VendorQuotationListComponent) },
      { path: 'vendor/purchase/quotation/add', loadComponent: () => import('./features/purchase/pages/vendor-quotation-add/vendor-quotation-add.component').then(m => m.VendorQuotationAddComponent) },
      { path: 'vendor/purchase/quotation/view/:id', loadComponent: () => import('./features/purchase/pages/purchase-quotation-view/purchase-quotation-view.component').then(m => m.PurchaseQuotationViewComponent) },
      { path: 'vendor/purchase/quotation/edit/:id', loadComponent: () => import('./features/purchase/pages/purchase-quotation-edit/purchase-quotation-edit.component').then(m => m.PurchaseQuotationEditComponent) },
      { path: 'purchase-asn/order', loadComponent: () => import('./features/purchase/pages/vendor-order-list/vendor-order-list.component').then(m => m.VendorOrderListComponent) },
      { path: 'purchase-asn/order/view/:id', loadComponent: () => import('./features/purchase/pages/vendor-order-view/vendor-order-view.component').then(m => m.VendorOrderViewComponent) },
      { path: 'purchase/asn/add', loadComponent: () => import('./features/purchase/pages/purchase-asn-add/purchase-asn-add.component').then(m => m.PurchaseAsnAddComponent) },
      { path: 'purchase/asn/edit/:id', loadComponent: () => import('./features/purchase/pages/purchase-asn-edit/purchase-asn-edit.component').then(m => m.PurchaseAsnEditComponent) },
      { path: 'purchase/asn/view/:id', loadComponent: () => import('./features/purchase/pages/purchase-asn-view/purchase-asn-view.component').then(m => m.PurchaseAsnViewComponent) },
      { path: 'purchase/asn', loadComponent: () => import('./features/purchase/pages/purchase-asn-list/purchase-asn-list.component').then(m => m.PurchaseAsnListComponent) },
      { path: 'purchase-asn/history', loadComponent: () => import('./features/purchase/pages/purchase-asn-history/purchase-asn-history.component').then(m => m.PurchaseAsnHistoryComponent) },
      { path: 'vendor/purchase/invoice', loadComponent: () => import('./features/purchase/pages/vendor-invoice-list/vendor-invoice-list.component').then(m => m.VendorInvoiceListComponent) },
      { path: 'vendor/purchase/invoice/add', loadComponent: () => import('./features/purchase/pages/purchase-invoice-add/purchase-invoice-add.component').then(m => m.PurchaseInvoiceAddComponent) },
      { path: 'vendor/purchase/invoice/view/:id', loadComponent: () => import('./features/purchase/pages/vendor-invoice-view/vendor-invoice-view.component').then(m => m.VendorInvoiceViewComponent) },

      // ─── Payroll ───
      { path: 'payroll/employee-checkIn', loadComponent: () => import('./features/payroll/pages/employee-checkin/employee-checkin.component').then(m => m.EmployeeCheckInComponent) },
      { path: 'payroll/employee-missedCheckInList', loadComponent: () => import('./features/payroll/pages/employee-missed-list/employee-missed-list.component').then(m => m.EmployeeMissedListComponent) },
      { path: 'payroll/employee-missedCheckIn', loadComponent: () => import('./features/payroll/pages/employee-missed-manage/employee-missed-manage.component').then(m => m.EmployeeMissedManageComponent) },
      { path: 'payroll/employee/add', loadComponent: () => import('./features/payroll/pages/employee-add/employee-add.component').then(m => m.EmployeeAddComponent) },
      { path: 'payroll/employee/edit/:id', loadComponent: () => import('./features/payroll/pages/employee-edit/employee-edit.component').then(m => m.EmployeeEditComponent) },
      { path: 'payroll/employee', loadComponent: () => import('./features/payroll/pages/employee-list/employee-list.component').then(m => m.EmployeeListComponent) },
      {
        path: 'payroll/designation',
        loadComponent: () => import('./features/settings/pages/designation-list/designation-list.component').then(m => m.DesignationListComponent)
      },
      {
        path: 'payroll/payhead',
        loadComponent: () => import('./features/settings/pages/payhead-list/payhead-list.component').then(m => m.PayheadListComponent)
      },
      { path: 'payroll/salary-package/add', loadComponent: () => import('./features/payroll/pages/salary-package-add/salary-package-add.component').then(m => m.SalaryPackageAddComponent) },
      { path: 'payroll/salary-package/edit/:id', loadComponent: () => import('./features/payroll/pages/salary-package-edit/salary-package-edit.component').then(m => m.SalaryPackageEditComponent) },
      { path: 'payroll/salary-package', loadComponent: () => import('./features/payroll/pages/salary-package-list/salary-package-list.component').then(m => m.SalaryPackageListComponent) },
      { path: 'payroll/attendance', loadComponent: () => import('./features/payroll/pages/attendance/attendance.component').then(m => m.AttendanceComponent) },
      { path: 'payroll/daily-salary/add', loadComponent: () => import('./features/payroll/pages/daily-salary-add/daily-salary-add.component').then(m => m.DailySalaryAddComponent) },
      { path: 'payroll/daily-salary', loadComponent: () => import('./features/payroll/pages/daily-salary-list/daily-salary-list.component').then(m => m.DailySalaryListComponent) },
      { path: 'payroll/monthly-setting/add', loadComponent: () => import('./features/payroll/pages/monthly-setting-add/monthly-setting-add.component').then(m => m.MonthlySettingAddComponent) },
      { path: 'payroll/monthly-setting', loadComponent: () => import('./features/payroll/pages/monthly-setting-list/monthly-setting-list.component').then(m => m.MonthlySettingListComponent) },
      { path: 'payroll/advance-payment/add', loadComponent: () => import('./features/payroll/pages/payroll-advance-payment-add/payroll-advance-payment-add.component').then(m => m.PayrollAdvancePaymentAddComponent) },
      { path: 'payroll/advance-payment/edit/:id', loadComponent: () => import('./features/payroll/pages/payroll-advance-payment-edit/payroll-advance-payment-edit.component').then(m => m.PayrollAdvancePaymentEditComponent) },
      { path: 'payroll/advance-payment', loadComponent: () => import('./features/payroll/pages/payroll-advance-payment-list/payroll-advance-payment-list.component').then(m => m.PayrollAdvancePaymentListComponent) },
      { path: 'payroll/bonus-deduction/add', loadComponent: () => import('./features/payroll/pages/bonus-deduction-add/bonus-deduction-add.component').then(m => m.BonusDeductionAddComponent) },
      { path: 'payroll/bonus-deduction/edit/:id', loadComponent: () => import('./features/payroll/pages/bonus-deduction-edit/bonus-deduction-edit.component').then(m => m.BonusDeductionEditComponent) },
      { path: 'payroll/bonus-deduction', loadComponent: () => import('./features/payroll/pages/bonus-deduction-list/bonus-deduction-list.component').then(m => m.BonusDeductionListComponent) },
      { path: 'payroll/salary-voucher/add', loadComponent: () => import('./features/payroll/pages/salary-voucher-add/salary-voucher-add.component').then(m => m.SalaryVoucherAddComponent) },
      { path: 'payroll/salary-voucher', loadComponent: () => import('./features/payroll/pages/salary-voucher-list/salary-voucher-list.component').then(m => m.SalaryVoucherListComponent) },
      { path: 'payroll/employee/category-master', loadComponent: () => import('./features/payroll/pages/employee-category-list/employee-category-list.component').then(m => m.EmployeeCategoryListComponent) },
      { path: 'payroll/employee/workshift-master', loadComponent: () => import('./features/payroll/pages/workshift-master-list/workshift-master-list.component').then(m => m.WorkshiftMasterListComponent) },
      { path: 'payroll/employee/work-week-pattern', loadComponent: () => import('./features/payroll/pages/work-week-pattern-list/work-week-pattern-list.component').then(m => m.WorkWeekPatternListComponent) },
      { path: 'payroll/employee/leave-type', loadComponent: () => import('./features/payroll/pages/leave-type-list/leave-type-list.component').then(m => m.LeaveTypeListComponent) },
      { path: 'payroll/employee/leave-rules', loadComponent: () => import('./features/payroll/pages/leave-rules-list/leave-rules-list.component').then(m => m.LeaveRulesListComponent) },
      { path: 'payroll/employee/leave-balance', loadComponent: () => import('./features/payroll/pages/leave-balance-list/leave-balance-list.component').then(m => m.LeaveBalanceListComponent) },
      { path: 'payroll/employee/holidays-master', loadComponent: () => import('./features/payroll/pages/holiday-master-list/holiday-master-list.component').then(m => m.HolidayMasterListComponent) },
      { path: 'payroll/employee/shift-schedule', loadComponent: () => import('./features/payroll/pages/shift-schedule-list/shift-schedule-list.component').then(m => m.ShiftScheduleListComponent) },
      { path: 'payroll/employee/attendance-rules', loadComponent: () => import('./features/payroll/pages/attendance-rule-list/attendance-rule-list.component').then(m => m.AttendanceRuleListComponent) },
      { path: 'payroll/employee-leaveApplication', loadComponent: () => import('./features/payroll/pages/leave-application-form/leave-application-form.component').then(m => m.LeaveApplicationFormComponent) },
      { path: 'payroll/employee-leaveApplicationList', loadComponent: () => import('./features/payroll/pages/leave-application-list/leave-application-list.component').then(m => m.LeaveApplicationListComponent) },
      { path: 'payroll/my-attendance', loadComponent: () => import('./features/payroll/pages/attendance/attendance.component').then(m => m.AttendanceComponent) },

      // ─── Reports ───
      { path: 'reports', loadComponent: () => import('./features/reports/pages/report-list/report-list.component').then(m => m.ReportListComponent) },
      { path: 'report/day-book', loadComponent: () => import('./features/reports/pages/day-book-report/day-book-report.component').then(m => m.DayBookReportComponent) },
      { path: 'report/cash-book', loadComponent: () => import('./features/reports/pages/cash-book-report/cash-book-report.component').then(m => m.CashBookReportComponent) },
      { path: 'report/bank-book', loadComponent: () => import('./features/reports/pages/bank-book-report/bank-book-report.component').then(m => m.BankBookReportComponent) },
      { path: 'report/trial-balance', loadComponent: () => import('./features/reports/pages/trial-balance-report/trial-balance-report.component').then(m => m.TrialBalanceReportComponent) },
      { path: 'report/ledger', loadComponent: () => import('./features/reports/pages/ledger-report/ledger-report.component').then(m => m.LedgerReportComponent) },
      { path: 'report/balance-sheet', loadComponent: () => import('./features/reports/pages/balance-sheet-report/balance-sheet-report.component').then(m => m.BalanceSheetReportComponent) },
      { path: 'report/profit-loss', loadComponent: () => import('./features/reports/pages/profit-loss-report/profit-loss-report.component').then(m => m.ProfitLossReportComponent) },
      { path: 'report/ledger-statement', loadComponent: () => import('./features/reports/pages/ledger-statement-report/ledger-statement-report.component').then(m => m.LedgerStatementReportComponent) },
      { path: 'report/ledger-aging', loadComponent: () => import('./features/reports/pages/ledger-aging-report/ledger-aging-report.component').then(m => m.LedgerAgingReportComponent) },
      { path: 'report/purchase-supplier', loadComponent: () => import('./features/reports/pages/purchase-supplier-report/purchase-supplier-report.component').then(m => m.PurchaseSupplierReportComponent) },
      { path: 'report/purchase-item', loadComponent: () => import('./features/reports/pages/purchase-item-report/purchase-item-report.component').then(m => m.PurchaseItemReportComponent) },
      { path: 'report/sales-customer', loadComponent: () => import('./features/reports/pages/sales-customer-report/sales-customer-report.component').then(m => m.SalesCustomerReportComponent) },
      { path: 'report/sales-item', loadComponent: () => import('./features/reports/pages/sales-item-report/sales-item-report.component').then(m => m.SalesItemReportComponent) },
      { path: 'report/stock', loadComponent: () => import('./features/reports/pages/stock-report/stock-report.component').then(m => m.StockReportComponent) },
      { path: 'report/stock-details', loadComponent: () => import('./features/reports/pages/stock-details-report/stock-details-report.component').then(m => m.StockDetailsReportComponent) },
      { path: 'report/inventory-ledger', loadComponent: () => import('./features/reports/pages/inventory-ledger-report/inventory-ledger-report.component').then(m => m.InventoryLedgerReportComponent) },
      { path: 'report/stock-aging', loadComponent: () => import('./features/reports/pages/stock-aging-report/stock-aging-report.component').then(m => m.StockAgingReportComponent) },
      { path: 'report/stock-operation', loadComponent: () => import('./features/reports/pages/stock-operation-report/stock-operation-report.component').then(m => m.StockOperationReportComponent) },
      { path: 'report/stock-operation-barcode', loadComponent: () => import('./features/reports/pages/stock-operation-barcode-report/stock-operation-barcode-report.component').then(m => m.StockOperationBarcodeReportComponent) },
      { path: 'report/top-profit-sku', loadComponent: () => import('./features/reports/pages/top-profit-sku-report/top-profit-sku-report.component').then(m => m.TopProfitSkuReportComponent) },
      { path: 'report/customer-receivable', loadComponent: () => import('./features/reports/pages/customer-receivable-report/customer-receivable-report.component').then(m => m.CustomerReceivableReportComponent) },
      { path: 'report/customer-aging', loadComponent: () => import('./features/reports/pages/customer-aging-report/customer-aging-report.component').then(m => m.CustomerAgingReportComponent) },
      { path: 'report/customer-statement', loadComponent: () => import('./features/reports/pages/customer-statement-report/customer-statement-report.component').then(m => m.CustomerStatementReportComponent) },
      { path: 'report/supplier-payable', loadComponent: () => import('./features/reports/pages/supplier-payable-report/supplier-payable-report.component').then(m => m.SupplierPayableReportComponent) },
      { path: 'report/vendor-aging', loadComponent: () => import('./features/reports/pages/vendor-aging-report/vendor-aging-report.component').then(m => m.VendorAgingReportComponent) },
      { path: 'report/vendor-statement', loadComponent: () => import('./features/reports/pages/vendor-statement-report/vendor-statement-report.component').then(m => m.VendorStatementReportComponent) },
      { path: 'report/monthly-salary', loadComponent: () => import('./features/reports/pages/monthly-salary-report/monthly-salary-report.component').then(m => m.MonthlySalaryReportComponent) },
      { path: 'report/advance-payment', loadComponent: () => import('./features/reports/pages/advance-payment-report/advance-payment-report.component').then(m => m.AdvancePaymentReportComponent) },
      { path: 'report/bonus-deduction', loadComponent: () => import('./features/reports/pages/bonus-deduction-report/bonus-deduction-report.component').then(m => m.BonusDeductionReportComponent) },
      { path: 'dynamic-reports', loadComponent: () => import('./features/reports/pages/dynamic-report-list/dynamic-report-list.component').then(m => m.DynamicReportListComponent) },
      { path: 'dynamic-reports/view', loadComponent: () => import('./features/reports/pages/dynamic-report-view/dynamic-report-view.component').then(m => m.DynamicReportViewComponent) },

      // ─── Manage Attributes ───
      { path: 'AttributeMaster', loadComponent: () => import('./features/settings/pages/attribute-master-list/attribute-master-list.component').then(m => m.AttributeMasterListComponent), data: { title: 'Attribute Master' } },
      { path: 'AttributeValues', loadComponent: () => import('./features/settings/pages/attribute-values-list/attribute-values-list.component').then(m => m.AttributeValuesListComponent), data: { title: 'Attribute Values' } },
      { path: 'AttributeCategoryList', loadComponent: () => import('./features/settings/pages/attribute-category-list/attribute-category-list.component').then(m => m.AttributeCategoryListComponent), data: { title: 'Attribute Category' } },
      { path: 'AttributeDimensionList', loadComponent: () => import('./features/settings/pages/attribute-dimension-list/attribute-dimension-list.component').then(m => m.AttributeDimensionListComponent), data: { title: 'Attribute Dimension' } },
      { path: 'AttributeProccessMapping', loadComponent: () => import('./features/settings/pages/attribute-process-mapping/attribute-process-mapping.component').then(m => m.AttributeProcessMappingComponent), data: { title: 'Process Attribute Mapping' } },

      // ─── Migration ───
      { path: 'purchase/order-migration', loadComponent: comingSoon, data: { title: 'Purchase Order Migration' } },
      { path: 'purchase/invoice-migration', loadComponent: comingSoon, data: { title: 'Purchase Invoice Migration' } },
      { path: 'purchase/payment-migration', loadComponent: comingSoon, data: { title: 'Purchase Payment Migration' } },
      { path: 'purchase/invoice-return-migration', loadComponent: comingSoon, data: { title: 'Purchase Return Migration' } },
      { path: 'sales/order-migration', loadComponent: comingSoon, data: { title: 'Sale Order Migration' } },
      { path: 'sales/invoice-migration', loadComponent: comingSoon, data: { title: 'Sale Invoice Migration' } },
      { path: 'sales/payment-migration', loadComponent: comingSoon, data: { title: 'Sale Payment Migration' } },
      { path: 'sales/invoice-return-migration', loadComponent: comingSoon, data: { title: 'Sale Return Migration' } },

      // ─── Settings ───
      {
        path: 'company',
        loadComponent: () => import('./features/settings/pages/company-list/company-list.component').then(m => m.CompanyListComponent)
      },
      {
        path: 'UserCompanyMapping',
        loadComponent: () => import('./features/settings/pages/user-company-mapping/user-company-mapping.component').then(m => m.UserCompanyMappingComponent)
      },
      {
        path: 'UserReportMapping',
        loadComponent: () => import('./features/settings/pages/user-report-mapping/user-report-mapping.component').then(m => m.UserReportMappingComponent)
      },
      {
        path: 'currency',
        loadComponent: () => import('./features/settings/pages/currency-list/currency-list.component').then(m => m.CurrencyListComponent)
      },
      {
        path: 'financial-year',
        loadComponent: () => import('./features/settings/pages/financial-year-list/financial-year-list.component').then(m => m.FinancialYearListComponent)
      },
      {
        path: 'invoice-setting',
        loadComponent: () => import('./features/settings/pages/invoice-setting-list/invoice-setting-list.component').then(m => m.InvoiceSettingListComponent)
      },
      {
        path: 'PaymentMethods',
        loadComponent: () => import('./features/settings/pages/payment-methods-list/payment-methods-list.component').then(m => m.PaymentMethodsListComponent)
      },
      {
        path: 'RegionMaster',
        loadComponent: () => import('./features/settings/pages/region-list/region-list.component').then(m => m.RegionListComponent)
      },
      {
        path: 'CountryMaster',
        loadComponent: () => import('./features/settings/pages/country-list/country-list.component').then(m => m.CountryListComponent)
      },
      {
        path: 'StateMaster',
        loadComponent: () => import('./features/settings/pages/state-list/state-list.component').then(m => m.StateListComponent)
      },
      {
        path: 'TaxArea',
        loadComponent: () => import('./features/settings/pages/tax-area-list/tax-area-list.component').then(m => m.TaxAreaListComponent)
      },
      {
        path: 'CommonMaster',
        loadComponent: () => import('./features/settings/pages/common-master-list/common-master-list.component').then(m => m.CommonMasterListComponent)
      },
      {
        path: 'tax',
        loadComponent: () => import('./features/settings/pages/tax-list/tax-list.component').then(m => m.TaxListComponent)
      },
      {
        path: 'TaxCalculateMaster',
        loadComponent: () => import('./features/settings/pages/tax-calculate-list/tax-calculate-list.component').then(m => m.TaxCalculateListComponent)
      },
      {
        path: 'MembershipPage',
        loadComponent: () => import('./features/settings/pages/membership-list/membership-list.component').then(m => m.MembershipListComponent)
      },
      {
        path: 'ExpenseMasterList',
        loadComponent: () => import('./features/settings/pages/expense-master-list/expense-master-list.component').then(m => m.ExpenseMasterListComponent)
      },
      {
        path: 'SalePurchPersonMaster',
        loadComponent: () => import('./features/settings/pages/sale-purch-person-list/sale-purch-person-list.component').then(m => m.SalePurchPersonListComponent)
      },
      {
        path: 'TDSTCSMaster',
        loadComponent: () => import('./features/settings/pages/tds-tcs-list/tds-tcs-list.component').then(m => m.TdsTcsListComponent)
      },
      { path: 'userpartymapping/manage', loadComponent: () => import('./features/settings/pages/user-party-mapping/user-party-mapping.component').then(m => m.UserPartyMappingComponent), data: { title: 'User Party Mapping' } },

      // ─── My Account ───
      { path: 'role', loadComponent: () => import('./features/settings/pages/role-list/role-list.component').then(m => m.RoleListComponent) },
      { path: 'role/permissions/:id', loadComponent: () => import('./features/settings/pages/role-permission/role-permission.component').then(m => m.RolePermissionComponent) },
      { path: 'user', loadComponent: () => import('./features/settings/pages/user-list/user-list.component').then(m => m.UserListComponent) },
      { path: 'profile', loadComponent: () => import('./features/account/pages/profile/profile.component').then(m => m.ProfileComponent) },
      { path: 'change-password', loadComponent: () => import('./features/account/pages/change-password/change-password.component').then(m => m.ChangePasswordComponent) },

      // ─── Subscriptions (matches Blazor Membersubscriptionpage.razor + Paymentgetwaypages.razor) ───
      {
        path: 'active_subscription',
        loadComponent: () => import('./features/subscription/pages/my-subscription/my-subscription.component').then(m => m.MySubscriptionComponent)
      },
      {
        path: 'payment-gateways',
        loadComponent: () => import('./features/subscription/pages/payment-gateways/payment-gateways.component').then(m => m.PaymentGatewaysComponent)
      },
      {
        path: 'view-invoices',
        loadComponent: () => import('./features/subscription/pages/view-invoices/view-invoices.component').then(m => m.ViewInvoicesComponent)
      },

      // ─── Vendor Management (admin) ───
      {
        path: 'vendor-management/flows',
        loadComponent: () => import('./features/vendor-management/pages/flow-list/flow-list.component').then(m => m.FlowListComponent)
      },
      {
        path: 'vendor-management/invites',
        loadComponent: () => import('./features/vendor-management/pages/vendor-invite/vendor-invite.component').then(m => m.VendorInviteComponent)
      },
      {
        path: 'vendor-management/status',
        loadComponent: () => import('./features/vendor-management/pages/vendor-invite-status/vendor-invite-status.component').then(m => m.VendorInviteStatusComponent)
      },

      // ─── Catch-all for unregistered routes ───
      {
        path: '**',
        loadComponent: () => import('./shared/pages/not-found/not-found.component').then(m => m.NotFoundComponent)
      }
    ]
  },

  // SuperAdmin routes (SaaS) — matches Blazor MainLayout.razor (strRole=="SuperAdmin")
  // superAdminGuard blocks non-SuperAdmin from accessing /saas/* (redirects to /app/dashboard)
  {
    path: 'saas',
    canActivate: [authGuard, superAdminGuard],
    loadComponent: () => import('./layout/saas-layout/saas-layout.component').then(m => m.SaasLayoutComponent),
    children: [
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/pages/saas-dashboard/saas-dashboard.component').then(m => m.SaasDashboardComponent)
      },
      // ─── SaaS Pages (match SaasNav.razor) ───
      { path: 'package', loadComponent: comingSoon, data: { title: 'All Packages' } },
      { path: 'users', loadComponent: comingSoon, data: { title: 'All Users' } },
      { path: 'user/add', loadComponent: comingSoon, data: { title: 'Add User' } },
      { path: 'subscription_payments', loadComponent: comingSoon, data: { title: 'Payment History' } },
      { path: 'payment-gateways', loadComponent: comingSoon, data: { title: 'Payment Gateways' } },
      { path: 'default_pages', loadComponent: comingSoon, data: { title: 'Default Pages' } },
      { path: 'custom-pages', loadComponent: comingSoon, data: { title: 'Custom Pages' } },
      { path: 'faq', loadComponent: comingSoon, data: { title: 'Manage FAQ' } },
      { path: 'features', loadComponent: comingSoon, data: { title: 'Manage Features' } },
      { path: 'testimonials', loadComponent: comingSoon, data: { title: 'Manage Testimonials' } },
      { path: 'blog', loadComponent: comingSoon, data: { title: 'Blog Posts' } },
      { path: 'SetupMaster-Page', loadComponent: comingSoon, data: { title: 'Setup Master' } },
      { path: 'role-permission', loadComponent: comingSoon, data: { title: 'Role Permission' } },
      { path: 'dynamic-report-config', loadComponent: comingSoon, data: { title: 'Dynamic Report Config' } },
      { path: 'dynamic-report-mapping', loadComponent: comingSoon, data: { title: 'Dynamic Report Mapping' } },
      { path: 'dynamic-template-mapping', loadComponent: comingSoon, data: { title: 'Dynamic Template Mapping' } },
      { path: 'page-master', loadComponent: comingSoon, data: { title: 'Page Master' } },
      { path: 'business-type', loadComponent: comingSoon, data: { title: 'Business Type' } },
      { path: 'contact-message', loadComponent: comingSoon, data: { title: 'Contact Messages' } },
      { path: 'general-setting', loadComponent: comingSoon, data: { title: 'General Setting' } },
      { path: 'user/view-reports', loadComponent: comingSoon, data: { title: 'User Reports' } },
      { path: 'user/view-Dashboard', loadComponent: comingSoon, data: { title: 'User Dashboard' } },
      { path: 'profile', loadComponent: comingSoon, data: { title: 'My Profile' } },
      { path: 'change-password', loadComponent: comingSoon, data: { title: 'Change Password' } },
      {
        path: '**',
        loadComponent: () => import('./shared/pages/not-found/not-found.component').then(m => m.NotFoundComponent)
      }
    ]
  },

  // Standalone pages
  {
    path: 'unauthorized',
    loadComponent: () => import('./shared/pages/unauthorized/unauthorized.component').then(m => m.UnauthorizedComponent)
  },
  {
    path: 'server-unavailable',
    loadComponent: () => import('./shared/pages/server-unavailable/server-unavailable.component').then(m => m.ServerUnavailableComponent)
  },

  // Public vendor registration (no auth required)
  {
    path: 'vendor-register/:inviteCode',
    loadComponent: () => import('./features/vendor-management/pages/vendor-register/vendor-register.component').then(m => m.VendorRegisterComponent)
  },

  // Public vendor application status tracking (no auth required)
  {
    path: 'vendor-track/:token',
    loadComponent: () => import('./features/vendor-management/pages/vendor-track-status/vendor-track-status.component').then(m => m.VendorTrackStatusComponent)
  },
  {
    path: 'vendor-track',
    loadComponent: () => import('./features/vendor-management/pages/vendor-track-status/vendor-track-status.component').then(m => m.VendorTrackStatusComponent)
  },
  {
    path: '**',
    loadComponent: () => import('./shared/pages/not-found/not-found.component').then(m => m.NotFoundComponent)
  }
];
