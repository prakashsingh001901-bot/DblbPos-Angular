import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { WorkflowService } from '../../services/workflow.service';

interface TrackLevel {
  levelNo: number;
  levelStatus: string; // Approved | Rejected | InReview | Waiting
  actionDate: string | null;
  remarks: string | null;
}

interface TrackStatusData {
  referenceNo: string;
  vendorName: string;
  status: string;
  submittedDate: string;
  completedDate: string | null;
  rejectionReason: string | null;
  currentLevel: number;
  totalLevels: number;
  levels: TrackLevel[];
}

@Component({
  selector: 'app-vendor-track-status',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, DatePipe],
  templateUrl: './vendor-track-status.component.html',
  styleUrls: ['./vendor-track-status.component.scss']
})
export class VendorTrackStatusComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  referenceNo = '';
  isLoading = false;
  errorMessage = '';
  statusData: TrackStatusData | null = null;

  constructor(
    private route: ActivatedRoute,
    private workflowService: WorkflowService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const token = this.route.snapshot.paramMap.get('token');
    if (token) {
      this.doTrack(token);
    }
  }

  trackStatus(): void {
    const input = this.referenceNo.trim().toUpperCase();
    if (!input) {
      this.errorMessage = 'Please enter your reference number (e.g. VND-K3M9X2P1).';
      return;
    }
    this.doTrack(input);
  }

  private doTrack(input: string): void {
    this.errorMessage = '';
    this.statusData = null;
    this.isLoading = true;

    this.workflowService.trackStatus(input)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res) => {
          if (res.success) {
            this.statusData = res.data;
          } else {
            this.errorMessage = res.message || 'Not found.';
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.errorMessage = err?.error?.message || 'No submission found for this reference number.';
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  getOverallStatusClass(status: string): string {
    switch (status?.toLowerCase()) {
      case 'approved': return 'badge-approved';
      case 'rejected': return 'badge-rejected';
      default: return 'badge-pending';
    }
  }

  getOverallStatusIcon(status: string): string {
    switch (status?.toLowerCase()) {
      case 'approved': return 'bi-check-circle-fill';
      case 'rejected': return 'bi-x-circle-fill';
      default: return 'bi-clock-fill';
    }
  }

  getLevelStatusClass(levelStatus: string): string {
    switch (levelStatus?.toLowerCase()) {
      case 'approved': return 'level-approved';
      case 'rejected': return 'level-rejected';
      case 'inreview': return 'level-inreview';
      default: return 'level-waiting';
    }
  }

  getLevelIcon(levelStatus: string): string {
    switch (levelStatus?.toLowerCase()) {
      case 'approved': return 'bi-check-circle-fill';
      case 'rejected': return 'bi-x-circle-fill';
      case 'inreview': return 'bi-clock-fill';
      default: return 'bi-hourglass-split';
    }
  }

  getLevelLabel(levelStatus: string): string {
    switch (levelStatus?.toLowerCase()) {
      case 'approved': return 'Approved';
      case 'rejected': return 'Rejected';
      case 'inreview': return 'Under Review';
      default: return 'Waiting';
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }
}
