import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, throwError } from 'rxjs';
import { tap, catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
import { environment } from '@environments/environment';
import { LoginRequest, LoginResponse, User } from '../models/auth.models';
import { PermissionService } from '../services/permission.service';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly API_URL = `${environment.apiUrl}/${environment.apiVersion}/Auth`;

  private userSubject = new BehaviorSubject<User | null>(this.getUserFromStorage());
  private tokenSubject = new BehaviorSubject<string | null>(this.getTokenFromStorage());
  private loadingSubject = new BehaviorSubject<boolean>(false);

  public user$ = this.userSubject.asObservable();
  public token$ = this.tokenSubject.asObservable();
  public loading$ = this.loadingSubject.asObservable();

  constructor(
    private http: HttpClient,
    private router: Router,
    private permissionService: PermissionService
  ) {}

  /**
   * Login — sends email + password only (same as Blazor Login.razor)
   * TenantId/CompanyGuid resolved server-side from user claims.
   * On success: stores auth data, then eagerly loads permissions from DB
   * so they're cached in localStorage before any navigation happens.
   */
  login(credentials: LoginRequest): Observable<LoginResponse> {
    this.loadingSubject.next(true);

    return this.http.post<LoginResponse>(`${this.API_URL}/login`, credentials)
      .pipe(
        tap(response => {
          if (response.success && response.token) {
            // Clear any stale permissions from a previous user before storing new auth data
            this.permissionService.clear();
            this.storeAuthData(response);
            // Eagerly load fresh permissions from DB so they're cached
            // before the user navigates to any page (fire-and-forget — guard also awaits)
            this.permissionService.loadPermissions();
            this.loadingSubject.next(false);
          }
        }),
        catchError(error => {
          this.loadingSubject.next(false);
          return this.handleError(error);
        })
      );
  }

  /**
   * Logout
   */
  logout(): void {
    // Notify API to invalidate the refresh token + CurrentSessionId in DB
    const token = this.getTokenFromStorage();
    if (token) {
      this.http.post(`${this.API_URL}/logout`, {}).subscribe({ error: () => {} });
    }
    this.clearAuthData();
    this.permissionService.clear();
    this.router.navigate(['/auth/login']);
  }

  /**
   * Force logout with a reason — called by the interceptor when SESSION_REPLACED
   * or when refresh token is no longer valid.
   */
  forceLogout(reason: 'SESSION_REPLACED' | 'REFRESH_EXPIRED' = 'REFRESH_EXPIRED'): void {
    this.clearAuthData();
    this.permissionService.clear();
    if (reason === 'SESSION_REPLACED') {
      this.router.navigate(['/auth/login'], { queryParams: { error: 'session_replaced' } });
    } else {
      this.router.navigate(['/auth/login']);
    }
  }

  /**
   * Check if user is logged in
   */
  isLoggedIn(): boolean {
    // Check JWT token — always stored on successful login.
    // Interceptor handles token expiry silently via refresh-token rotation.
    const token = this.getTokenFromStorage();
    const user = localStorage.getItem('user');
    return !!(token && user);
  }

  /**
   * Get current auth token
   */
  getToken(): string | null {
    return this.getTokenFromStorage();
  }

  /**
   * Get current user
   */
  getCurrentUser(): User | null {
    return this.userSubject.value;
  }

  /**
   * Get user role
   */
  getUserRole(): string {
    return this.getCurrentUser()?.roleName ?? '';
  }

  /**
   * Check if user is SuperAdmin
   */
  isSuperAdmin(): boolean {
    return this.getUserRole() === 'SuperAdmin';
  }

  /**
   * Exchange the stored refresh token for a new access token + rotated refresh token.
   * Called automatically by the JWT interceptor when a 401 is received.
   */
  refreshToken(): Observable<any> {
    const storedRefreshToken = localStorage.getItem(environment.refreshTokenName);
    if (!storedRefreshToken) {
      this.forceLogout('REFRESH_EXPIRED');
      return throwError(() => new Error('No refresh token stored'));
    }

    return this.http.post<any>(`${this.API_URL}/refresh-token`, { refreshToken: storedRefreshToken }).pipe(
      tap(response => {
        if (response.success && response.token) {
          localStorage.setItem(environment.jwtTokenName, response.token);
          localStorage.setItem(environment.jwtTokenExpiry, response.expires);
          localStorage.setItem(environment.refreshTokenName, response.refreshToken);
          this.tokenSubject.next(response.token);
        }
      }),
      catchError(error => {
        this.forceLogout('REFRESH_EXPIRED');
        return throwError(() => error);
      })
    );
  }

  /**
   * Refresh token and return a Promise (convenience for await usage)
   */
  refreshTokenAsync(): Promise<boolean> {
    return new Promise((resolve) => {
      this.refreshToken().subscribe({
        next: (res) => resolve(!!res?.success),
        error: () => resolve(false)
      });
    });
  }

  /**
   * Store authentication data
   */
  private storeAuthData(response: LoginResponse): void {
    localStorage.setItem(environment.jwtTokenName, response.token);
    localStorage.setItem(environment.jwtTokenExpiry, response.expires);
    localStorage.setItem(environment.refreshTokenName, response.refreshToken ?? '');
    localStorage.setItem('user', JSON.stringify(response.user));

    this.tokenSubject.next(response.token);
    this.userSubject.next(response.user);
  }

  /**
   * Clear authentication data
   */
  private clearAuthData(): void {
    localStorage.removeItem(environment.jwtTokenName);
    localStorage.removeItem(environment.jwtTokenExpiry);
    localStorage.removeItem(environment.refreshTokenName);
    localStorage.removeItem('user');

    this.tokenSubject.next(null);
    this.userSubject.next(null);
  }

  private getTokenFromStorage(): string | null {
    return localStorage.getItem(environment.jwtTokenName);
  }

  private getUserFromStorage(): User | null {
    const userStr = localStorage.getItem('user');
    if (userStr) {
      try { return JSON.parse(userStr); } catch { return null; }
    }
    return null;
  }

  private handleError(error: any) {
    let errorMessage = 'An error occurred during authentication';

    if (error.error instanceof ErrorEvent) {
      errorMessage = error.error.message;
    } else if (error.error?.message) {
      errorMessage = error.error.message;
    } else if (error.status === 401) {
      errorMessage = 'Invalid email or password';
    } else if (error.status === 400) {
      errorMessage = error.error?.message || 'Invalid request';
    } else if (error.status === 500) {
      errorMessage = 'Server error occurred';
    }

    return throwError(() => new Error(errorMessage));
  }
}
