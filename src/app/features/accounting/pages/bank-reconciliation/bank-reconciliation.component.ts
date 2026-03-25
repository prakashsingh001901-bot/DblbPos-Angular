import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, firstValueFrom } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { BankReconciliationService } from '../../services/bank-reconciliation.service';
import { NotificationService } from '@core/services/notification.service';
import { SearchableSelectComponent } from '@shared/components/searchable-select/searchable-select.component';

interface BankAccount {
  ledgerId: number;
  ledgerName: string;
}

interface ReconciliationRow {
  reconcileId: number;
  ledgerPostingId: number;
  date: string;
  ledgerName: string;
  voucherTypeName: string;
  voucherNo: string;
  chequeNo: string;
  chequeDate: string;
  debit: number;
  credit: number;
  statementDate: string | null;
  status: string;
}

@Component({
  selector: 'app-bank-reconciliation',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, SearchableSelectComponent],
  templateUrl: './bank-reconciliation.component.html',
  styleUrls: ['./bank-reconciliation.component.scss']
})
export class BankReconciliationComponent implements OnInit, OnDestroy {

  bankAccounts: BankAccount[] = [];
  rows: ReconciliationRow[] = [];

  // Filters
  selectedLedgerId = 0;
  fromDate = '';
  toDate = '';
  status = 'Unreconciled';

  // Summary
  drCompany = 0;
  crCompany = 0;
  drBank = 0;
  crBank = 0;
  drDifference = 0;
  crDifference = 0;

  isLoading = false;
  isSaving = false;
  isDataLoaded = false;

  // Excel import modal
  showImportModal = false;
  selectedFile: File | null = null;
  isUploading = false;

  private destroy$ = new Subject<void>();

