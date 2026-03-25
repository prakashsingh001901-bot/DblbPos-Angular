import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

@Injectable({ providedIn: 'root' })
export class CashBankAccountService {
  private readonly base = '/CashBankAccount';

  constructor(private api: ApiService) {}

  getAll(): Observable<any> {
    return this.api.get<any>(`${this.base}/list`);
  }

  getById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/${id}`);
  }

  getSerialNo(): Observable<any> {
    return this.api.get<any>(`${this.base}/serial-no`);
  }

  save(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, model);
  }

  update(id: number, model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/${id}`, model);
  }

  delete(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/${id}`);
  }
}
