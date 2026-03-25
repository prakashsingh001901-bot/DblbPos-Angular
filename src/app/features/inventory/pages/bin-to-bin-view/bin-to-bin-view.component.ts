import { Component, OnInit, OnDestroy, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { BinToBinService } from '../../services/bin-to-bin.service';
import { NotificationService } from '@core/services/notification.service';
import { PermissionService } from '@core/services/permission.service';

/**
 * Bin To Bin View — matches Blazor BinToBinViewPage.razor
 * Read-only view with company info, transfer details (warehouse, from bin, to bin),
 * product lines table, print/PDF support
 */
@Component({
  selector: 'app-bin-to-bin-view',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './bin-to-bin-view.component.html',
  styleUrls: ['./bin-to-bin-view.component.scss']
})
export class BinToBinViewComponent implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();
  isLoading = true;
  transferId = 0;

  // ── View data ──
  master: any = null;
  details: any[] = [];
  company: any = {};

  // ── Actions dropdown ──
  showActionsDropdown = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private svc: BinToBinService,
    private notify: NotificationService,
    private cdr: ChangeDetectorRef,
    public permissions: PermissionService
  ) {}

  ngOnInit(): void {
    this.transferId = +(this.route.snapshot.paramMap.get('id') ?? 0);
    if (this.transferId > 0) {
      this.loadView();
    } else {
      this.notify.error('Invalid bin to bin transfer ID.');
      this.router.navigate(['/app/bintobin']);
    }
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  private loadView(): void {
    this.svc.getView(this.transferId).pipe(takeUntil(this.destroy$)).subscribe({
      next: (res: any) => {
        if (res?.success) {
          const d = res.data;
          this.master = d.master ?? {};
          this.details = d.details ?? [];
          this.company = d.company ?? {};
        } else {
          this.notify.error(res?.message ?? 'Bin to Bin transfer not found.');
          this.master = null;
        }
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        this.isLoading = false;
        this.master = null;
        this.notify.error('Failed to load bin to bin transfer.');
      }
    });
  }

  goBack(): void {
    this.router.navigate(['/app/bintobin']);
  }

  toggleActions(): void {
    this.showActionsDropdown = !this.showActionsDropdown;
  }

  closeActions(): void {
    this.showActionsDropdown = false;
  }

  onPrint(): void {
    this.closeActions();
    const el = document.getElementById('printable-form');
    if (!el) return;

    const printWin = window.open('', '', 'width=900,height=650');
    if (!printWin) return;

    const styleSheets = Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
      .map(n => n.outerHTML).join('\n');

    printWin.document.write(
      '<html><head><title>Bin To Bin Transfer</title>' + styleSheets +
      '<style>body{margin:0;padding:20px;background:#fff;font-family:Inter,-apple-system,BlinkMacSystemFont,sans-serif}@page{margin:10mm}.view-card{box-shadow:none;border:none}</style>' +
      '</head><body>' + el.outerHTML + '</body></html>'
    );
    printWin.document.close();

    printWin.onload = () => {
      printWin.focus();
      printWin.print();
      printWin.close();
    };
  }

  onPrintPdf(): void {
    this.closeActions();
    const element = document.getElementById('printable-form');
    if (!element) return;
    import('html2pdf.js').then((html2pdfModule: any) => {
      const html2pdf = html2pdfModule.default ?? html2pdfModule;
      const opt = {
        margin: [10, 10, 10, 10],
        filename: `BinToBin_${this.master.voucherNo || this.transferId}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };
      html2pdf().set(opt).from(element).save();
    }).catch(() => {
      this.notify.error('PDF generation failed. Please try Print instead.');
    });
  }

  onAddNew(): void {
    this.closeActions();
    this.router.navigate(['/app/bintobin/add']);
  }

  formatDate(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  formatDateTime(val: string): string {
    if (!val) return '';
    const d = new Date(val);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
           d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  }
}
