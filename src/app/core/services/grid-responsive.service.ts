import { Injectable, NgZone } from '@angular/core';
import { GridApi, ColDef } from 'ag-grid-community';
import { Subject } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';

/**
 * Column priority levels for responsive hiding.
 * Lower number = higher priority (shown on smaller screens).
 *
 * Usage in ColDef: add `cellRendererParams: { priority: 2 }` or use
 * the helper `withPriority(colDef, priority)`.
 *
 * Priority 1: Always visible (primary identifier + actions)
 * Priority 2: Visible at ≥768px (key data columns)
 * Priority 3: Visible at ≥1024px (secondary data)
 * Priority 4: Visible at ≥1366px (tertiary info)
 * Priority 5: Visible at ≥1440px+ (nice-to-have)
 */

const PRIORITY_BREAKPOINTS: Record<number, number> = {
  1: 0,      // always visible
  2: 768,    // tablet+
  3: 1024,   // desktop+
  4: 1366,   // laptop+
  5: 1440    // large desktop
};

@Injectable({ providedIn: 'root' })
export class GridResponsiveService {
  private resize$ = new Subject<void>();
  private destroy$ = new Subject<void>();

  constructor(private ngZone: NgZone) {
    this.ngZone.runOutsideAngular(() => {
      window.addEventListener('resize', () => this.resize$.next());
    });
  }

  /**
   * Apply responsive column visibility to a grid.
   * Call this in `onGridReady` after setting the gridApi.
   *
   * @param gridApi - AG Grid API
   * @param columnDefs - original column definitions with priority metadata
   * @param componentDestroy$ - Subject that emits when the component is destroyed
   */
  applyResponsiveColumns(
    gridApi: GridApi,
    columnDefs: ColDef[],
    componentDestroy$: Subject<void>
  ): void {
    // Apply immediately
    this.updateColumnVisibility(gridApi, columnDefs);

    // Re-apply on resize (debounced)
    this.resize$.pipe(
      debounceTime(150),
      takeUntil(componentDestroy$)
    ).subscribe(() => {
      this.updateColumnVisibility(gridApi, columnDefs);
    });
  }

  /**
   * Helper to assign priority to a ColDef.
   * Priority 1 = always shown, 5 = only on large screens.
   */
  static withPriority(colDef: ColDef, priority: number): ColDef {
    return {
      ...colDef,
      cellRendererParams: {
        ...(colDef.cellRendererParams || {}),
        priority
      }
    };
  }

  /**
   * Hides/shows columns based on the current viewport width
   * and each column's priority level.
   *
   * On mobile (≤768px), also unpins all columns.
   */
  private updateColumnVisibility(gridApi: GridApi, columnDefs: ColDef[]): void {
    const width = window.innerWidth;
    const isMobile = width <= 768;

    const columnsToHide: string[] = [];
    const columnsToShow: string[] = [];

    for (const col of columnDefs) {
      const field = col.field || col.colId;
      if (!field) continue;

      const priority: number = col.cellRendererParams?.priority ?? 1;
      const breakpoint = PRIORITY_BREAKPOINTS[priority] ?? 0;

      if (width < breakpoint) {
        columnsToHide.push(field);
      } else {
        columnsToShow.push(field);
      }
    }

    if (columnsToHide.length > 0) {
      gridApi.setColumnsVisible(columnsToHide, false);
    }
    if (columnsToShow.length > 0) {
      gridApi.setColumnsVisible(columnsToShow, true);
    }

    // On mobile, unpin all columns to prevent horizontal scrolling
    if (isMobile) {
      const allColumns = gridApi.getColumns?.() ?? [];
      const pinnedColIds = allColumns
        .filter(col => col.isPinned())
        .map(col => col.getColId());
      if (pinnedColIds.length > 0) {
        gridApi.setColumnsPinned(pinnedColIds, null);
      }
    }

    gridApi.sizeColumnsToFit();
  }
}
