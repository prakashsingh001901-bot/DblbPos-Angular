import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { SearchableSelectComponent } from '../searchable-select/searchable-select.component';

/**
 * Shared Attribute Accordion — replaces duplicated Header/Footer attribute
 * accordion sections across all Purchase (and future Sales) Add/Edit pages.
 *
 * Matches Blazor listAllAttributeMaster Header/Footer rendering in
 * PurchaseOrderAdd.razor, PurchaseInvoiceAdd.razor, PurchaseQuotationAdd.razor, etc.
 *
 * The component is purely presentational. Attribute objects are passed by reference,
 * so mutations to defaultValue / defaultDateValue flow back to the parent automatically.
 *
 * Usage in parent template:
 *   <app-attribute-accordion
 *     [attributes]="headerAttributes"
 *     title="Header Attribute"
 *     accordionId="accordionMain"
 *     namePrefix="hdrAttr_">
 *   </app-attribute-accordion>
 *
 *   <app-attribute-accordion
 *     [attributes]="footerAttributes"
 *     title="Footer Attribute"
 *     accordionId="accordionFooter"
 *     namePrefix="ftrAttr_">
 *   </app-attribute-accordion>
 */
@Component({
  selector: 'app-attribute-accordion',
  standalone: true,
  imports: [CommonModule, FormsModule, SearchableSelectComponent],
  templateUrl: './attribute-accordion.component.html',
  styleUrls: ['./attribute-accordion.component.scss']
})
export class AttributeAccordionComponent {
  /** Filtered attribute list (Header or Footer) — sorted by sequenceNo in parent */
  @Input() attributes: any[] = [];

  /** Accordion heading text */
  @Input() title = 'Attribute';

  /** Unique accordion id — prevents Bootstrap collapse conflicts when multiple accordions exist on the same page */
  @Input() accordionId = 'accordionAttr';

  /** Prefix for ngModel [name] attributes — ensures form-control names are unique per section */
  @Input() namePrefix = 'attr_';

  /** Whether the accordion starts expanded (default: collapsed) */
  @Input() startExpanded = false;

  /** Helper: get unique key for an attribute (handles both attributeMasterDetailsId and attributeID) */
  attrKey(attr: any): string | number {
    return attr.attributeMasterDetailsId ?? attr.attributeID ?? attr.id ?? 0;
  }

  /** Helper: get dropdown values list (handles both attributeValuesList and attributeValues) */
  attrValues(attr: any): any[] {
    return attr.attributeValuesList ?? attr.attributeValues ?? [];
  }
}
