/**
 * Styled slot primitives. Each uses MUI `styled(..., { name, slot })`, so the
 * grid participates in MUI theming exactly like a built-in component:
 * `components.MuiTanstackDataGrid.styleOverrides.{root,scroller,header,...}`.
 * Visuals read from the `--dt-*` design tokens (which default from the MUI theme).
 *
 * Each export is annotated with `DivSlot` — without an explicit, nameable type the
 * emitted `.d.ts` references pnpm-internal paths (TS2742) and the build fails.
 */
import { styled } from '@mui/material/styles';
import type { SxProps, Theme } from '@mui/material/styles';
import type { ForwardRefExoticComponent, HTMLAttributes, RefAttributes } from 'react';

import { DT_VARS } from '../../theme/tokens';

type DivSlot = ForwardRefExoticComponent<
    HTMLAttributes<HTMLDivElement> & { sx?: SxProps<Theme> } & RefAttributes<HTMLDivElement>
>;
export const GridRoot = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Root' })(({ theme }) => {
    const p = theme.palette as any;
    // box-shadow's x-offset isn't a logical property, so flip its sign under RTL.
    const sign = theme.direction === 'rtl' ? -1 : 1;
    const startEdgeShadow = `${2 * sign}px 0 4px -2px var(--dt-pinned-shadow)`;
    const endEdgeShadow = `${-2 * sign}px 0 4px -2px var(--dt-pinned-shadow)`;
    // Mode-dependent token defaults. Emitted scheme-conditionally so the grid
    // follows dark mode under MUI `cssVariables: true` + `colorSchemes` (where
    // `palette.mode` no longer reflects the active scheme). Overridable via
    // `palette.tanstackDataGrid.*` or the `--dt-*` variables.
    const darkTokens = {
        [DT_VARS.headerBg]: p.grey[900],
        [DT_VARS.rowBgStripe]: 'rgba(255,255,255,0.03)',
        [DT_VARS.pinnedShadow]: 'rgba(0,0,0,0.5)',
    };
    return {
        position: 'relative',
        // Flex column so the scroller can fill a fixed/`100%` height while the
        // toolbar and footer keep their size — header pins to the top, footer to
        // the bottom, body scrolls between them. Inert in auto-height mode.
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        fontSize: 'var(--dt-font-size)',
        // Self-framing card: a single outer border + rounded corners (consumes the
        // --dt-radius token) so the grid reads as a modern surface, not bare rules.
        backgroundColor: 'var(--dt-pinned-bg)',
        border: '1px solid var(--dt-border-color)',
        borderRadius: 'var(--dt-radius)',
        overflow: 'hidden',
        // Light defaults, then the dark-scheme overrides (spread so they win in dark mode).
        ...{
            [DT_VARS.headerBg]: p.grey[50],
            [DT_VARS.rowBgStripe]: 'rgba(0,0,0,0.02)',
            [DT_VARS.pinnedShadow]: 'rgba(0,0,0,0.18)',
        },
        ...(typeof theme.applyStyles === 'function'
            ? theme.applyStyles('dark', darkTokens)
            : p.mode === 'dark'
                ? darkTokens
                : {}),

        // ── Pinned columns (visuals only; sticky + offsets are inline in GridView) ──
        // Plain CSS keyed off the cells' data attributes, so a theme restyles it via
        // `styleOverrides.root` or the `--dt-pinned-bg` / `--dt-pinned-shadow` tokens.
        // Opaque base + row-tint overlay so scrolling content never bleeds through.
        '& [data-pinned]': {
            backgroundColor: 'var(--dt-pinned-bg)',
            backgroundImage: 'linear-gradient(var(--dt-row-bg), var(--dt-row-bg))',
        },
        '& [role="columnheader"][data-pinned], & [data-summary-row] [data-pinned]': {
            backgroundColor: 'var(--dt-header-bg)',
            backgroundImage: 'none',
        },
        // Edge shadow: always, or (default) only while content is scrolled under that side.
        '&[data-pinned-shadow="always"] [data-pinned-edge="start"], &[data-scrolled-start] [data-pinned-edge="start"]': {
            boxShadow: startEdgeShadow,
        },
        '&[data-pinned-shadow="always"] [data-pinned-edge="end"], &[data-scrolled-end] [data-pinned-edge="end"]': {
            boxShadow: endEdgeShadow,
        },

        // ── Built-in columns ──
        // The checkbox / expander cells are fixed-width and hold one centred control, so
        // they don't take the cell padding: a theme that widens `cell` / `headerCell`
        // padding no longer squeezes or shifts them. Target any of them with
        // `& [data-col-kind="selection" | "expand" | "actions"]`.
        '& [data-col-kind="selection"], & [data-col-kind="expand"]': {
            paddingInline: 0,
        },
    };
}) as unknown as DivSlot;

