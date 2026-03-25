import { Component, OnInit, OnDestroy, ChangeDetectorRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { DynamicReportService } from '../../services/dynamic-report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

@Component({
  selector: 'app-dynamic-report-list',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, AgGridAngular],
  templateUrl: './dynamic-report-list.component.html',
  styleUrls: ['./dynamic-report-list.component.scss']
})
export class DynamicReportListComponent implements OnInit, OnDestroy {
  rowData: any[] = [];
  isLoading = true;
  private gridApi!: GridApi;
  private destroy$ = new Subject<void>();

  columnDefs: ColDef[] = [
    {
      headerName: 'S.No',
      valueGetter: 'node.rowIndex + 1',
      width: 70,
      filter: false,
      sortable: false,
      suppressSizeToFit: true
    },
    {
      headerName: 'Report Name',
      field: 'ReportName',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 80,
      wrapText: true,
      autoHeight: true,
      cellRenderer: (p: any) => `<a class="cell-link">${p.value ?? ''}</a>`,
      onCellClicked: (p: any) => this.zone.run(() => this.openReport(p.data))
    },
    {
      headerName: 'Module',
      field: 'Module',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 1,
      minWidth: 150,
      wrapText: true,
      autoHeight: true
    },
    {
      headerName: 'Description',
      field: 'Description',
      filter: 'agTextColumnFilter',
      sortable: true,
      flex: 2,
      minWidth: 200,
      wrapText: true,
      autoHeight: true,
      cellStyle: { 'white-space': 'normal', 'word-wrap': 'break-word', 'line-height': '1.4' }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true,
    floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy',
    animateRows: true,
    pagination: true,
    paginationPageSize: 15,
    paginationPageSizeSelector: [10, 15, 25, 50, 100],
    domLayout: 'normal',
    suppressCellFocus: true,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No dynamic reports found</p></div>'
  };

  constructor(
    private dynamicReportService: DynamicReportService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private router: Router,
    private cdr: ChangeDetectorRef,
    private zone: NgZone
  ) {}

  ngOnInit(): void {}

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  onGridReady(e: GridReadyEvent): void {
    this.gridApi = e.api;
    this.loadData();
  }

  private loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.dynamicReportService.getAllReports().pipe(takeUntil(this.destroy$)).subscribe({
      next: (res) => {
        if (res?.success && Array.isArray(res.data)) {
          this.rowData = res.data.sort((a: any, b: any) => {
            const modA = (a.Module || '').toLowerCase();
            const modB = (b.Module || '').toLowerCase();
            if (modA !== modB) return modA.localeCompare(modB);
            return (a.Description || '').toLowerCase().localeCompare((b.Description || '').toLowerCase());
          });
        } else {
          this.rowData = [];
        }
        this.isLoading = false;
        if (!this.rowData.length) {
          this.gridApi?.showNoRowsOverlay();
        } else {
          this.gridApi?.hideOverlay();
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to load dynamic reports');
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  openReport(report: any): void {
    this.router.navigate(['/app/dynamic-reports/view'], { queryParams: { report: report.ReportName } });
  }
}
