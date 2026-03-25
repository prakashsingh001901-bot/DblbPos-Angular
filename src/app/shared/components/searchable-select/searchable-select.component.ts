import {
  Component, Input, Output, EventEmitter, OnInit, OnChanges, OnDestroy,
  SimpleChanges, ViewChild, ElementRef, HostListener, ChangeDetectorRef,
  forwardRef, ChangeDetectionStrategy, AfterViewInit
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, NG_VALUE_ACCESSOR, ControlValueAccessor } from '@angular/forms';

export interface SelectOption {
  value: any;
  label: string;
  /** Optional secondary text shown on the right side */
  sublabel?: string;
  /** Raw source object — preserved for multi-column rendering */
  _raw?: any;
}

/** Column definition for multi-column grid dropdown — matches Blazor RadzenDropDownDataGridColumn */
export interface ColumnDef {
  /** Property name on the data object */
  field: string;
  /** Column header title */
  header: string;
  /** CSS width (e.g. '140px', '260px') */
  width?: string;
  /** Optional value transform for display (e.g. boolean → Yes/No) */
  format?: (value: any, row: any) => string;
}

@Component({
  selector: 'app-searchable-select',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './searchable-select.component.html',
  styleUrls: ['./searchable-select.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{
    provide: NG_VALUE_ACCESSOR,
    useExisting: forwardRef(() => SearchableSelectComponent),
    multi: true
  }]
})
export class SearchableSelectComponent implements OnInit, OnChanges, OnDestroy, AfterViewInit, ControlValueAccessor {
  /** Raw options — accepts SelectOption[] or any object array with valueField/labelField */
  @Input() options: any[] = [];

  /** Property name to use as value (when passing raw objects instead of SelectOption[]) */
  @Input() valueField = 'value';

  /** Property name to use as label */
  @Input() labelField = 'label';

  /** Property name for sublabel (optional) */
  @Input() sublabelField = '';

  /**
   * Multi-column grid definitions — matches Blazor RadzenDropDownDataGridColumn.
   * When provided, the dropdown renders a table-header + grid rows instead of a simple list.
   */
  @Input() columns: ColumnDef[] = [];

  /** Placeholder text */
  @Input() placeholder = 'Choose...';

  /** Disable the control */
  @Input() disabled = false;

  /** Show a clear (×) button when a value is selected */
  @Input() allowClear = false;

  /** Max height of dropdown panel in px */
  @Input() maxHeight = 240;

  /** Show search input only if options exceed this count */
  @Input() searchThreshold = 6;

  @Output() selectionChange = new EventEmitter<any>();

  @ViewChild('trigger', { static: true }) triggerRef!: ElementRef<HTMLDivElement>;
  @ViewChild('searchInput') searchInputRef!: ElementRef<HTMLInputElement>;
  @ViewChild('panel', { static: true }) panelRef!: ElementRef<HTMLDivElement>;

  isOpen = false;
  searchText = '';
  highlightIndex = -1;
  selectedLabel = '';
  panelStyle: Record<string, string> = {};
  openAbove = false;
  dynamicMaxHeight = 240;

  private _value: any = null;
  private scrollHandler: ((e: Event) => void) | null = null;
  private normalizedOptions: SelectOption[] = [];
  private onChange: (val: any) => void = () => {};
  private onTouched: () => void = () => {};
  private panelInBody = false;

  constructor(private cdr: ChangeDetectorRef, private elRef: ElementRef) {}

  ngOnInit(): void {
    this.normalizeOptions();
  }

