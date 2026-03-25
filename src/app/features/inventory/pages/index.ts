import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <div class="row align-items-center">
          <div class="col">
            <h1 class="page-title">Products</h1>
          </div>
          <div class="col-auto">
            <button class="btn btn-primary" routerLink="/app/products/add">
              <i class="fas fa-plus me-2"></i> New Product
            </button>
          </div>
        </div>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Product List Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class ProductListComponent {}

@Component({
  selector: 'app-product-add',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <h1 class="page-title">Add Product</h1>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Product Add Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class ProductAddComponent {}

@Component({
  selector: 'app-product-edit',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <h1 class="page-title">Edit Product</h1>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Product Edit Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class ProductEditComponent {}

@Component({
  selector: 'app-stock-list',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <h1 class="page-title">Stock List</h1>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Stock List Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class StockListComponent {}

@Component({
  selector: 'app-warehouse-list',
  standalone: true,
  imports: [CommonModule, RouterModule],
  template: `
    <div class="container-fluid">
      <div class="page-header mb-4">
        <h1 class="page-title">Warehouse List</h1>
      </div>
      <div class="card">
        <div class="card-body">
          <p class="text-muted">Warehouse List Component - Under Development</p>
        </div>
      </div>
    </div>
  `
})
export class WarehouseListComponent {}