export const GridToolbar = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Toolbar' })(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(0.5),
    flexWrap: 'wrap',
    flexShrink: 0,
    minHeight: 52,
    paddingInline: theme.spacing(1.5),
    paddingBlock: theme.spacing(1),
    borderBottom: '1px solid var(--dt-border-color)',
})) as unknown as DivSlot;

// Contextual selection ("bulk actions") bar. Overlays the toolbar (GridView applies the
// absolute positioning — this slot must NOT), edge-to-edge and the same 52px height. Colours
// read from the --dt-bulkbar-* tokens (default: the primary palette), so it's themeable via
// the token, `styleOverrides.bulkActionsToolbar`, or `slotProps.bulkActionsToolbar` — like
// every other part. Layout is flexbox (the styled-Stack equivalent) to keep the DivSlot type.
export const GridBulkActionsToolbar = styled('div', { name: 'MuiTanstackDataGrid', slot: 'BulkActionsToolbar' })(({ theme }) => ({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(1.5),
    width: '100%',
    minHeight: 52,
    paddingInline: theme.spacing(1.5),
    backgroundColor: 'var(--dt-bulkbar-bg)',
    color: 'var(--dt-bulkbar-fg)',
    borderBottom: '1px solid var(--dt-border-color)',
})) as unknown as DivSlot;

export const GridScroller = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Scroller' })({
    position: 'relative',
    width: '100%',
    overflow: 'auto',
    // The single growing/shrinking child: fills a fixed-height root and `minHeight:0`
    // lets it shrink below content so the body (not the page) scrolls.
    flex: '1 1 auto',
    minHeight: 0,
}) as unknown as DivSlot;

export const GridHeader = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Header' })({
    position: 'sticky',
    top: 0,
    zIndex: 'var(--dt-z-header)' as unknown as number,
}) as unknown as DivSlot;

export const GridHeaderRow = styled('div', { name: 'MuiTanstackDataGrid', slot: 'HeaderRow' })({
    display: 'flex',
    minHeight: 'var(--dt-header-height)',
    background: 'var(--dt-header-bg)',
    borderBottom: '1px solid var(--dt-border-color)',
}) as unknown as DivSlot;

export const GridHeaderCell = styled('div', { name: 'MuiTanstackDataGrid', slot: 'HeaderCell' })(({ theme }) => ({
    // Header typography follows the theme's `subtitle2` variant (family / weight /
    // line-height / letter-spacing); only the size is density-driven via the token.
    ...theme.typography.subtitle2,
    fontSize: 'var(--dt-font-size)',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    position: 'relative',
    // Matches the body cell so header + data align; headerHeight is only a min floor.
    paddingBlock: 'var(--dt-cell-padding-y)',
    paddingInline: 'var(--dt-cell-padding-x)',
    color: 'var(--dt-header-color)',
    userSelect: 'none',
    outline: 'none',
    '&:focus-visible': { outline: '2px solid var(--dt-resize-handle)', outlineOffset: '-2px', zIndex: 1 },
    // No box-shadow column separator here — the per-column resize handle (rendered in
    // GridView) is the single vertical divider, so resizable columns don't show a double
    // line and non-resizable/pinned columns read cleanly. Column boundaries otherwise come
    // from the row borders + (for pinned columns) the pinned-edge shadow.
})) as unknown as DivSlot;

export const GridBody = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Body' })({}) as unknown as DivSlot;

export const GridRow = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Row' })({
    display: 'flex',
    minHeight: 'var(--dt-row-height)',
    background: 'var(--dt-row-bg)',
    borderBottom: '1px solid var(--dt-border-color)',
    transition: 'background-color 120ms ease',
    // The card's own bottom border closes the grid; drop the last row's rule.
    '&:last-of-type': { borderBottom: 'none' },
}) as unknown as DivSlot;

