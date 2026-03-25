import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { EmployeeCheckInService, EmployeeInfo, CheckInSaveDto } from '../../services/employee-checkin.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

@Component({
  selector: 'app-employee-checkin',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './employee-checkin.component.html',
  styleUrls: ['./employee-checkin.component.scss']
})
export class EmployeeCheckInComponent implements OnInit, OnDestroy {
  isLoading = true;
  isProcessing = false;

  employee: EmployeeInfo | null = null;
  todayDate = '';
  firstCheckIn = '--:--';
  lastCheckOut = '--:--';
  duration = '0 hr 0 min 0 sec';

  private destroy$ = new Subject<void>();

  constructor(
    private checkInService: EmployeeCheckInService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.todayDate = this.formatDate(new Date());
    this.loadData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    this.isLoading = true;
    this.checkInService.getCurrentEmployee()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (r) => {
          if (r.success && r.data) {
            this.employee = r.data;
            this.loadMinMax();
          } else {
            this.employee = null;
            this.isLoading = false;
            this.cdr.detectChanges();
          }
        },
        error: () => {
          this.employee = null;
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  private loadMinMax(): void {
    if (!this.employee) {
      this.isLoading = false;
      this.cdr.detectChanges();
      return;
    }

    this.checkInService.getMinMaxCheckIn(this.employee.employeeId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (r) => {
          if (r.success && r.data) {
            const { minCheckIn, maxCheckOut } = r.data;

            if (minCheckIn) {
              this.firstCheckIn = this.formatTime(new Date(minCheckIn));
            } else {
              this.firstCheckIn = '--:--';
            }

            if (maxCheckOut) {
              this.lastCheckOut = this.formatTime(new Date(maxCheckOut));
            } else {
              this.lastCheckOut = '--:--';
            }

            if (minCheckIn && maxCheckOut) {
              const diff = new Date(maxCheckOut).getTime() - new Date(minCheckIn).getTime();
              const totalSeconds = Math.floor(diff / 1000);
              const hours = Math.floor(totalSeconds / 3600);
              const minutes = Math.floor((totalSeconds % 3600) / 60);
              const seconds = totalSeconds % 60;
              this.duration = `${hours} hr ${minutes} min ${seconds} sec`;
            } else {
              this.duration = '0 hr 0 min 0 sec';
            }
          }
          this.isLoading = false;
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          this.cdr.detectChanges();
        }
      });
  }

  checkIn(): void {
    if (!this.permissions.require('Employee Check In', 'add')) return;

    if (!this.employee || this.employee.employeeId <= 0) {
      this.notify.error('Employee with your email is not found');
      return;
    }
    if (this.employee.managerId <= 0) {
      this.notify.error('Manager not found.');
      return;
    }

    this.isProcessing = true;
    this.cdr.detectChanges();

    this.getCurrentLocation().then((geo) => {
      if (!geo) {
        this.isProcessing = false;
        this.cdr.detectChanges();
        return;
      }

      const dto: CheckInSaveDto = {
        employeeId: this.employee!.employeeId,
        managerId: this.employee!.managerId,
        latitude: geo.latitude,
        longitude: geo.longitude,
        distance: geo.distance,
        status: 'Checked In',
        isHttps: geo.isHttps
      };

      this.checkInService.saveCheckIn(dto)
        .pipe(takeUntil(this.destroy$))
        .subscribe({
          next: (r) => {
            this.isProcessing = false;
            if (r.success) {
              this.notify.success(r.message || 'You checked in');
              this.loadData();
            } else {
              this.notify.error(r.message || 'Unable to save');
            }
            this.cdr.detectChanges();
          },
          error: () => {
            this.isProcessing = false;
            this.cdr.detectChanges();
          }
        });
    });
  }

  checkOut(): void {
    if (!this.permissions.require('Employee Check In', 'add')) return;

    if (!this.employee || this.employee.employeeId <= 0) {
      this.notify.error('Employee with your email is not found');
      return;
    }
    if (this.employee.managerId <= 0) {
      this.notify.error('Manager not found.');
      return;
    }

    this.isProcessing = true;
    this.cdr.detectChanges();

    this.checkInService.isCheckedIn(this.employee.employeeId)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (r) => {
          if (!r.success || !r.data) {
            this.isProcessing = false;
            this.notify.warning('Please check in before checking out.');
            this.cdr.detectChanges();
            return;
          }

          this.getCurrentLocation().then((geo) => {
            if (!geo) {
              this.isProcessing = false;
              this.cdr.detectChanges();
              return;
            }

            const dto: CheckInSaveDto = {
              employeeId: this.employee!.employeeId,
              managerId: this.employee!.managerId,
              latitude: geo.latitude,
              longitude: geo.longitude,
              distance: geo.distance,
              status: 'Checked Out',
              isHttps: geo.isHttps
            };

            this.checkInService.saveCheckIn(dto)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (res) => {
                  this.isProcessing = false;
                  if (res.success) {
                    this.notify.success(res.message || 'You checked out');
                    this.loadData();
                  } else {
                    this.notify.error(res.message || 'Unable to save');
                  }
                  this.cdr.detectChanges();
                },
                error: () => {
                  this.isProcessing = false;
                  this.cdr.detectChanges();
                }
              });
          });
        },
        error: () => {
          this.isProcessing = false;
          this.cdr.detectChanges();
        }
      });
  }

  private getCurrentLocation(): Promise<{ latitude: number; longitude: number; distance: number; isHttps: boolean } | null> {
    return new Promise((resolve) => {
      const isHttps = window.location.protocol === 'https:';

      if (!isHttps) {
        resolve({ latitude: 0, longitude: 0, distance: 0, isHttps: false });
        return;
      }

      if (!navigator.geolocation) {
        this.notify.warning('Geolocation is not supported by your browser.');
        resolve(null);
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (position) => {
          const lat = position.coords.latitude;
          const lng = position.coords.longitude;

          if (this.employee && this.employee.warehouseId > 0) {
            this.checkInService.getWarehouseLocation(this.employee.warehouseId)
              .pipe(takeUntil(this.destroy$))
              .subscribe({
                next: (r) => {
                  let distance = 0;
                  if (r.success && r.data) {
                    distance = this.calculateDistance(lat, lng, r.data.latitude, r.data.longitude);
                  }
                  resolve({ latitude: lat, longitude: lng, distance, isHttps: true });
                },
                error: () => {
                  resolve({ latitude: lat, longitude: lng, distance: 0, isHttps: true });
                }
              });
          } else {
            resolve({ latitude: lat, longitude: lng, distance: 0, isHttps: true });
          }
        },
        (error) => {
          this.notify.warning('Unable to get location. Please ensure location services are enabled.');
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    });
  }

  /** Haversine formula — matches Blazor CalculationDistance.CalculateDistanceInMetersByLatLong */
  private calculateDistance(fromLat: number, fromLng: number, toLat: number, toLng: number): number {
    const R = 6371000;
    const dLat = this.toRadians(toLat - fromLat);
    const dLon = this.toRadians(toLng - fromLng);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(this.toRadians(fromLat)) * Math.cos(this.toRadians(toLat)) *
              Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRadians(deg: number): number {
    return deg * (Math.PI / 180);
  }

  private formatDate(d: Date): string {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = d.getDate().toString().padStart(2, '0');
    return `${day}-${months[d.getMonth()]}-${d.getFullYear()}`;
  }

  private formatTime(d: Date): string {
    let hours = d.getHours();
    const minutes = d.getMinutes().toString().padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${hours.toString().padStart(2, '0')}:${minutes} ${ampm}`;
  }
}
