import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { WorkflowService } from '../../services/workflow.service';

interface InviteInfo {
  id: number;
  inviteCode: string;
  flowMasterId: number;
  flowName: string;
  companyName?: string;
}

@Component({
  selector: 'app-vendor-register',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './vendor-register.component.html',
  styleUrls: ['./vendor-register.component.scss']
})
export class VendorRegisterComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  inviteCode = '';
  inviteInfo: InviteInfo | null = null;
  isLoadingInvite = true;
  inviteError = '';

  // Form fields
  vendorName = '';
  address = '';
  email = '';
  phone = '';
  pan = '';
  gst = '';
  password = '';
  confirmPassword = '';
  relatedEmails: string[] = [''];
  relatedEmailErrors: string[] = [''];
  companyName = '';

  isSaving = false;
  isSubmitted = false;
  successMessage = '';
  submittedRefNo = '';
  submittedTrackingToken = '';
  errorMessage = '';

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private workflowService: WorkflowService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.inviteCode = this.route.snapshot.paramMap.get('inviteCode') || '';
    if (!this.inviteCode) {
      this.inviteError = 'Invalid invite link.';
      this.isLoadingInvite = false;
      return;
    }
    this.loadInviteInfo();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadInviteInfo(): void {
    this.isLoadingInvite = true;
    this.workflowService.getInviteInfo(this.inviteCode)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success && res.data) {
            this.inviteInfo = res.data;
            this.companyName = res.data.companyName || '';
          } else {
            this.inviteError = 'Invalid or inactive invite link.';
          }
          this.isLoadingInvite = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.inviteError = 'Invalid or inactive invite link.';
          this.isLoadingInvite = false;
          this.cdr.detectChanges();
        }
      });
  }

  addRelatedEmail(): void {
    if (!this.relatedEmails[this.relatedEmails.length - 1]?.trim()) {
      return;
    }
    this.relatedEmails.push('');
    this.relatedEmailErrors.push('');
  }

  removeRelatedEmail(index: number): void {
    if (this.relatedEmails.length > 1) {
      this.relatedEmails.splice(index, 1);
      this.relatedEmailErrors.splice(index, 1);
    } else {
      this.relatedEmails[0] = '';
      this.relatedEmailErrors[0] = '';
    }
  }

  trackByIndex(index: number): number {
    return index;
  }

  validateRelatedEmail(index: number): void {
    const value = this.relatedEmails[index]?.trim() ?? '';
    if (!value) {
      this.relatedEmailErrors[index] = '';
      this.cdr.detectChanges();
      return;
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(value)) {
      this.relatedEmailErrors[index] = 'Invalid email format.';
      this.cdr.detectChanges();
      return;
    }
    if (value.toLowerCase() === this.email.trim().toLowerCase()) {
      this.relatedEmailErrors[index] = 'This email is already used as the primary email.';
      this.cdr.detectChanges();
      return;
    }
    const isDuplicate = this.relatedEmails.some(
      (e, i) => i !== index && e.trim().toLowerCase() === value.toLowerCase()
    );
    if (isDuplicate) {
      this.relatedEmailErrors[index] = 'This email is already added.';
      this.cdr.detectChanges();
      return;
    }
    this.relatedEmailErrors[index] = '';
    this.cdr.detectChanges();
  }

  onMainEmailChange(): void {
    // Re-validate related emails so duplicate-with-main errors update in real time
    this.relatedEmails.forEach((_, i) => this.validateRelatedEmail(i));
  }

  submitRegistration(): void {
    this.errorMessage = '';

    // Validations
    if (!this.vendorName.trim()) {
      this.errorMessage = 'Vendor Name is required.';
      return;
    }
    if (!this.address.trim()) {
      this.errorMessage = 'Address is required.';
      return;
    }
    if (!this.email.trim()) {
      this.errorMessage = 'Email is required.';
      return;
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(this.email.trim())) {
      this.errorMessage = 'Please enter a valid email address.';
      return;
    }
    if (!this.password) {
      this.errorMessage = 'Password is required.';
      return;
    }
    if (this.password.length < 6) {
      this.errorMessage = 'Password must be at least 6 characters.';
      return;
    }
    if (this.password !== this.confirmPassword) {
      this.errorMessage = 'Passwords do not match.';
      return;
    }

    for (let i = 0; i < this.relatedEmails.length; i++) {
      const re = this.relatedEmails[i].trim();
      if (re && !emailPattern.test(re)) {
        this.errorMessage = `Related email ${i + 1} is not a valid email address.`;
        return;
      }
    }

    const mainEmailLower = this.email.trim().toLowerCase();
    const seenRelated = new Set<string>();
    for (let i = 0; i < this.relatedEmails.length; i++) {
      const re = this.relatedEmails[i].trim().toLowerCase();
      if (!re) continue;
      if (re === mainEmailLower) {
        this.errorMessage = `Related email ${i + 1} cannot be the same as the primary email.`;
        return;
      }
      if (seenRelated.has(re)) {
        this.errorMessage = `Duplicate related email: ${this.relatedEmails[i].trim()}`;
        return;
      }
      seenRelated.add(re);
    }

    const cleanedEmails = this.relatedEmails
      .map(e => e.trim())
      .filter(e => e.length > 0);

    this.isSaving = true;
    const dto = {
      inviteCode: this.inviteCode,
      vendorName: this.vendorName.trim(),
      address: this.address.trim(),
      email: this.email.trim(),
      phone: this.phone.trim(),
      pan: this.pan.trim(),
      gst: this.gst.trim(),
      password: this.password,
      relatedEmails: cleanedEmails
    };

    this.workflowService.registerVendor(dto)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          this.isSubmitted = true;
          this.successMessage = res.message || 'Registration submitted successfully. Your application is under review.';
          const refMatch = this.successMessage.match(/VND-[A-Z0-9]{8}/);
          if (refMatch) this.submittedRefNo = refMatch[0];
          this.submittedTrackingToken = res.data?.trackingToken ?? '';
          this.isSaving = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'Registration failed. Please try again.';
          this.isSaving = false;
          this.cdr.detectChanges();
        }
      });
  }
}
