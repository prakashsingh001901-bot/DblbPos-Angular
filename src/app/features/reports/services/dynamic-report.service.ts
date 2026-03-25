import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '@environments/environment';

@Injectable({ providedIn: 'root' })
export class DynamicReportService {
  private readonly API = `${environment.apiUrl}/${environment.apiVersion}/DynamicReport`;

  constructor(private http: HttpClient) {}

  /** Get all report headers available to the current user */
  getAllReports(): Observable<any> {
    return this.http.get<any>(`${this.API}/reports`);
  }

  /** Get filter/param definitions for a specific report */
  getFilters(reportName: string): Observable<any> {
    const params = new HttpParams().set('reportName', reportName);
    return this.http.get<any>(`${this.API}/filters`, { params });
  }

  /** Get dropdown options for a specific field */
  getDropdownData(reportName: string, drpName: string): Observable<any> {
    const params = new HttpParams()
      .set('reportName', reportName)
      .set('drpName', drpName);
    return this.http.get<any>(`${this.API}/dropdown-data`, { params });
  }

  /** Get cascading dropdown data when parent selection changes */
  getDropdownDataOnChange(reportName: string, fieldId: string, fieldValue: string, affectedFieldIds: string): Observable<any> {
    const params = new HttpParams()
      .set('reportName', reportName)
      .set('fieldId', fieldId)
      .set('fieldValue', fieldValue)
      .set('affectedFieldIds', affectedFieldIds);
    return this.http.get<any>(`${this.API}/dropdown-data-onchange`, { params });
  }

  /** Execute the report stored procedure with collected filter params */
  filterData(dataToFilter: string): Observable<any> {
    return this.http.post<any>(`${this.API}/filter-data`, { dataToFilter });
  }

  /** Export report data to Excel — returns blob */
  exportToExcel(data: any[]): Observable<Blob> {
    return this.http.post(`${this.API}/export-excel`, data, {
      responseType: 'blob'
    });
  }
}
