import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { ApiService } from '@core/services/api.service';

/* ─── Model ─── */
interface SetupItem {
  id: number;
  setupMasterId: number;
  setupName: string;
  setupDescription: string;
  status: boolean;
  pageUrl: string | null;
  sequenceId: number;
}

@Component({
  selector: 'app-initial-setup',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './initial-setup.component.html',
  styleUrls: ['./initial-setup.component.scss']
})
export class InitialSetupComponent implements OnInit, OnDestroy {
  setupItems: SetupItem[] = [];
  isLoading = true;

  private destroy$ = new Subject<void>();

  constructor(private api: ApiService) {}

  ngOnInit(): void {
    this.loadSetupItems();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  get completedCount(): number {
    return this.setupItems.filter(i => i.status).length;
  }

  get pendingCount(): number {
    return this.setupItems.filter(i => !i.status).length;
  }

  get progressPercent(): number {
    if (!this.setupItems.length) return 0;
    return Math.round((this.completedCount / this.setupItems.length) * 100);
  }

  get overallComplete(): boolean {
    return this.setupItems.length > 0 && this.setupItems.every(i => i.status);
  }

  private loadSetupItems(): void {
    this.isLoading = true;
    this.api.get<SetupItem[]>('/Dashboard/setup-items')
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: res => {
          this.setupItems = (res as any)?.data ?? [];
          this.isLoading = false;
        },
        error: () => {
          this.setupItems = [];
          this.isLoading = false;
        }
      });
  }
}
