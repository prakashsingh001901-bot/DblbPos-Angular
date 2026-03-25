import { Component, NgZone, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { animate, style, transition, trigger } from '@angular/animations';
import { NotificationService, IToastHost } from '@core/services/notification.service';

export interface ToastMessage {
  id: number;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message: string;
  timeOut: number;
  progressBar: boolean;
  /** 0–100, counts down */
  progress: number;
}

@Component({
  selector: 'app-toast',
  standalone: true,
  imports: [CommonModule],
  animations: [
    trigger('toastAnim', [
      transition(':enter', [
        style({ opacity: 0, transform: 'translateX(40px) scale(0.95)' }),
        animate('280ms cubic-bezier(0.4, 0, 0.2, 1)',
          style({ opacity: 1, transform: 'translateX(0) scale(1)' }))
      ]),
      transition(':leave', [
        animate('220ms cubic-bezier(0.4, 0, 0.2, 1)',
          style({ opacity: 0, transform: 'translateX(40px) scale(0.95)' }))
      ])
    ])
  ],
  template: `
    <div class="toast-container-custom">
      <div *ngFor="let t of toasts; trackBy: trackById"
           class="toast-item"
           [class.toast-success]="t.type === 'success'"
           [class.toast-error]="t.type === 'error'"
           [class.toast-info]="t.type === 'info'"
           [class.toast-warning]="t.type === 'warning'"
           [@toastAnim]
           (click)="remove(t.id)">
        <div class="toast-icon">
          <i class="bi"
             [class.bi-check-circle-fill]="t.type === 'success'"
             [class.bi-x-circle-fill]="t.type === 'error'"
             [class.bi-info-circle-fill]="t.type === 'info'"
             [class.bi-exclamation-triangle-fill]="t.type === 'warning'"></i>
        </div>
        <div class="toast-body">
          <div class="toast-title" *ngIf="t.title">{{ t.title }}</div>
          <div class="toast-msg">{{ t.message }}</div>
        </div>
        <button class="toast-close" (click)="remove(t.id); $event.stopPropagation()">
          <i class="bi bi-x-lg"></i>
        </button>
        <div class="toast-progress" *ngIf="t.progressBar">
          <div class="toast-progress-bar" [style.width.%]="t.progress"></div>
        </div>
      </div>
    </div>
  `,
  styleUrls: ['./toast.component.scss']
})
export class ToastComponent implements OnInit, OnDestroy, IToastHost {
  toasts: ToastMessage[] = [];
  private nextId = 0;
  private timers = new Map<number, ReturnType<typeof setTimeout>>();

  constructor(
    private ngZone: NgZone,
    private notificationService: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    // Register with the service so it can call add/remove directly
    this.notificationService.registerToast(this);
  }

  ngOnDestroy(): void {
    this.notificationService.unregisterToast();
    this.timers.forEach(t => clearTimeout(t));
    this.timers.clear();
  }

  add(type: ToastMessage['type'], message: string, title: string, timeOut: number, progressBar: boolean): void {
    const id = ++this.nextId;
    const toast: ToastMessage = { id, type, message, title, timeOut, progressBar, progress: 100 };
    this.toasts.push(toast);
    this.cdr.markForCheck();

    if (timeOut > 0) {
      this.ngZone.runOutsideAngular(() => {
        const timer = setTimeout(() => {
          this.ngZone.run(() => this.remove(id));
        }, timeOut);
        this.timers.set(id, timer);
      });
    }
  }

  remove(id: number): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this.toasts = this.toasts.filter(t => t.id !== id);
    this.cdr.markForCheck();
  }

  trackById(_: number, item: ToastMessage): number {
    return item.id;
  }
}
