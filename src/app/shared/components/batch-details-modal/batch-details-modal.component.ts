import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

/**
 * Shared Batch Details Modal — reusable across Purchase Order, Purchase Invoice,
 * Sales Invoice, Returns, etc.
 *
 * Matches the Blazor batch modal pattern (EditBatchDetails / SaveBatchDetails / BatchDetailsClose).
 * UI consistent with PurchaseInvoice batch modal styling.
 *
 * Usage:
 *   <app-batch-details-modal
 *     [visible]="showBatchModal"
 *     [batchDetails]="currentBatchDetails"
 *     [productName]="currentBatchProductName"
 *     [qty]="currentBatchQty"
 *     [testerQty]="currentBatchTesterQty"
 *     [focQty]="currentBatchFocQty"
 *     [showTesterQtyColumn]="showTesterQtyColumn"
 *     [showFOCQtyColumn]="showFOCQtyColumn"
 *     (onSave)="onBatchSave($event)"
 *     (onClose)="onBatchClose($event)">
 *   </app-batch-details-modal>
 */
@Component({
  selector: 'app-batch-details-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './batch-details-modal.component.html',
  styleUrls: ['./batch-details-modal.component.scss']
})
export class BatchDetailsModalComponent {
  @Input() visible = false;
  @Input() batchDetails: any[] = [];
  @Input() productName = '';
  @Input() qty = 0;
  @Input() testerQty = 0;
  @Input() focQty = 0;
  @Input() showTesterQtyColumn = false;
  @Input() showFOCQtyColumn = false;

  /** Emitted when user clicks Save (passes the batch details array) */
  @Output() onSave = new EventEmitter<any[]>();
  /** Emitted when user clicks Reset/Close (boolean true = reset requested) */
  @Output() onClose = new EventEmitter<boolean>();

  save(): void {
    this.onSave.emit(this.batchDetails);
  }

  close(): void {
    this.onClose.emit(false);
  }

  reset(): void {
    this.onClose.emit(true);
  }
}
