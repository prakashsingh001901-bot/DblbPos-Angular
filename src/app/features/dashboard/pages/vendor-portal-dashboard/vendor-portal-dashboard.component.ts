import { Component, OnInit, ChangeDetectorRef, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ApiService } from '@core/services/api.service';
import { SupplierService } from '@features/accounting/services/supplier.service';
import { Subject, of, forkJoin } from 'rxjs';
import { catchError, switchMap, takeUntil } from 'rxjs/operators';
import { NotificationService } from '@core/services/notification.service';
import { SupplierForm, SupplierAddress, SupplierContract } from '@core/models/supplier.models';
import { environment } from '@environments/environment';

@Component({
  selector: 'app-vendor-portal-dashboard',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './vendor-portal-dashboard.component.html',
  styleUrls: ['./vendor-portal-dashboard.component.scss']
})
export class VendorPortalDashboardComponent implements OnInit, OnDestroy {
  isLoading = true;
  vendorDetails: SupplierForm | null = null;
  addresses: SupplierAddress[] = [];
  contracts: SupplierContract[] = [];

  // Lookups for meaningful names instead of IDs
  countries: any[] = [];
  states: any[] = [];

  private destroy$ = new Subject<void>();

  constructor(
    private http: HttpClient,
    private api: ApiService,
    private supplierService: SupplierService,
    private cdr: ChangeDetectorRef,
    private notify: NotificationService
  ) {}

  ngOnInit(): void {
    this.loadVendorData();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadVendorData(): void {
    this.isLoading = true;

    // 1. Get user mapping to find PartyId
    const apiUrl = `${environment.apiUrl}/${environment.apiVersion}/UserPartyMapping/my-vendor`;
    
    this.http.get<any>(apiUrl).pipe(
      takeUntil(this.destroy$),
      switchMap((res) => {
        if (!res?.success || !res?.data) {
          throw new Error('No active vendor mapping found for your account.');
        }
        const partyId = res.data;
        
        // 2. Fetch Supplier Data + Lookups
        return forkJoin({
          supplier: this.supplierService.getById(partyId),
          lookups: this.supplierService.getFormLookups()
        });
      }),
      catchError((err) => {
        this.notify.warning(err.message || 'Could not load vendor data.');
        this.isLoading = false;
        this.cdr.detectChanges();
        return of(null);
      })
    ).subscribe((result: any) => {
      if (result) {
        this.vendorDetails = result.supplier.data;
        this.addresses = result.supplier.addresses || [];
        this.contracts = result.supplier.contracts || [];
        
        this.countries = result.lookups.data.countries || [];
        this.states = result.lookups.data.states || [];
      }
      this.isLoading = false;
      this.cdr.detectChanges();
    });
  }

  getCountryName(id: number): string {
    return this.countries.find(c => c.id === id)?.countryName || 'N/A';
  }

  getStateName(id: number): string {
    return this.states.find(s => s.id === id)?.stateName || 'N/A';
  }
}