  ngAfterViewInit(): void {
    // no-op — panel starts hidden inside component
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['options'] || changes['valueField'] || changes['labelField'] || changes['sublabelField'] || changes['columns']) {
      this.normalizeOptions();
      this.updateLabel();
    }
  }

  ngOnDestroy(): void {
    this.returnPanelToHost();
    this.detachScrollClose();
    this.isOpen = false;
  }

  /** ControlValueAccessor */
  writeValue(val: any): void {
    this._value = val;
    this.updateLabel();
    this.cdr.markForCheck();
  }

  registerOnChange(fn: any): void { this.onChange = fn; }
  registerOnTouched(fn: any): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void {
    this.disabled = isDisabled;
    this.cdr.markForCheck();
  }

  get value(): any { return this._value; }

  /** Whether multi-column grid mode is active */
  get isGrid(): boolean { return this.columns.length > 0; }

  get filteredOptions(): SelectOption[] {
    if (!this.searchText.trim()) return this.normalizedOptions;
    const q = this.searchText.toLowerCase().trim();
    return this.normalizedOptions.filter(o => {
      // In grid mode, search across all column field values
      if (this.isGrid && o._raw) {
        return this.columns.some(col => {
          const val = o._raw[col.field];
          return val != null && String(val).toLowerCase().includes(q);
        });
      }
      return o.label.toLowerCase().includes(q) ||
        (o.sublabel && o.sublabel.toLowerCase().includes(q));
    });
  }

  /** Get a cell value for a grid column, applying format if defined */
  getCellValue(opt: SelectOption, col: ColumnDef): string {
    if (!opt._raw) return '';
    const raw = opt._raw[col.field];
    if (col.format) return col.format(raw, opt._raw);
    return raw != null ? String(raw) : '';
  }

  get showSearch(): boolean {
    return this.normalizedOptions.length > this.searchThreshold;
  }

  toggle(): void {
    if (this.disabled) return;
    this.isOpen ? this.close() : this.open();
  }

  open(): void {
    if (this.disabled || this.isOpen) return;
    this.isOpen = true;
    this.searchText = '';
    this.highlightIndex = -1;
    this.updatePanelPosition();
    this.cdr.markForCheck();

    // Portal panel to body after Angular paints it visible
    setTimeout(() => {
      this.movePanelToBody();
      this.attachScrollClose();
      this.searchInputRef?.nativeElement?.focus();
      this.scrollToSelected();
    }, 0);
  }

  close(): void {
    if (!this.isOpen) return;
    this.returnPanelToHost();
    this.isOpen = false;
    this.searchText = '';
    this.detachScrollClose();
    this.onTouched();
    this.cdr.markForCheck();
  }

  selectOption(opt: SelectOption): void {
    this._value = opt.value;
    this.selectedLabel = opt.label;
    this.onChange(opt.value);
    this.selectionChange.emit(opt.value);
    this.close();
  }

  /** Clear current selection and emit null */
  clearSelection(event: MouseEvent): void {
    event.stopPropagation();
    this._value = null;
    this.selectedLabel = '';
    this.onChange(null);
    this.selectionChange.emit(null);
    this.cdr.markForCheck();
  }

  isSelected(opt: SelectOption): boolean {
    // eslint-disable-next-line eqeqeq
    return opt.value == this._value;
  }

  onKeyDown(event: KeyboardEvent): void {
    const opts = this.filteredOptions;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.highlightIndex = Math.min(this.highlightIndex + 1, opts.length - 1);
        this.scrollToHighlighted();
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.highlightIndex = Math.max(this.highlightIndex - 1, 0);
        this.scrollToHighlighted();
        break;
      case 'Enter':
        event.preventDefault();
        if (this.highlightIndex >= 0 && this.highlightIndex < opts.length) {
          this.selectOption(opts[this.highlightIndex]);
        }
        break;
      case 'Escape':
        event.preventDefault();
        this.close();
        break;
    }
    this.cdr.markForCheck();
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    if (!this.isOpen) return;
    const target = event.target as Node;
    if (this.elRef.nativeElement.contains(target)) return;
    if (this.panelRef?.nativeElement?.contains(target)) return;
    this.close();
  }

  @HostListener('window:resize')
  onWindowResize(): void {
    if (this.isOpen) this.close();
  }

  trackByValue(_: number, opt: SelectOption): any {
    return opt.value;
  }

  // ── Portal helpers ──

  private movePanelToBody(): void {
    if (this.panelInBody || !this.panelRef?.nativeElement) return;
    document.body.appendChild(this.panelRef.nativeElement);
    this.panelInBody = true;
  }

  private returnPanelToHost(): void {
    if (!this.panelInBody || !this.panelRef?.nativeElement) return;
    const container = this.elRef.nativeElement.querySelector('.ss-container');
    if (container) {
      container.appendChild(this.panelRef.nativeElement);
    }
    this.panelInBody = false;
  }

  // ── Position helpers ──

  private updatePanelPosition(): void {
    const rect = this.triggerRef.nativeElement.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const searchH = this.normalizedOptions.length > this.searchThreshold ? 44 : 0;

    // In grid mode, auto-expand panel width to fit columns
    let panelWidth = rect.width;
    if (this.isGrid) {
      const totalColWidth = this.columns.reduce((sum, col) => {
        const w = col.width ? parseInt(col.width, 10) : 120;
        return sum + (isNaN(w) ? 120 : w);
      }, 0);
      panelWidth = Math.max(panelWidth, totalColWidth + 24); // 24px for padding/scrollbar
      // Don't exceed viewport width
      panelWidth = Math.min(panelWidth, window.innerWidth - rect.left - 16);
    }

    // Only open above when truly no room below viewport
    this.openAbove = spaceBelow < 100 && spaceAbove > 150;

    if (this.openAbove) {
      this.dynamicMaxHeight = Math.max(Math.min(this.maxHeight, spaceAbove - searchH - 16), 80);
      this.panelStyle = {
        'position': 'fixed',
        'bottom': (window.innerHeight - rect.top + 4) + 'px',
        'left': rect.left + 'px',
        'width': panelWidth + 'px',
        'top': 'auto',
        'right': 'auto'
      };
    } else {
      this.dynamicMaxHeight = Math.max(Math.min(this.maxHeight, spaceBelow - searchH - 16), 80);
      this.panelStyle = {
        'position': 'fixed',
        'top': (rect.bottom + 4) + 'px',
        'left': rect.left + 'px',
        'width': panelWidth + 'px',
        'bottom': 'auto',
        'right': 'auto'
      };
    }
  }

  private attachScrollClose(): void {
    this.scrollHandler = (e: Event) => {
      if (this.panelRef?.nativeElement?.contains(e.target as Node)) return;
      if (this.isOpen) this.close();
    };
    document.addEventListener('scroll', this.scrollHandler, true);
  }

  private detachScrollClose(): void {
    if (this.scrollHandler) {
      document.removeEventListener('scroll', this.scrollHandler, true);
      this.scrollHandler = null;
    }
  }

  private normalizeOptions(): void {
    if (!this.options?.length) {
      this.normalizedOptions = [];
      return;
    }

    // Check if already SelectOption format
    const first = this.options[0];
    if ('value' in first && 'label' in first && this.valueField === 'value' && this.labelField === 'label') {
      this.normalizedOptions = this.options.map((o: any) => ({
        ...o,
        _raw: o._raw ?? o
      }));
    } else {
      this.normalizedOptions = this.options.map((o: any) => ({
        value: o[this.valueField],
        label: String(o[this.labelField] ?? ''),
        sublabel: this.sublabelField ? String(o[this.sublabelField] ?? '') : undefined,
        _raw: o
      }));
    }
  }

  private updateLabel(): void {
    if (this._value == null || this._value === 0 || this._value === '') {
      this.selectedLabel = '';
      return;
    }
    // eslint-disable-next-line eqeqeq
    const found = this.normalizedOptions.find(o => o.value == this._value);
    this.selectedLabel = found ? found.label : '';
  }

  private scrollToSelected(): void {
    if (!this.panelRef) return;
    const idx = this.filteredOptions.findIndex(o => this.isSelected(o));
    if (idx >= 0) {
      this.highlightIndex = idx;
      setTimeout(() => this.scrollToHighlighted(), 0);
    }
  }

  private scrollToHighlighted(): void {
    if (!this.panelRef) return;
    const panel = this.panelRef.nativeElement;
    const items = panel.querySelectorAll('.ss-option');
    if (items[this.highlightIndex]) {
      items[this.highlightIndex].scrollIntoView({ block: 'nearest' });
    }
  }
}