export const GridCell = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Cell' })(({ theme }) => ({
    // Body typography follows the theme's `body2` variant; size stays density-driven.
    ...theme.typography.body2,
    fontSize: 'var(--dt-font-size)',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    minWidth: 0,
    // Vertical padding is density-based too (like the horizontal): with `rowHeight` only a
    // MIN floor, single-line rows keep their density height, while wrapped / tall content
    // grows the row and keeps proper top/bottom breathing room instead of touching the edges.
    paddingBlock: 'var(--dt-cell-padding-y)',
    paddingInline: 'var(--dt-cell-padding-x)',
    outline: 'none',
    '&:focus-visible': { outline: '2px solid var(--dt-resize-handle)', outlineOffset: '-2px', zIndex: 1 },
})) as unknown as DivSlot;

// Wrapper around each body cell's rendered value. Static styles + data-attribute variants
// (instead of a per-cell `sx` object, which re-ran MUI's style system for every cell on
// every render). `data-wrap` = the column's `wrapText`; `data-align` = start | center | end.
export const GridCellContent = styled('span', { name: 'MuiTanstackDataGrid', slot: 'CellContent' })({
    minWidth: 0,
    width: '100%',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
    textOverflow: 'ellipsis',
    textAlign: 'start',
    '&[data-wrap]': { whiteSpace: 'normal', wordBreak: 'break-word', textOverflow: 'clip' },
    '&[data-align="center"]': { textAlign: 'center' },
    '&[data-align="end"]': { textAlign: 'end' },
}) as unknown as ForwardRefExoticComponent<HTMLAttributes<HTMLSpanElement> & RefAttributes<HTMLSpanElement>>;

// List view: one full-width cell per row hosting `renderListItem`. Body typography +
// density padding like a normal cell, but spans the whole row (no columns).
export const GridListItem = styled('div', { name: 'MuiTanstackDataGrid', slot: 'ListItem' })(({ theme }) => ({
    ...theme.typography.body2,
    fontSize: 'var(--dt-font-size)',
    boxSizing: 'border-box',
    display: 'flex',
    alignItems: 'center',
    width: '100%',
    minWidth: 0,
    paddingBlock: 'var(--dt-cell-padding-y)',
    paddingInline: 'var(--dt-cell-padding-x)',
    outline: 'none',
    '&:focus-visible': { outline: '2px solid var(--dt-resize-handle)', outlineOffset: '-2px', zIndex: 1 },
})) as unknown as DivSlot;

// Aggregation summary row — sticks to the bottom of the scroll viewport, above
// the (out-of-scroller) pagination footer. Sits inside the column-sized track so
// its cells align with the data columns and honour pinning.
export const GridFooterRow = styled('div', { name: 'MuiTanstackDataGrid', slot: 'FooterRow' })(({ theme }) => ({
    // Same theme-driven `subtitle2` treatment as the header (it's a summary/header-like row).
    ...theme.typography.subtitle2,
    fontSize: 'var(--dt-font-size)',
    display: 'flex',
    position: 'sticky',
    bottom: 0,
    zIndex: 'var(--dt-z-header)' as unknown as number,
    minHeight: 'var(--dt-row-height)',
    background: 'var(--dt-header-bg)',
    borderTop: '1px solid var(--dt-border-color)',
    color: 'var(--dt-header-color)',
})) as unknown as DivSlot;

// Pinned-row bands — sticky rowgroups inside the single scroller. The top band
// parks just under the (always-sticky) header; the bottom band parks above the
// aggregation footer. The exact `top`/`bottom` offsets depend on header/footer
// presence, so they're applied as inline style in GridView (not baked here). The
// opaque background stops scrolling center rows from bleeding through.
export const GridPinnedTopBand = styled('div', { name: 'MuiTanstackDataGrid', slot: 'PinnedTopBand' })({
    position: 'sticky',
    zIndex: 'var(--dt-z-row-pinned)' as unknown as number,
    background: 'var(--dt-pinned-bg)',
    boxShadow: '0 2px 4px -2px var(--dt-pinned-shadow)',
}) as unknown as DivSlot;

export const GridPinnedBottomBand = styled('div', { name: 'MuiTanstackDataGrid', slot: 'PinnedBottomBand' })({
    position: 'sticky',
    zIndex: 'var(--dt-z-row-pinned)' as unknown as number,
    background: 'var(--dt-pinned-bg)',
    boxShadow: '0 -2px 4px -2px var(--dt-pinned-shadow)',
}) as unknown as DivSlot;

export const GridDetailPanel = styled('div', { name: 'MuiTanstackDataGrid', slot: 'DetailPanel' })({
    boxSizing: 'border-box',
    width: '100%',
    padding: 'var(--dt-cell-padding-y) var(--dt-cell-padding-x)',
    background: 'var(--dt-pinned-bg)',
    borderBottom: '1px solid var(--dt-border-color)',
}) as unknown as DivSlot;

