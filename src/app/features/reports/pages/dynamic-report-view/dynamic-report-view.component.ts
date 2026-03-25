import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule, ActivatedRoute } from '@angular/router';
import { DynamicReportService } from '../../services/dynamic-report.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

/** Represents a single dynamic control generated from backend param definitions */
interface DynamicControl {
  fieldId: string;
  paramName: string;
  label: string;
  fieldType: string;           // 'text' | 'date' | 'time' | 'offset' | 'Checkbox' | 'multiselect' | 'dropdown'
  mandatory: boolean;
  isDropDown: boolean;
  isDateTimePicker: boolean;
  isMultiselect: boolean;
  isCheckbox: boolean;
  isOffset: boolean;
  onChange: boolean;
  onChangeAffectedIds: string;
  isDependent: boolean;
  spName: string;
  // Runtime state
  value: string;
  checked: boolean;
  selectedValues: string[];    // For multiselect
  options: { id: string; text: string }[];
  loadingOptions: boolean;
  // UI state for multiselect dropdown
  _open?: boolean;
  _search?: string;
}

@Component({
  selector: 'app-dynamic-report-view',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, SearchableSelectComponent],
  templateUrl: './dynamic-report-view.component.html',
  styleUrls: ['./dynamic-report-view.component.scss']
})
export class DynamicReportViewComponent implements OnInit {
  loading = false;
  filtering = false;
  exporting = false;

  // Report selection
  allReports: any[] = [];
  selectedReportName = '';
  selectedReportDescription = '';

  // Dynamic controls
  controls: DynamicControl[] = [];
  procToCall = '';

  // Result data
  resultColumns: string[] = [];
  resultData: any[] = [];
  totalRecords = 0;
  maxDisplayRows = 100;
  fullResultData: any[] = [];

  // Pre-selected report from query param
  preSelectedReport = '';

