import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-customer-list',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <div class="row align-items-center">
          <div class="col">
            <h1 class="page-title">Customers</h1>
          </div>
          <div class="col-auto">
            <button class="btn btn-primary" routerLink="/app/customers/add">
              <i class="fas fa-plus me-2"></i> New Customer
            </button>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Customer List Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class CustomerListComponent {}

@Component({
  selector: 'app-customer-add',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <h1 class="page-title">Add Customer</h1>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Customer Add Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class CustomerAddComponent {}

@Component({
  selector: 'app-customer-edit',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <h1 class="page-title">Edit Customer</h1>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Customer Edit Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class CustomerEditComponent {}

@Component({
  selector: 'app-payment-in-list',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <h1 class="page-title">Payment In</h1>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Payment In List Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class PaymentInListComponent {}

@Component({
  selector: 'app-supplier-payment-list-placeholder',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <h1 class="page-title">Supplier Payment</h1>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Supplier Payment List Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class SupplierPaymentListPlaceholderComponent {}
