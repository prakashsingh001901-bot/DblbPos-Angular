import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, throwError, TimeoutError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { ApiResponse, PaginatedResponse } from '../models/auth.models';
import { NotificationService } from './notification.service';

export interface QueryParams {
  [key: string]: any;
}

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private readonly baseUrl = environment.apiUrl;
  private readonly apiVersion = environment.apiVersion;

  constructor(
    private http: HttpClient,
    private notificationService: NotificationService
  ) {}

  /**
   * GET request
   */
  get<T>(endpoint: string, params?: QueryParams): Observable<ApiResponse<T>> {
    let httpParams = new HttpParams();
    
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== null && params[key] !== undefined && params[key] !== '') {
          httpParams = httpParams.set(key, params[key]);
        }
      });
    }
    
    return this.http.get<ApiResponse<T>>(
      `${this.baseUrl}/${this.apiVersion}${endpoint}`,
      { params: httpParams }
    ).pipe(
      timeout(environment.timeout || 30000),
      catchError(error => this.handleError(error))
    );
  }

  /**
   * GET request for paginated data
   */
  getPaginated<T>(endpoint: string, pageNumber: number, pageSize: number, params?: QueryParams): Observable<PaginatedResponse<T>> {
    let httpParams = new HttpParams()
      .set('pageNumber', pageNumber.toString())
      .set('pageSize', pageSize.toString());
    
    if (params) {
      Object.keys(params).forEach(key => {
        if (params[key] !== null && params[key] !== undefined && params[key] !== '') {
          httpParams = httpParams.set(key, params[key]);
        }
      });
    }
    
    return this.http.get<PaginatedResponse<T>>(
      `${this.baseUrl}/${this.apiVersion}${endpoint}`,
      { params: httpParams }
    ).pipe(
      timeout(environment.timeout || 30000),
      catchError(error => this.handleError(error))
    );
  }

  /**
   * POST request
   */
  post<T>(endpoint: string, data: any): Observable<ApiResponse<T>> {
    return this.http.post<ApiResponse<T>>(
      `${this.baseUrl}/${this.apiVersion}${endpoint}`,
      data
    ).pipe(
      timeout(environment.timeout || 30000),
      catchError(error => this.handleError(error))
    );
  }

  /**
   * PUT request
   */
  put<T>(endpoint: string, data: any): Observable<ApiResponse<T>> {
    return this.http.put<ApiResponse<T>>(
      `${this.baseUrl}/${this.apiVersion}${endpoint}`,
      data
    ).pipe(
      timeout(environment.timeout || 30000),
      catchError(error => this.handleError(error))
    );
  }

  /**
   * PATCH request
   */
  patch<T>(endpoint: string, data: any): Observable<ApiResponse<T>> {
    return this.http.patch<ApiResponse<T>>(
      `${this.baseUrl}/${this.apiVersion}${endpoint}`,
      data
    ).pipe(
      timeout(environment.timeout || 30000),
      catchError(error => this.handleError(error))
    );
  }

  /**
   * DELETE request
   */
  delete<T>(endpoint: string): Observable<ApiResponse<T>> {
    return this.http.delete<ApiResponse<T>>(
      `${this.baseUrl}/${this.apiVersion}${endpoint}`
    ).pipe(
      timeout(environment.timeout || 30000),
      catchError(error => this.handleError(error))
    );
  }

  /**
   * GET request that returns a Blob (for file downloads)
   */
  getBlob(endpoint: string): Observable<Blob> {
    return this.http.get(
      `${this.baseUrl}/${this.apiVersion}${endpoint}`,
      { responseType: 'blob' }
    ).pipe(
      timeout(environment.timeout || 30000),
      catchError(error => this.handleError(error))
    );
  }

  /**
   * Error handler — extracts message for logging/toast but preserves
   * the original HttpErrorResponse so callers can read error.error.message.
   */
  private handleError(error: any): Observable<never> {
    let errorMessage = 'An error occurred';

    if (error.error instanceof ErrorEvent) {
      errorMessage = error.error.message;
    } else if (error.error?.message) {
      // API returned { success: false, message: "..." } — use the specific message
      errorMessage = error.error.message;
    } else if (error.status === 0) {
      errorMessage = 'Unable to connect to server';
    } else if (error.status === 401) {
      errorMessage = 'Unauthorized';
    } else if (error.status === 403) {
      errorMessage = 'Forbidden';
    } else if (error.status === 404) {
      errorMessage = 'Resource not found';
    } else if (error.status >= 500) {
      errorMessage = 'Server error';
    } else if (error instanceof TimeoutError) {
      errorMessage = 'Request timed out. Please try again.';
    }

    if (environment.enableLogging) {
      console.error('API Error:', errorMessage, error);
    }

    this.notificationService.error(errorMessage);
    // Return original error so component error handlers can access error.error.message
    return throwError(() => error);
  }
}
