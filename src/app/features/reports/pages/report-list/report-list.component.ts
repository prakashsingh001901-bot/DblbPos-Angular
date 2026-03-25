import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { PermissionService } from '@core/services/permission.service';

interface ReportLink {
  label: string;
  route: string;
  formName: string;
  icon: string;
}

interface ReportCategory {
  title: string;
  settingType: string;
  icon: string;
  color: string;
  links: ReportLink[];
}

@Component({
  selector: 'app-report-list',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './report-list.component.html',
  styleUrls: ['./report-list.component.scss']
})
export class ReportListComponent implements OnInit {
  categories: ReportCategory[] = [];

  constructor(public permissions: PermissionService) {}

  ngOnInit(): void {
    this.buildCategories();
  }

  private buildCategories(): void {
    this.categories = [
      {
        title: 'Accounting & Finance',
        settingType: 'Reports-Accounting & Finance',
        icon: 'fas fa-calculator',
        color: '#4f46e5',
        links: [
          { label: 'Day Book', route: '/app/report/day-book', formName: 'Day Book', icon: 'fas fa-book' },
          { label: 'Cash Book', route: '/app/report/cash-book', formName: 'Cash Book', icon: 'fas fa-money-bill-wave' },
          { label: 'Bank Book', route: '/app/report/bank-book', formName: 'Bank Book', icon: 'fas fa-university' },
          { label: 'Trial Balance', route: '/app/report/trial-balance', formName: 'Trial Balance', icon: 'fas fa-balance-scale' },
          { label: 'Ledger', route: '/app/report/ledger', formName: 'Ledger', icon: 'fas fa-file-invoice' },
          { label: 'Balance Sheet', route: '/app/report/balance-sheet', formName: 'Balance Sheet', icon: 'fas fa-chart-pie' },
          { label: 'Profit And Loss', route: '/app/report/profit-loss', formName: 'Profit And Loss', icon: 'fas fa-chart-line' },
          { label: 'Ledger Statement', route: '/app/report/ledger-statement', formName: 'Ledger Statement', icon: 'fas fa-file-alt' },
          { label: 'Ledger Aging', route: '/app/report/ledger-aging', formName: 'Ledger Aging', icon: 'fas fa-hourglass-half' }
        ]
      },
      {
        title: 'Purchase Reports',
        settingType: 'Reports-Purchase Reports',
        icon: 'fas fa-shopping-cart',
        color: '#0891b2',
        links: [
          { label: 'Purchase (Supplier Wise)', route: '/app/report/purchase-supplier', formName: 'Purchase (Supplier Wise)', icon: 'fas fa-truck' },
          { label: 'Purchase (Item Wise)', route: '/app/report/purchase-item', formName: 'Purchase (Item Wise)', icon: 'fas fa-box' }
        ]
      },
      {
        title: 'Sales Reports',
        settingType: 'Reports-Sales Reports',
        icon: 'fas fa-chart-bar',
        color: '#059669',
        links: [
          { label: 'Sale (Customer Wise)', route: '/app/report/sales-customer', formName: 'Sale (Customer Wise)', icon: 'fas fa-user-tie' },
          { label: 'Sale (Item Wise)', route: '/app/report/sales-item', formName: 'Sale (Item Wise)', icon: 'fas fa-box-open' }
        ]
      },
      {
        title: 'Inventory Management',
        settingType: 'Reports- Inventory Management',
        icon: 'fas fa-warehouse',
        color: '#d97706',
        links: [
          { label: 'Stock Summary', route: '/app/report/stock', formName: 'Stock Summary', icon: 'fas fa-boxes' },
          { label: 'Stock Details', route: '/app/report/stock-details', formName: 'Stock Details', icon: 'fas fa-list-ul' },
          { label: 'Stock Ledger', route: '/app/report/inventory-ledger', formName: 'Stock Ledger', icon: 'fas fa-clipboard-list' },
          { label: 'Stock Aging', route: '/app/report/stock-aging', formName: 'Stock Aging', icon: 'fas fa-clock' },
          { label: 'Stock Operation Details', route: '/app/report/stock-operation', formName: 'Stock Operation Details', icon: 'fas fa-exchange-alt' },
          { label: 'Stock Operation Details With BarCode', route: '/app/report/stock-operation-barcode', formName: 'Stock Operation Details With BarCode', icon: 'fas fa-barcode' },
          { label: 'Top Profitable SKUs', route: '/app/report/top-profit-sku', formName: 'Top Profitable SKUs', icon: 'fas fa-trophy' }
        ]
      },
      {
        title: 'Receivable',
        settingType: 'Reports-Receivable',
        icon: 'fas fa-hand-holding-usd',
        color: '#7c3aed',
        links: [
          { label: 'Customer Receivable Summary', route: '/app/report/customer-receivable', formName: 'Customer Receivable Summary', icon: 'fas fa-file-invoice-dollar' },
          { label: 'Customer Ledger Aging', route: '/app/report/customer-aging', formName: 'Customer Ledger Aging', icon: 'fas fa-hourglass-end' },
          { label: 'Customer Statement', route: '/app/report/customer-statement', formName: 'Customer Statement', icon: 'fas fa-receipt' }
        ]
      },
      {
        title: 'Payable',
        settingType: 'Reports- Payable',
        icon: 'fas fa-file-invoice-dollar',
        color: '#dc2626',
        links: [
          { label: 'Supplier Payable Summary', route: '/app/report/supplier-payable', formName: 'Supplier Payable Summary', icon: 'fas fa-file-invoice' },
          { label: 'Vendor Aging', route: '/app/report/vendor-aging', formName: 'Vendor Aging', icon: 'fas fa-hourglass-start' },
          { label: 'Vendor Statement', route: '/app/report/vendor-statement', formName: 'Vendor Statement', icon: 'fas fa-receipt' }
        ]
      },
      {
        title: 'Payroll',
        settingType: 'Reports- Payroll',
        icon: 'fas fa-users',
        color: '#be185d',
        links: [
          { label: 'Monthly Salary', route: '/app/report/monthly-salary', formName: 'Monthly Salary', icon: 'fas fa-money-check-alt' },
          { label: 'Advance Payment', route: '/app/report/advance-payment', formName: 'Advance Payment', icon: 'fas fa-hand-holding-usd' },
          { label: 'Bonus Deduction', route: '/app/report/bonus-deduction', formName: 'Bonus Deduction', icon: 'fas fa-percentage' }
        ]
      },
      {
        title: 'Dynamic Reports',
        settingType: 'Reports-Dynamic',
        icon: 'fas fa-cogs',
        color: '#6366f1',
        links: [
          { label: 'Dynamic Reports', route: '/app/dynamic-reports', formName: 'Dynamic Reports', icon: 'fas fa-chart-bar' }
        ]
      }
    ];
  }

  hasCategory(settingType: string): boolean {
    return true; // All categories visible — individual links gated by permission
  }
}