export const GridFooter = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Footer' })(({ theme }) => ({
    borderTop: '1px solid var(--dt-border-color)',
    // Held at its natural height so it pins to the bottom while the scroller flexes.
    flexShrink: 0,
    // Tame MUI's <TablePagination> so the footer is robust everywhere it's
    // embedded — including CSS-heavy hosts (Docusaurus, WordPress themes,
    // Tailwind/Bootstrap resets).
    //
    // - Root spans the full width (so it right-aligns and only wraps when the
    //   grid is genuinely narrow, never because the flex row shrink-wrapped it).
    //   With a `footerFilter` sibling it must NOT be forced to 100%, or the pager
    //   paints over the filter on a narrow screen — it sizes to its wrapper instead.
    // - overflow:visible kills MUI's private horizontal scrollbar.
    // - Padding aligns with the grid cells (default is a cramped 2px on the right).
    '& .MuiTablePagination-root': { overflow: 'visible', width: '100%' },
    '&[data-has-footer-filter] .MuiTablePagination-root': { width: 'auto', maxWidth: '100%' },
    '& .MuiTablePagination-spacer': { display: 'none' },
    '& .MuiTablePagination-toolbar': {
        // `height: auto` so the wrapped rows below stack instead of overflowing MUI's fixed height.
        height: 'auto',
        minHeight: 48,
        paddingInline: 'var(--dt-cell-padding-x)',
        flexWrap: 'wrap',
        justifyContent: 'flex-end',
        rowGap: theme.spacing(0.5),
    },
    // Global `p { margin }` (Docusaurus/WordPress/Tailwind) leaks into the
    // pagination labels and balloons the row height — pin them flush (theme body2 line-height).
    '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows': {
        margin: 0,
        lineHeight: theme.typography.body2.lineHeight,
    },
})) as unknown as DivSlot;

// Centered message/content overlay. Base styles shared by the no-rows and loading
// overlays (each a distinct MUI slot so styleOverrides.{noRowsOverlay,loadingOverlay}
// target them independently).
const overlayBase = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 120,
    color: 'var(--dt-header-color)',
} as const;

// NOTE (1.18.0): slot renamed 'Overlay' → 'NoRowsOverlay' so the emitted class matches
// the declared styleOverrides key (the old class was never in the typed union).
export const GridOverlay = styled('div', { name: 'MuiTanstackDataGrid', slot: 'NoRowsOverlay' })(overlayBase) as unknown as DivSlot;

/** Load-error overlay: message + Retry, stacked (`slots.errorOverlay` replaces its content). */
export const GridErrorOverlay = styled('div', { name: 'MuiTanstackDataGrid', slot: 'ErrorOverlay' })(({ theme }) => ({
    ...overlayBase,
    flexDirection: 'column',
    gap: theme.spacing(1),
})) as unknown as DivSlot;

/** Wrapper for a custom `slots.loadingOverlay` (the default loading UI is skeleton rows). */
export const GridLoadingOverlay = styled('div', { name: 'MuiTanstackDataGrid', slot: 'LoadingOverlay' })(overlayBase) as unknown as DivSlot;

/** The column-sized track inside the scroller (hosts header/body/bands/aggregation). */
export const GridGrid = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Grid' })({}) as unknown as DivSlot;

/** Wrapper around the pagination control inside the footer (its themeable part). */
export const GridPagination = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Pagination' })({
    width: '100%',
}) as unknown as DivSlot;

/** Root of the standalone `<GridColumnsPanel>`. */
export const GridColumnsPanelRoot = styled('div', { name: 'MuiTanstackDataGrid', slot: 'ColumnsPanel' })(({ theme }) => ({
    backgroundColor: ((theme as any).vars ?? theme).palette.background.paper,
    border: `1px solid ${((theme as any).vars ?? theme).palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    minWidth: 280,
})) as unknown as DivSlot;

/** Root of the standalone `<GridFilterPanel>`. */
export const GridFilterPanelRoot = styled('div', { name: 'MuiTanstackDataGrid', slot: 'FilterPanel' })(({ theme }) => ({
    backgroundColor: ((theme as any).vars ?? theme).palette.background.paper,
    border: `1px solid ${((theme as any).vars ?? theme).palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    padding: theme.spacing(2),
    overflowX: 'auto',
})) as unknown as DivSlot;
