/**
 * Design tokens for the data grid.
 *
 * Tokens are CSS custom properties whose DEFAULTS derive from the MUI theme
 * (see `use-data-table-tokens.ts`). They are an optional override surface — the
 * MUI theme remains the single source of truth. This mirrors how MUI X DataGrid
 * exposes `--DataGrid-*` variables that default from `palette.DataGrid`.
 */

export type DataTableDensity = 'compact' | 'standard' | 'comfortable';

export interface DensityTokens {
    /** Row / header heights are intrinsic layout dimensions, kept in px. */
    rowHeight: number;
    headerHeight: number;
    /** Cell padding, expressed in `theme.spacing()` UNITS (resolver multiplies by the theme's spacing). */
    cellPaddingX: number;
    cellPaddingY: number;
    /** Header cell vertical padding, in `theme.spacing()` units (kept small so the header can be shorter than a row). */
    headerPaddingY: number;
    /** Font-size multiplier applied to `theme.typography.body2.fontSize` (so size follows the theme). */
    fontScale: number;
}

// Padding is in spacing units and font-size is a scale on the theme's body2 size, so
// both track the MUI theme (`spacing` = 8px and `body2` = 0.875rem by default reproduce
// the previous 8/16px padding and 0.8125/0.875/0.9375rem sizes).
// Heights are MIN floors (wrapped content grows a row). 2.1 header: 36 / 44 / 52 with its own,
// smaller vertical padding (2.0 used 40 / 52 / 64 and the cell padding — see the theming docs
// for the configuration that restores the 2.0 look).
export const DENSITY_PRESETS: Record<DataTableDensity, DensityTokens> = {
    compact: { rowHeight: 36, headerHeight: 36, cellPaddingX: 1, cellPaddingY: 0.75, headerPaddingY: 0.75, fontScale: 0.9286 },
    standard: { rowHeight: 48, headerHeight: 44, cellPaddingX: 2, cellPaddingY: 2, headerPaddingY: 1, fontScale: 1 },
    comfortable: { rowHeight: 60, headerHeight: 52, cellPaddingX: 2.5, cellPaddingY: 2.5, headerPaddingY: 1.25, fontScale: 1.0714 },
};

/** Named looks for the grid's sections. They set `--dt-*` tokens only, never markup. */
export interface DataTableVariants {
    /** Header band: `'subtle'` (grey, default), `'plain'` (paper, strong bottom rule), `'tinted'` (primary tint). */
    header?: 'subtle' | 'plain' | 'tinted';
    /** Selected rows: `'tint'` (primary tint, default) or `'neutral'` (`action.selected` grey, the 2.0 look). */
    selection?: 'tint' | 'neutral';
    /** Bulk actions bar: `'soft'` (primary tint, default), `'solid'` (primary fill, the 2.0 look) or `'neutral'` (dark bar). */
    bulkBar?: 'soft' | 'solid' | 'neutral';
}

/** The variant used for a section that isn't set. */
export const DEFAULT_VARIANTS: Required<DataTableVariants> = { header: 'subtle', selection: 'tint', bulkBar: 'soft' };

/**
 * The themeable CSS-variable names. Keep this the single registry of token names
 * so render components and the resolver never drift.
 */
export const DT_VARS = {
    borderColor: '--dt-border-color',
    headerBg: '--dt-header-bg',
    headerColor: '--dt-header-color',
    /** Header row's bottom rule, a `border` shorthand (default `1px solid var(--dt-border-color)`). */
    headerBorder: '--dt-header-border',
    headerPaddingY: '--dt-header-padding-y',
    rowBg: '--dt-row-bg',
    rowBgHover: '--dt-row-bg-hover',
    rowBgSelected: '--dt-row-bg-selected',
    rowBgStripe: '--dt-row-bg-stripe',
    /** Line between body rows, a `border` shorthand (default: a lighter `--dt-border-color`). */
    rowBorder: '--dt-row-border',
    pinnedBg: '--dt-pinned-bg',
    pinnedShadow: '--dt-pinned-shadow',
    resizeHandle: '--dt-resize-handle',
    /** Keyboard focus ring colour; meets 3:1 against the grid surfaces by default. */
    focusRing: '--dt-focus-ring',
    bulkBarBg: '--dt-bulkbar-bg',
    bulkBarFg: '--dt-bulkbar-fg',
    /** `keepRowsWhileLoading`: the moving line under the headings, and how far the old rows fade. */
    refreshColor: '--dt-refresh-color',
    refreshOpacity: '--dt-refresh-opacity',
    rowHeight: '--dt-row-height',
    headerHeight: '--dt-header-height',
    cellPaddingX: '--dt-cell-padding-x',
    cellPaddingY: '--dt-cell-padding-y',
    fontSize: '--dt-font-size',
    radius: '--dt-radius',
    zHeader: '--dt-z-header',
    zPinned: '--dt-z-pinned',
    zRowPinned: '--dt-z-row-pinned',
} as const;

export type DataTableVarName = (typeof DT_VARS)[keyof typeof DT_VARS];
