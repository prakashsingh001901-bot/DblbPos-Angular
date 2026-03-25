import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NotificationService } from '@core/services/notification.service';

@Component({
  selector: 'app-confirm-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './confirm-modal.component.html',
  styleUrls: ['./confirm-modal.component.scss']
})
export class ConfirmModalComponent implements OnInit, OnDestroy {
  visible = false;
  title = 'Confirm';
  message = 'Are you sure?';
  confirmText = 'Confirm';
  cancelText = 'Cancel';
  type: 'warning' | 'danger' | 'info' = 'warning';

  private resolveFn: ((val: boolean) => void) | null = null;

  constructor(
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone
  ) {}

  ngOnInit(): void {
    this.notify.registerConfirmModal(this);
  }

  ngOnDestroy(): void {
    this.notify.unregisterConfirmModal();
  }

  open(opts: {
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    type?: 'warning' | 'danger' | 'info';
  }): Promise<boolean> {
    this.title = opts.title || 'Confirm';
    this.message = opts.message;
    this.confirmText = opts.confirmText || 'Confirm';
    this.cancelText = opts.cancelText || 'Cancel';
    this.type = opts.type || 'warning';
    this.visible = true;
    this.cdr.detectChanges();

    return new Promise<boolean>(resolve => {
      this.resolveFn = resolve;
    });
  }

  onConfirm(): void {
    this.visible = false;
    const fn = this.resolveFn;
    this.resolveFn = null;
    this.cdr.detectChanges();
    this.ngZone.run(() => fn?.(true));
  }

  onCancel(): void {
    this.visible = false;
    const fn = this.resolveFn;
    this.resolveFn = null;
    this.cdr.detectChanges();
    this.ngZone.run(() => fn?.(false));
  }

  onBackdropClick(): void {
    this.onCancel();
  }
}
