import { Injectable } from '@angular/core';
import { Observable, timer } from 'rxjs';
import { retry, timeout } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';

/**
 * Bank Transaction Service — matches Blazor IBankTransaction for BankTransaction CRUD.
 * All endpoints map to BankTransactionController.cs in the API.
 */
@Injectable({ providedIn: 'root' })
export class BankTransactionService {
  private readonly base = '/BankTransaction';

  constructor(private api: ApiService) {}

  /** List all bank transactions */
  getAll(): Observable<any> {
    return this.api.get<any>(`${this.base}/list`);
  }

  /** Get by ID */
  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get form lookups — cashOrBank, invoiceSetting, company */
  getFormLookups(): Observable<any> {
    return this.api.get<any>(`${this.base}/form-lookups`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Get edit data — master + lookups */
  getEditData(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}/edit`).pipe(
      timeout(30000),
      retry({ count: 1, delay: () => timer(500) })
    );
  }

  /** Save new bank transaction */
  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  /** Update existing bank transaction */
  update(id: number, model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/${id}`, model);
  }

  /** Delete bank transaction */
  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
