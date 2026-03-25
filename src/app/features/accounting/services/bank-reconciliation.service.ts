import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

@Injectable({ providedIn: 'root' })
export class BankReconciliationService {
  private readonly base = '/BankReconciliation';

  constructor(private api: ApiService) {}

  /** Get bank account ledgers (accountGroupId=28) */
  getBankAccounts(): Observable<any> {
    return this.api.get<any>(`${this.base}/bank-accounts`);
  }

  /** Load unreconciled or reconciled data */
  loadData(ledgerId: number, fromDate: string, toDate: string, status: string): Observable<any> {
    return this.api.get<any>(
      `${this.base}/load?ledgerId=${ledgerId}&fromDate=${encodeURIComponent(fromDate)}&toDate=${encodeURIComponent(toDate)}&status=${encodeURIComponent(status)}`
    );
  }

  /** Save reconciliation entries */
  save(items: any[]): Observable<any> {
    return this.api.post<any>(`${this.base}/save`, items);
  }

  /** Find already reconciled by cheque info (for excel import matching) */
  findReconciled(ledgerId: number, chequeDate: string, chequeNo: string): Observable<any> {
    return this.api.get<any>(
      `${this.base}/find-reconciled?ledgerId=${ledgerId}&chequeDate=${encodeURIComponent(chequeDate)}&chequeNo=${encodeURIComponent(chequeNo)}`
    );
  }
}
