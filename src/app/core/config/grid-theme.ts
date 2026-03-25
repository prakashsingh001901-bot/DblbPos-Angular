import { themeQuartz } from 'ag-grid-community';

/**
 * Shared AG Grid v35 theme for all list pages.
 *
 * KEY v35 ARCHITECTURE:
 *   chromeBackgroundColor → drives headerBackgroundColor, panel & menu bg
 *   oddRowBackgroundColor defaults to backgroundColor (= same as even rows)
 *   accentColor → drives hover, selection, focus ring, checkbox
 *
 * No external CSS files needed — the Theme API injects all CSS via JS.
 */
export const appGridTheme = themeQuartz.withParams({
  /* ── Base colors ── */
  backgroundColor: '#ffffff',
  foregroundColor: '#1e293b',
  chromeBackgroundColor: '#f0f3f8',
  borderColor: '#d0d5dd',

  /* ── Header ── */
  headerBackgroundColor: '#f0f3f8',
  headerTextColor: '#344054',
  headerFontWeight: 700,
  headerFontSize: 11,
  headerHeight: 44,
  headerColumnBorder: true,
  headerRowBorder: true,
  columnBorder: false,

  /* ── Rows — visible zebra + warm brand hover ── */
  oddRowBackgroundColor: '#f8f9fb',
  rowBorder: true,
  rowHoverColor: '#fff4e6',
  selectedRowBackgroundColor: '#ffedcc',
  rowHeight: 44,

  /* ── Brand accent (orange) ── */
  accentColor: '#FF9F43',

  /* ── Typography ── */
  fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
  fontSize: 13,

  /* ── Sizing ── */
  cellHorizontalPadding: 14,
  spacing: 6,
  borderRadius: 4,
  wrapperBorderRadius: 0,
  wrapperBorder: false,
});
