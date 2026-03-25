import { Injectable, NgZone } from '@angular/core';

export type NotificationType = 'success' | 'error' | 'info' | 'warning';

/** Interface so we don't create a circular import with ToastComponent */
export interface IToastHost {
  toasts: any[];
  add(type: string, message: string, title: string, timeOut: number, progressBar: boolean): void;
}

/** Interface for ConfirmModalComponent registration */
export interface IConfirmHost {
  open(opts: {
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    type?: 'warning' | 'danger' | 'info';
  }): Promise<boolean>;
}

@Injectable({
  providedIn: 'root'
})
export class NotificationService {

  private toastInstance: IToastHost | null = null;
  private confirmInstance: IConfirmHost | null = null;

  constructor(private ngZone: NgZone) { }

  // ================= TOASTS =================

  success(message: string, title: string = 'Success'): void {
    this.show('success', message, title, 3000);
  }

  error(message: string, title: string = 'Error'): void {
    this.show('error', message, title, 5000);
  }

  info(message: string, title: string = 'Info'): void {
    this.show('info', message, title, 3000);
  }

  warning(message: string, title: string = 'Warning'): void {
    this.show('warning', message, title, 4000);
  }

  clearAll(): void {
    if (this.toastInstance) {
      this.toastInstance.toasts = [];
    }
  }

  registerToast(instance: IToastHost): void {
    this.toastInstance = instance;
  }

  unregisterToast(): void {
    this.toastInstance = null;
  }

  // ================= CONFIRM (FIXED) =================

  confirm(
    message: string,
    opts?: {
      title?: string;
      confirmText?: string;
      cancelText?: string;
      type?: 'warning' | 'danger' | 'info';
    }
  ): Promise<boolean> {

    // ✅ Always wrap in Promise to control zone
    return new Promise<boolean>((resolve) => {

      const runResolve = (result: boolean) => {
        // 🔥 CRITICAL: force Angular zone re-entry
        this.ngZone.run(() => resolve(result));
      };

      if (this.confirmInstance) {
        try {
          this.confirmInstance.open({ message, ...opts })
            .then(result => runResolve(result))
            .catch(() => runResolve(false));
        } catch {
          runResolve(false);
        }
      } else {
        // fallback
        const result = window.confirm(message);
        runResolve(result);
      }
    });
  }

  registerConfirmModal(instance: IConfirmHost): void {
    this.confirmInstance = instance;
  }

  unregisterConfirmModal(): void {
    this.confirmInstance = null;
  }

  // ================= INTERNAL =================

  private show(
    type: NotificationType,
    message: string,
    title: string,
    timeOut: number
  ): void {

    if (!this.toastInstance) {
      setTimeout(() => {
        this.toastInstance?.add(type, message, title, timeOut, true);
      });
      return;
    }

    // ✅ Keep this OUTSIDE ngZone (correct as per your comment)
    this.toastInstance.add(type, message, title, timeOut, true);
  }
}