  constructor(
    private dynamicReportService: DynamicReportService,
    private notify: NotificationService,
    public permissions: PermissionService,
    private router: Router,
    private route: ActivatedRoute,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      this.preSelectedReport = params['report'] || '';
    });
    this.loadAllReports();
  }

  // ── Report Loading ──

  private loadAllReports(): void {
    this.loading = true;
    this.dynamicReportService.getAllReports().subscribe({
      next: (res) => {
        if (res?.success && Array.isArray(res.data)) {
          this.allReports = res.data.map((r: any) => ({
            id: r.Applicable || r.ReportName,
            reportName: r.ReportName,
            description: r.Description || ''
          }));

          // Auto-select if pre-selected from query param
          if (this.preSelectedReport) {
            const found = this.allReports.find(
              (r: any) => r.reportName?.toLowerCase() === this.preSelectedReport.toLowerCase()
            );
            if (found) {
              this.selectedReportName = found.reportName;
              this.onReportChange();
            }
          }
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to load reports');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  onReportChange(): void {
    // Clear previous results
    this.controls = [];
    this.resultColumns = [];
    this.resultData = [];
    this.fullResultData = [];
    this.totalRecords = 0;
    this.procToCall = '';

    if (!this.selectedReportName) {
      this.selectedReportDescription = '';
      return;
    }

    // Set description
    const report = this.allReports.find(
      (r: any) => r.reportName === this.selectedReportName
    );
    this.selectedReportDescription = report?.description || '';

    // Load filters
    this.loading = true;
    this.dynamicReportService.getFilters(this.selectedReportName).subscribe({
      next: (res) => {
        if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
          this.buildControls(res.data);
          this.loadAllDropdowns();
        } else {
          this.notify.warning('No filters configured for this report');
        }
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to load report filters');
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Dynamic Control Building ──

  private buildControls(params: any[]): void {
    this.controls = [];
    if (params.length > 0 && params[0].SpName) {
      this.procToCall = params[0].SpName;
    }

    for (const p of params) {
      const fieldType = (p.FieldType || '').toLowerCase();
      const isDropDown = p.IsDropDown === true;
      const isDateTimePicker = p.IsDateTimePicker === true;
      const isMultiselect = isDropDown && fieldType === 'multiselect';
      const isCheckbox = fieldType === 'checkbox';
      const isOffset = fieldType === 'offset';
      const isTime = fieldType === 'time';
      const mandatory = p.Mandatory === '1' || p.Mandatory === true;

      let controlType = 'text';
      if (isDateTimePicker) controlType = 'date';
      else if (isTime) controlType = 'time';
      else if (isOffset) controlType = 'offset';
      else if (isCheckbox) controlType = 'checkbox';
      else if (isMultiselect) controlType = 'multiselect';
      else if (isDropDown) controlType = 'dropdown';

      const ctrl: DynamicControl = {
        fieldId: p.FieldId || '',
        paramName: p.ParamName || '',
        label: p.Label || p.ParamName || '',
        fieldType: controlType,
        mandatory,
        isDropDown: isDropDown && !isMultiselect,
        isDateTimePicker,
        isMultiselect,
        isCheckbox,
        isOffset,
        onChange: p.OnChange === true,
        onChangeAffectedIds: p.OnChangeAffectedIds || '',
        isDependent: p.IsDependent === true,
        spName: p.SpName || '',
        // Runtime state
        value: isOffset ? String(new Date().getTimezoneOffset()) : (isDateTimePicker ? this.todayISO() : ''),
        checked: false,
        selectedValues: [],
        options: [],
        loadingOptions: false
      };

      this.controls.push(ctrl);
    }
  }

  // ── Dropdown Loading ──

  private loadAllDropdowns(): void {
    // Skip the first dropdown (index 0 as per Blazor JS logic: `if (i != 0)`)
    // and load options for all IsDropDown / IsMultiselect controls
    const dropdownControls = this.controls.filter(
      c => (c.isDropDown || c.isMultiselect) && !c.isDependent
    );

    for (let i = 0; i < dropdownControls.length; i++) {
      const ctrl = dropdownControls[i];
      this.loadDropdownOptions(ctrl);
    }
  }

  private loadDropdownOptions(ctrl: DynamicControl): void {
    ctrl.loadingOptions = true;
    this.dynamicReportService.getDropdownData(this.selectedReportName, ctrl.paramName).subscribe({
      next: (res) => {
        if (res?.success && Array.isArray(res.data)) {
          ctrl.options = res.data.map((item: any) => ({
            id: String(item.IDCol ?? ''),
            text: String(item.ValueCol ?? '')
          }));
        }
        ctrl.loadingOptions = false;
        this.cdr.detectChanges();
      },
      error: () => {
        ctrl.loadingOptions = false;
        this.cdr.detectChanges();
      }
    });
  }

  onDropdownChange(ctrl: DynamicControl): void {
    if (!ctrl.onChange || !ctrl.onChangeAffectedIds) return;

    const affectedIds = ctrl.onChangeAffectedIds.split(',').map(id => id.trim()).filter(id => !!id);

    // Clear affected dropdowns
    for (const affId of affectedIds) {
      const affected = this.controls.find(c => c.fieldId === affId);
      if (affected) {
        affected.options = [];
        affected.value = '';
        affected.selectedValues = [];
      }
    }

    if (!ctrl.value || ctrl.value === 'Select') return;

    // Load cascading data
    this.dynamicReportService.getDropdownDataOnChange(
      this.selectedReportName,
      ctrl.fieldId,
      ctrl.value,
      ctrl.onChangeAffectedIds
    ).subscribe({
      next: (res) => {
        if (res?.success && res.data) {
          for (const affectedFieldId of Object.keys(res.data)) {
            const affected = this.controls.find(c => c.fieldId === affectedFieldId);
            if (affected && Array.isArray(res.data[affectedFieldId])) {
              affected.options = res.data[affectedFieldId].map((item: any) => ({
                id: String(item.IDCol ?? ''),
                text: String(item.ValueCol ?? '')
              }));
            }
          }
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to load cascading dropdown data');
      }
    });
  }

  // ── Multiselect Helpers ──

  isMultiselectOptionSelected(ctrl: DynamicControl, optionId: string): boolean {
    return ctrl.selectedValues.includes(optionId);
  }

  toggleMultiselectOption(ctrl: DynamicControl, optionId: string): void {
    const idx = ctrl.selectedValues.indexOf(optionId);
    if (idx >= 0) {
      ctrl.selectedValues.splice(idx, 1);
    } else {
      ctrl.selectedValues.push(optionId);
    }
    if (ctrl.onChange) {
      ctrl.value = ctrl.selectedValues.join(',');
      this.onDropdownChange(ctrl);
    }
  }

  selectAllMultiselect(ctrl: DynamicControl): void {
    ctrl.selectedValues = ctrl.options.map(o => o.id);
  }

  deselectAllMultiselect(ctrl: DynamicControl): void {
    ctrl.selectedValues = [];
  }

  getMultiselectDisplay(ctrl: DynamicControl): string {
    if (ctrl.selectedValues.length === 0) return 'Select ' + ctrl.label;
    if (ctrl.selectedValues.length === 1) {
      const opt = ctrl.options.find(o => o.id === ctrl.selectedValues[0]);
      return opt?.text || '1 selected';
    }
    return `${ctrl.selectedValues.length} selected`;
  }

  // ── Validation ──

  private validate(): boolean {
    for (const ctrl of this.controls) {
      if (!ctrl.mandatory) continue;

      if (ctrl.isCheckbox) continue; // Checkboxes don't need validation

      if (ctrl.isMultiselect) {
        if (ctrl.selectedValues.length === 0) {
          this.notify.warning(`Please select ${ctrl.label}`, 'Validation');
          return false;
        }
        continue;
      }

      if (ctrl.isDropDown || ctrl.fieldType === 'dropdown') {
        if (!ctrl.value || ctrl.value === 'Select' || ctrl.value === '') {
          this.notify.warning(`Please select ${ctrl.label}`, 'Validation');
          return false;
        }
        continue;
      }

      if (!ctrl.value || ctrl.value.trim() === '') {
        this.notify.warning(`Please enter ${ctrl.label}`, 'Validation');
        return false;
      }
    }
    return true;
  }

  // ── Filter Data ──

  filterData(): void {
    if (!this.validate()) return;

    const allVariables: Record<string, any> = {};

    for (const ctrl of this.controls) {
      if (ctrl.isCheckbox) {
        allVariables[ctrl.paramName] = ctrl.checked ? 1 : 0;
      } else if (ctrl.isMultiselect) {
        allVariables[ctrl.paramName] = ctrl.selectedValues.length > 0 ? ctrl.selectedValues.join(',') : '';
      } else if (ctrl.isDropDown || ctrl.fieldType === 'dropdown') {
        const val = ctrl.value;
        allVariables[ctrl.paramName] = (val === 'All' ? '' : val);
      } else if (ctrl.isOffset) {
        allVariables[ctrl.paramName] = ctrl.value;
      } else {
        allVariables[ctrl.paramName] = ctrl.value?.trim() || '';
      }
    }

    allVariables['ProcToCall'] = this.procToCall;
    const serialized = JSON.stringify(allVariables);

    this.filtering = true;
    this.dynamicReportService.filterData(serialized).subscribe({
      next: (res) => {
        if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
          this.fullResultData = res.data;
          this.totalRecords = res.data.length;
          this.resultColumns = Object.keys(res.data[0]);
          this.resultData = res.data.slice(0, this.maxDisplayRows);
        } else {
          this.fullResultData = [];
          this.totalRecords = 0;
          this.resultColumns = [];
          this.resultData = [];
          this.notify.info(res?.message || 'No records found');
        }
        this.filtering = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Failed to filter report data');
        this.filtering = false;
        this.cdr.detectChanges();
      }
    });
  }

  // ── Export to Excel ──

  exportToExcel(): void {
    if (this.fullResultData.length === 0) {
      // If no existing data, run the filter first then export
      if (!this.validate()) return;

      const allVariables: Record<string, any> = {};
      for (const ctrl of this.controls) {
        if (ctrl.isCheckbox) {
          allVariables[ctrl.paramName] = ctrl.checked ? 1 : 0;
        } else if (ctrl.isMultiselect) {
          allVariables[ctrl.paramName] = ctrl.selectedValues.length > 0 ? ctrl.selectedValues.join(',') : '';
        } else if (ctrl.isDropDown || ctrl.fieldType === 'dropdown') {
          const val = ctrl.value;
          allVariables[ctrl.paramName] = (val === 'All' ? '' : val);
        } else if (ctrl.isOffset) {
          allVariables[ctrl.paramName] = ctrl.value;
        } else {
          allVariables[ctrl.paramName] = ctrl.value?.trim() || '';
        }
      }
      allVariables['ProcToCall'] = this.procToCall;
      const serialized = JSON.stringify(allVariables);

      this.exporting = true;
      this.dynamicReportService.filterData(serialized).subscribe({
        next: (res) => {
          if (res?.success && Array.isArray(res.data) && res.data.length > 0) {
            this.doExcelExport(res.data);
          } else {
            this.notify.info('No records to export');
            this.exporting = false;
            this.cdr.detectChanges();
          }
        },
        error: () => {
          this.notify.error('Failed to get data for export');
          this.exporting = false;
          this.cdr.detectChanges();
        }
      });
    } else {
      this.doExcelExport(this.fullResultData);
    }
  }

  private doExcelExport(data: any[]): void {
    this.exporting = true;
    this.dynamicReportService.exportToExcel(data).subscribe({
      next: (blob: Blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = 'DynamicReport.xlsx';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        this.exporting = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.notify.error('Excel export failed');
        this.exporting = false;
        this.cdr.detectChanges();
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/app/dynamic-reports']);
  }

  // ── Helpers ──

  private todayISO(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  /** Check if a param uses "All" as default option (Cashier/Bank params) */
  isAllDefaultParam(ctrl: DynamicControl): boolean {
    const name = ctrl.paramName?.toLowerCase() || '';
    return name === 'cashiercode' || name === 'cashierid' || name === 'bankname';
  }
}