  constructor(
    private bankRecoService: BankReconciliationService,
    private notification: NotificationService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    this.fromDate = this.formatDate(yesterday);
    this.toDate = this.formatDate(now);

    this.bankRecoService.getBankAccounts()
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          if (res?.success) {
            this.bankAccounts = res.data || [];
          }
        },
        error: () => this.notification.error('Failed to load bank accounts')
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  loadData(): void {
    if (!this.selectedLedgerId) {
      this.notification.warning('Please choose a bank account');
      return;
    }
    if (this.fromDate >= this.toDate) {
      this.notification.warning('Statement date "To" must be greater than "From"');
      return;
    }

    this.isLoading = true;
    this.bankRecoService.loadData(this.selectedLedgerId, this.fromDate, this.toDate, this.status)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isLoading = false;
          if (res?.success) {
            this.rows = (res.data || []).map((r: any) => ({
              ...r,
              statementDate: r.statementDate ? this.normalizeDate(r.statementDate) : null
            }));
            this.isDataLoaded = true;
            this.calculate();
          } else {
            this.notification.error(res?.message || 'Failed to load data');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isLoading = false;
          this.notification.error('Failed to load reconciliation data');
          this.cdr.detectChanges();
        }
      });
  }

  onStatementDateChange(): void {
    this.calculate();
  }

  calculate(): void {
    this.drCompany = 0;
    this.crCompany = 0;
    this.drBank = 0;
    this.crBank = 0;

    for (const row of this.rows) {
      this.drCompany += row.debit || 0;
      this.crCompany += row.credit || 0;
      if (row.statementDate) {
        this.drBank += row.debit || 0;
        this.crBank += row.credit || 0;
      }
    }

    this.drDifference = this.drCompany - this.drBank;
    this.crDifference = this.crCompany - this.crBank;
  }

  save(): void {
    if (!this.rows || this.rows.length === 0) {
      this.notification.warning('No data to save');
      return;
    }

    this.isSaving = true;
    const items = this.rows.map(r => ({
      ledgerPostingId: r.ledgerPostingId,
      statementDate: r.statementDate || null,
      status: r.status || ''
    }));

    this.bankRecoService.save(items)
      .pipe(takeUntil(this.destroy$))
      .subscribe({
        next: (res: any) => {
          this.isSaving = false;
          if (res?.success) {
            this.notification.success('Saved successfully');
            this.loadData();
          } else {
            this.notification.error(res?.message || 'Save failed');
          }
          this.cdr.detectChanges();
        },
        error: () => {
          this.isSaving = false;
          this.notification.error('Save failed');
          this.cdr.detectChanges();
        }
      });
  }

  // ─── Excel Import ───

  openImportModal(): void {
    if (!this.rows || this.rows.length === 0) {
      this.notification.error('No data displayed. Please apply filters first.');
      return;
    }
    this.showImportModal = true;
    this.selectedFile = null;
  }

  closeImportModal(): void {
    this.showImportModal = false;
    this.selectedFile = null;
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.selectedFile = input.files[0];
    }
  }

  async uploadFile(): Promise<void> {
    if (!this.selectedFile) {
      this.notification.warning('Please select an Excel file');
      return;
    }
    if (!this.rows || this.rows.length === 0) {
      this.notification.error('No data displayed. Please apply filters first.');
      return;
    }

    this.isUploading = true;
    try {
      const data = await this.selectedFile.arrayBuffer();
      const XLSX = await import('xlsx');
      const wb = XLSX.read(data, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const jsonData: any[] = XLSX.utils.sheet_to_json(ws, { defval: '' });

      if (!jsonData || jsonData.length === 0) {
        this.notification.warning('No data found in the Excel file');
        this.isUploading = false;
        return;
      }

      const excelRows: ReconciliationRow[] = jsonData.map(row => {
        const amount = parseFloat(row['Amount']) || 0;
        return {
          reconcileId: 0,
          ledgerPostingId: 0,
          date: '',
          ledgerName: (row['Particular'] || '').trim(),
          voucherTypeName: '',
          voucherNo: '',
          chequeNo: (row['Transaction No'] || '').toString().trim(),
          chequeDate: row['Transaction Date'] ? this.normalizeDate(row['Transaction Date']) : '',
          debit: amount > 0 ? amount : 0,
          credit: amount < 0 ? Math.abs(amount) : 0,
          statementDate: row['Statement Date'] ? this.normalizeDate(row['Statement Date']) : null,
          status: ''
        };
      });

      // Validate ledger name matches
      const firstLedgerName = this.rows[0]?.ledgerName?.toLowerCase()?.trim() || '';
      const mismatch = excelRows.some(r => r.ledgerName?.toLowerCase()?.trim() !== firstLedgerName);
      if (mismatch) {
        this.notification.error('All entries in the Excel must have the same Ledger Name as the current data.');
        this.isUploading = false;
        return;
      }

      // Match excel rows against current data
      for (const excelItem of excelRows) {
        const matched = this.rows.find(r =>
          r.ledgerName?.toLowerCase() === excelItem.ledgerName?.toLowerCase() &&
          r.chequeNo?.toLowerCase() === excelItem.chequeNo?.toLowerCase() &&
          this.datesMatch(r.chequeDate, excelItem.chequeDate) &&
          r.debit === excelItem.debit &&
          r.credit === excelItem.credit
        );

        if (matched) {
          matched.status = 'Matched';
          matched.statementDate = excelItem.statementDate;
        } else {
          // Check if already reconciled
          let alreadyReconciled = false;
          if (excelItem.chequeDate) {
            try {
              const res = await firstValueFrom(
                this.bankRecoService.findReconciled(this.selectedLedgerId, excelItem.chequeDate, excelItem.chequeNo)
              );
              if (res?.success && res.data?.length > 0) {
                const alreadyReco = res.data.find((p: any) => p.credit === excelItem.credit && p.debit === excelItem.debit);
                if (alreadyReco) {
                  this.rows.push({
                    ...excelItem,
                    status: 'Already Reconciled',
                    date: alreadyReco.statementDate || ''
                  });
                  alreadyReconciled = true;
                }
              }
            } catch { /* ignore */ }
          }

          if (!alreadyReconciled) {
            this.rows.push({
              ...excelItem,
              status: 'Extra',
              date: this.formatDate(new Date())
            });
          }
        }
      }

      // Mark unmatched rows
      for (const row of this.rows) {
        if (!row.status) {
          row.status = 'Not Matched';
        }
      }

      // Sort: Matched → Extra → Not Matched → others
      this.rows.sort((a, b) => {
        const order = (s: string) =>
          s === 'Matched' ? 0 : s === 'Extra' ? 1 : s === 'Not Matched' ? 2 : 3;
        return order(a.status) - order(b.status);
      });

      this.calculate();
      this.closeImportModal();
      this.notification.success('File uploaded successfully');
    } catch (err: any) {
      this.notification.error('Error reading Excel file: ' + (err?.message || ''));
    } finally {
      this.isUploading = false;
      this.cdr.detectChanges();
    }
  }

  downloadTemplate(): void {
    if (!this.rows || this.rows.length === 0) {
      this.notification.error('No data displayed. Please apply filters first.');
      return;
    }
    import('xlsx').then(XLSX => {
      const wsData = [['Particular', 'Transaction No', 'Transaction Date', 'Amount', 'Statement Date']];
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = [{ wch: 30 }, { wch: 20 }, { wch: 18 }, { wch: 15 }, { wch: 18 }];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'BankReconciliation');
      XLSX.writeFile(wb, 'BankReconciliation.xlsx');
    });
  }

  // ── Row helpers ──

  get sortedRows(): ReconciliationRow[] {
    return [...this.rows].sort((a, b) => {
      const order = (s: string) =>
        s === 'Matched' ? 0 : s === 'Extra' ? 1 : s === 'Not Matched' ? 2 : 3;
      return order(a.status) - order(b.status);
    });
  }

  isRowEditable(row: ReconciliationRow): boolean {
    return row.status !== 'Already Reconciled' && row.status !== 'Extra';
  }

  getStatusClass(status: string): string {
    switch (status) {
      case 'Matched': return 'active';
      case 'Already Reconciled': return 'active';
      case 'Extra': return 'pending';
      case 'Not Matched': return 'inactive';
      default: return 'draft';
    }
  }

  // ── Date utilities ──

  private formatDate(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private normalizeDate(dateStr: string): string {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return this.formatDate(d);
  }

  private datesMatch(d1: string, d2: string): boolean {
    if (!d1 && !d2) return true;
    if (!d1 || !d2) return false;
    return this.normalizeDate(d1) === this.normalizeDate(d2);
  }
}
