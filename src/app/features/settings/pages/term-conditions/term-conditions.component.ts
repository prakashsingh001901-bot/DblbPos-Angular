import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { AgGridAngular } from 'ag-grid-angular';
import { ColDef, GridApi, GridReadyEvent, GridOptions } from 'ag-grid-community';
import { CompanyService } from '../../services/company.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-term-conditions',
  standalone: true,
  imports: [CommonModule, FormsModule, AgGridAngular, SearchableSelectComponent],
  templateUrl: './term-conditions.component.html',
  styleUrls: ['./term-conditions.component.scss']
})
export class TermConditionsComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  private gridApi!: GridApi;
  isLoading = true;
  isSaving = false;

  rowData: any[] = [];
  showModal = false;
  isEdit = false;
  modalTitle = 'Add Term Condition';

  selectedDocumentType = '';
  comments: { comments: string }[] = [];

  documentTypeOptions = [
    { value: 'Sales Invoice', label: 'Sales Invoice' },
    { value: 'Sales Order', label: 'Sales Order' },
    { value: 'Sales Quotation', label: 'Sales Quotation' },
    { value: 'Purchase Order', label: 'Purchase Order' },
    { value: 'Purchase Invoice', label: 'Purchase Invoice' },
    { value: 'Purchase Quotation', label: 'Purchase Quotation' },
    { value: 'Transfer', label: 'Transfer' },
    { value: 'Purchase ASN', label: 'Purchase ASN' }
  ];

  columnDefs: ColDef[] = [
    {
      headerName: 'Document Type', field: 'documentType', filter: 'agTextColumnFilter',
      sortable: true, flex: 1, minWidth: 200,
      cellRenderer: (p: any) => `<a class="grid-link">${p.value || ''}</a>`,
      onCellClicked: (p: any) => this.openEdit(p.data.documentType)
    },
    {
      headerName: 'Action', filter: false, sortable: false, width: 120, pinned: 'right',
      cellRenderer: () => `<div class="action-btns">
        <button class="btn-icon edit" data-action="edit" title="Edit"><i class="bi bi-pencil"></i></button>
        <button class="btn-icon delete" data-action="delete" title="Delete"><i class="bi bi-trash"></i></button>
      </div>`,
      onCellClicked: (p: any) => {
        const action = (p.event?.target as HTMLElement)
          .closest('[data-action]')?.getAttribute('data-action');
        if (action === 'edit') this.openEdit(p.data.documentType);
        if (action === 'delete') this.onDelete(p.data.documentType);
      }
    }
  ];

  defaultColDef: ColDef = {
    resizable: true, floatingFilter: true,
    filterParams: { buttons: ['reset'], debounceMs: 200 }
  };

  gridOptions: GridOptions = {
    theme: 'legacy', animateRows: true, pagination: true,
    paginationPageSize: 10, domLayout: 'normal', suppressCellFocus: true, rowHeight: 44,
    overlayLoadingTemplate: '<div class="grid-loading"><div class="grid-loading-spinner"></div><p>Loading...</p></div>',
    overlayNoRowsTemplate: '<div class="grid-empty"><div class="empty-icon"><i class="bi bi-inbox"></i></div><p>No records found</p></div>'
  };

  private allTermConditions: any[] = [];

  constructor(
    private companyService: CompanyService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef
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

  loadData(): void {
    this.isLoading = true;
    this.gridApi?.showLoadingOverlay();
    this.companyService.getTermConditions().pipe(takeUntil(this.destroy$)).subscribe({
      next: r => {
        this.allTermConditions = r.data ?? [];
        const distinctTypes = [...new Set(this.allTermConditions.map(t => t.documentType))];
        this.rowData = distinctTypes.map(dt => ({ documentType: dt }));
        this.isLoading = false;
        if (!this.rowData.length) this.gridApi?.showNoRowsOverlay();
        else this.gridApi?.hideOverlay();
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.gridApi?.showNoRowsOverlay();
        this.cdr.detectChanges();
      }
    });
  }

  openAdd(): void {
    this.isEdit = false;
    this.modalTitle = 'Add Term Condition';
    this.selectedDocumentType = '';
    this.comments = [{ comments: '' }];
    this.showModal = true;
  }

  openEdit(documentType: string): void {
    this.isEdit = true;
    this.modalTitle = 'Edit Term Condition';
    this.selectedDocumentType = documentType;
    const items = this.allTermConditions.filter(t => t.documentType === documentType);
    this.comments = items.length ? items.map(i => ({ comments: i.comments || '' })) : [{ comments: '' }];
    this.showModal = true;
  }

  closeModal(): void {
    this.showModal = false;
  }

  addCommentRow(): void {
    this.comments.push({ comments: '' });
  }

  removeComment(index: number): void {
    if (this.comments.length > 1) {
      this.comments.splice(index, 1);
    }
  }

  save(): void {
    if (!this.selectedDocumentType) {
      this.notify.error('Please select a Document Type'); return;
    }
    const validComments = this.comments.filter(c => c.comments?.trim());
    if (!validComments.length) {
      this.notify.error('Please enter at least one comment'); return;
    }

    this.isSaving = true;
    const items = validComments.map(c => ({
      id: 0,
      documentType: this.selectedDocumentType,
      comments: c.comments.trim()
    }));

    this.companyService.saveTermConditions(items, this.selectedDocumentType)
      .pipe(takeUntil(this.destroy$)).subscribe({
        next: r => {
          this.isSaving = false;
          if (r.success) {
            this.notify.success('Saved successfully');
            this.closeModal();
            this.loadData();
          } else {
            this.notify.error(r.message || 'Save failed');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isSaving = false;
          this.notify.error('Error saving');
          this.cdr.detectChanges();
        }
      });
  }

  onDelete(documentType: string): void {
    this.notify.confirm('Are you sure you want to delete this term condition?').then(confirmed => {
      if (!confirmed) return;
      this.companyService.deleteTermCondition(documentType).pipe(takeUntil(this.destroy$)).subscribe({
        next: r => {
          if (r.success) {
            this.notify.success('Deleted successfully');
            this.loadData();
          } else {
            this.notify.error(r.message || 'Delete failed');
          }
        }
      });
    });
  }
}
