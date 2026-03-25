import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { ApiService } from '@core/services/api.service';

@Injectable({ providedIn: 'root' })
export class WorkflowService {
  private readonly base = '/Workflow';

  constructor(private api: ApiService) {}

  // ── Flow Master ──

  getAllFlows(): Observable<any> {
    return this.api.get<any>(`${this.base}/flows`);
  }

  getFlowById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/flows/${id}`);
  }

  saveFlow(model: any): Observable<any> {
    return this.api.post<any>(`${this.base}/flows`, model);
  }

  updateFlow(model: any): Observable<any> {
    return this.api.put<any>(`${this.base}/flows`, model);
  }

  deleteFlow(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/flows/${id}`);
  }

  // ── Vendor Invite ──

  getAllInvites(): Observable<any> {
    return this.api.get<any>(`${this.base}/invites`);
  }

  createInvite(dto: { flowMasterId: number; description?: string }): Observable<any> {
    return this.api.post<any>(`${this.base}/invites`, dto);
  }

  updateInvite(id: number, dto: { flowMasterId: number; description?: string }): Observable<any> {
    return this.api.put<any>(`${this.base}/invites/${id}`, dto);
  }

  deleteInvite(id: number): Observable<any> {
    return this.api.delete<any>(`${this.base}/invites/${id}`);
  }

  // ── Vendor Registration (public) ──

  getInviteInfo(inviteCode: string): Observable<any> {
    return this.api.get<any>(`${this.base}/invite-info/${inviteCode}`);
  }

  registerVendor(dto: any): Observable<any> {
    return this.api.post<any>(`${this.base}/register-vendor`, dto);
  }

  // ── Submissions ──

  getAllSubmissions(status?: string): Observable<any> {
    return this.api.get<any>(`${this.base}/submissions`, status ? { status } : {});
  }

  getSubmissionById(id: number): Observable<any> {
    return this.api.get<any>(`${this.base}/submissions/${id}`);
  }

  // ── Approval Workflow ──

  getPendingApprovals(): Observable<any> {
    return this.api.get<any>(`${this.base}/pending-approvals`);
  }

  approve(transactionId: number, remarks?: string): Observable<any> {
    return this.api.post<any>(`${this.base}/approve/${transactionId}`, { remarks: remarks || '' });
  }

  reject(transactionId: number, remarks?: string): Observable<any> {
    return this.api.post<any>(`${this.base}/reject/${transactionId}`, { remarks: remarks || '' });
  }

  getTransactionByRef(referenceNo: string): Observable<any> {
    return this.api.get<any>(`${this.base}/transaction/${referenceNo}`);
  }

  // ── Public Status Tracking ──

  trackStatus(referenceNo: string): Observable<any> {
    return this.api.get<any>(`${this.base}/track/${referenceNo}`);
  }

  // ── Email / SMTP ──

  testSmtp(): Observable<any> {
    return this.api.post<any>(`${this.base}/test-smtp`, {});
  }

  retryEmails(inviteId: number): Observable<any> {
    return this.api.post<any>(`${this.base}/retry-emails/${inviteId}`, {});
  }
}
