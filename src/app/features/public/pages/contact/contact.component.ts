import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subject, of } from 'rxjs';
import { takeUntil, timeout, catchError } from 'rxjs/operators';
import { environment } from '@environments/environment';
import { PublicNavComponent } from '@app/shared/components/public-nav/public-nav.component';
import { PublicFooterComponent } from '@app/shared/components/public-footer/public-footer.component';

@Component({
  selector: 'app-contact',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, PublicNavComponent, PublicFooterComponent],
  templateUrl: './contact.component.html',
  styleUrls: ['./contact.component.scss']
})
export class ContactComponent implements OnInit, OnDestroy {
  contactInfo: any = null;
  isLoading = false;
  loadError = false;

  // Contact form
  formName = '';
  formEmail = '';
  formSubject = '';
  formMessage = '';
  formStatus = '';
  formError = false;
  formSubmitting = false;

  private api = `${environment.apiUrl}/${environment.apiVersion}`;
  private destroy$ = new Subject<void>();

  constructor(private http: HttpClient, private cdr: ChangeDetectorRef) {}

  ngOnInit(): void {
    this.loadContact();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  submitForm(): void {
    this.formStatus = '';
    this.formError = false;

    if (!this.formName || !this.formEmail || !this.formEmail.includes('@')) {
      this.formStatus = 'Please fill in your name and a valid email.';
      this.formError = true;
      return;
    }

    this.formSubmitting = true;
    this.http.post<any>(`${this.api}/Public/contact`, {
      name: this.formName,
      email: this.formEmail,
      subject: this.formSubject,
      message: this.formMessage
    }).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        this.formStatus = res.message;
        this.formError = !res.success;
        if (res.success) {
          this.formName = '';
          this.formEmail = '';
          this.formSubject = '';
          this.formMessage = '';
        }
        this.formSubmitting = false;
      },
      error: () => {
        this.formStatus = 'An error occurred. Please try again.';
        this.formError = true;
        this.formSubmitting = false;
      }
    });
  }

  private loadContact(): void {
    this.isLoading = true;
    this.cdr.detectChanges();

    this.http.get<any>(`${this.api}/Public/contact`).pipe(
      timeout(15000),
      catchError(() => { this.loadError = true; this.isLoading = false; this.cdr.detectChanges(); return of(null); }),
      takeUntil(this.destroy$)
    ).subscribe((res) => {
      if (res?.success && res?.data) {
        this.contactInfo = res.data;
      }
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }
}
