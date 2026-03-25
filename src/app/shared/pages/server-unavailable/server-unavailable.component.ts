import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Subject, interval } from 'rxjs';
import { takeUntil, switchMap, catchError } from 'rxjs/operators';
import { of } from 'rxjs';
import { environment } from '@environments/environment';

@Component({
  selector: 'app-server-unavailable',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './server-unavailable.component.html',
  styleUrls: ['./server-unavailable.component.scss']
})
export class ServerUnavailableComponent implements OnInit, OnDestroy {
  private readonly destroy$ = new Subject<void>();
  private readonly api = environment.apiUrl;

  returnUrl = '/app/dashboard';
  countdown = 10;
  attemptCount = 0;
  isChecking = false;
  serverRestored = false;

  private countdownInterval: ReturnType<typeof setInterval> | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.returnUrl = this.route.snapshot.queryParams['returnUrl'] || '/app/dashboard';
    this.startPolling();
    this.startCountdown();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
    }
  }

  private startCountdown(): void {
    this.countdown = 10;
    this.countdownInterval = setInterval(() => {
      this.countdown--;
      if (this.countdown <= 0) {
        this.countdown = 10;
      }
    }, 1000);
  }

  private startPolling(): void {
    // Poll every 10 seconds — use HttpClient directly (NOT ApiService)
    // to avoid the JWT interceptor's 401→login redirect loop
    interval(10000).pipe(
      takeUntil(this.destroy$),
      switchMap(() => this.pingServer())
    ).subscribe((isUp) => {
      if (isUp) {
        this.serverRestored = true;
        this.destroy$.next(); // stop polling
        if (this.countdownInterval) clearInterval(this.countdownInterval);
        setTimeout(() => this.router.navigateByUrl(this.returnUrl), 1000);
      }
    });
  }

  private pingServer() {
    this.attemptCount++;
    this.isChecking = true;
    return this.http.get(`${this.api}/Company/license-status`, { observe: 'response' }).pipe(
      catchError((err: HttpErrorResponse) => {
        this.isChecking = false;
        // status === 0 → network unreachable (still down)
        // any other status (401, 403, 500 …) → server IS up, just responded with an error
        return of(err.status !== 0);
      }),
      switchMap((result) => {
        this.isChecking = false;
        // HttpResponse object means success — server is up
        const isUp = result === true || (result !== false && result !== null);
        return of(isUp);
      })
    );
  }

  retry(): void {
    this.countdown = 10;
    this.isChecking = true;
    this.http.get(`${this.api}/Company/license-status`, { observe: 'response' }).pipe(
      catchError((err: HttpErrorResponse) => {
        this.isChecking = false;
        if (err.status !== 0) {
          return of('up');
        }
        return of('down');
      }),
      takeUntil(this.destroy$)
    ).subscribe((result) => {
      this.isChecking = false;
      this.attemptCount++;
      if (result !== 'down') {
        this.serverRestored = true;
        this.destroy$.next();
        if (this.countdownInterval) clearInterval(this.countdownInterval);
        setTimeout(() => this.router.navigateByUrl(this.returnUrl), 800);
      }
    });
  }
}
