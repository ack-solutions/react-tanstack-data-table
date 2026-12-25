/**
 * Styled slot primitives. Each uses MUI `styled(..., { name, slot })`, so the
 * grid participates in MUI theming exactly like a built-in component:
 * `components.MuiTanstackDataGrid.styleOverrides.{root,scroller,header,...}`.
 * Visuals read from the `--dt-*` design tokens (which default from the MUI theme).
 *
 * Each export is annotated with `DivSlot` — without an explicit, nameable type the
 * emitted `.d.ts` references pnpm-internal paths (TS2742) and the build fails.
 */
import { keyframes, styled } from '@mui/material/styles';
import type { SxProps, Theme } from '@mui/material/styles';
import type { ForwardRefExoticComponent, HTMLAttributes, RefAttributes } from 'react';

import { DT_VARS } from '../../theme/tokens';
import { resolveDataTableTokens, resolveDensityTokens } from '../../theme/use-data-table-tokens';
import { focusRingColor } from '../../theme/palette';

// `palette.tanstackDataGrid` key → the token it sets.
const PALETTE_TOKENS = {
    headerBg: DT_VARS.headerBg,
    headerColor: DT_VARS.headerColor,
    borderColor: DT_VARS.borderColor,
    pinnedBg: DT_VARS.pinnedBg,
    rowHoverBg: DT_VARS.rowBgHover,
    selectedBg: DT_VARS.rowBgSelected,
    stripeBg: DT_VARS.rowBgStripe,
    focusRing: DT_VARS.focusRing,
} as const;

/**
 * The variant blocks of GridRoot. Every colour comes from the theme palette (CSS variables
 * under `cssVariables`), mixed with the paper colour so a tint stays OPAQUE: the header and
 * the bulk bar are sticky / overlay content, and a translucent tint would let rows show
 * through. Text on a tint uses `primary.dark` (light scheme) / `primary.light` mixed half-way
 * to `text.primary` (dark scheme), which keeps every MUI preset colour above 5:1 (WCAG AA).
 */
function variantBlocks(theme: Theme): Record<string, any> {
    const p: any = (theme.vars ?? theme).palette;
    const tint = (percent: number) => `color-mix(in srgb, ${p.primary.main} ${percent}%, ${p.background.paper})`;
    // Dark scheme text on a tint: primary.light alone is too dim for dark primaries (purple
    // gave 3.3:1); half-way to text.primary keeps the hue and stays above 5:1 (WCAG AA).
    const darkTintText = `color-mix(in srgb, ${p.primary.light} 50%, ${p.text.primary})`;
    const dark = (styles: Record<string, string>) =>
        typeof theme.applyStyles === 'function' ? theme.applyStyles('dark', styles) : (theme.palette.mode === 'dark' ? styles : {});
    // Spread so a dark block may replace the light values (the classic-theme form merges in place).
    const scheme = (light: Record<string, string>, darkStyles: Record<string, string>) => ({ ...{ ...light }, ...dark(darkStyles) });
    return {
        '*:where(&[data-header-variant="plain"])': {
            [DT_VARS.headerBg]: p.background.paper,
            [DT_VARS.headerBorder]: `2px solid ${p.text.primary}`,
        },
        '*:where(&[data-header-variant="tinted"])': scheme(
            { [DT_VARS.headerBg]: tint(8), [DT_VARS.headerColor]: p.primary.dark },
            { [DT_VARS.headerBg]: tint(16), [DT_VARS.headerColor]: darkTintText },
        ),
        '*:where(&[data-selection-variant="tint"])': scheme(
            { [DT_VARS.rowBgSelected]: tint(8) },
            { [DT_VARS.rowBgSelected]: tint(16) },
        ),
        '*:where(&[data-bulkbar-variant="soft"])': scheme(
            { [DT_VARS.bulkBarBg]: tint(12), [DT_VARS.bulkBarFg]: p.primary.dark },
            { [DT_VARS.bulkBarBg]: tint(24), [DT_VARS.bulkBarFg]: darkTintText },
        ),
        '*:where(&[data-bulkbar-variant="neutral"])': scheme(
            { [DT_VARS.bulkBarBg]: p.grey[900], [DT_VARS.bulkBarFg]: p.common.white },
            { [DT_VARS.bulkBarBg]: p.grey[100], [DT_VARS.bulkBarFg]: p.grey[900] },
        ),
    };
}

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
    const darkSchemePalette = (theme as { colorSchemes?: { dark?: { palette?: Theme['palette'] } } }).colorSchemes?.dark?.palette;
    const darkTokens = {
        [DT_VARS.headerBg]: p.grey[900],
        [DT_VARS.rowBgStripe]: 'rgba(255,255,255,0.03)',
        [DT_VARS.pinnedShadow]: 'rgba(0,0,0,0.5)',
        // The dark scheme's own focus ring (under colorSchemes the light palette is the base).
        ...(darkSchemePalette ? { [DT_VARS.focusRing]: focusRingColor(darkSchemePalette) } : {}),
    };
    // Every token default lives HERE, as CSS, never inline: an inline custom property beats
    // every stylesheet rule, which made `styleOverrides.root`, `sx` and the theme unable to
    // change a token. The defaults sit in ZERO-specificity blocks (`*:where(&…)`; a bare `:where(…)` key would be attached to the class as a pseudo-class and regain its weight), so ANY
    // override wins over them whatever its position: emotion hoists every plain declaration
    // (base styles, `styleOverrides.root`, `sx`) into the first rule, before nested blocks, so
    // equal-weight blocks would otherwise beat an override by source order. Among
    // themselves the blocks apply in order: base (standard density) → light / dark scheme →
    // other densities → variants → `palette.tanstackDataGrid`.
    // A per-density override is written `'&[data-density="compact"]': { … }`.
    const baseTokens = resolveDataTableTokens(theme, 'standard');
    const userPal = (theme.palette as unknown as { tanstackDataGrid?: Partial<Record<keyof typeof PALETTE_TOKENS, string>> }).tanstackDataGrid ?? {};
    const userPalTokens: Record<string, string> = {};
    for (const [key, token] of Object.entries(PALETTE_TOKENS)) {
        const value = userPal[key as keyof typeof PALETTE_TOKENS];
        if (value !== undefined) userPalTokens[token] = value;
    }
    return {
        '*:where(&)': {
            ...baseTokens,
            // Light defaults (spread, so the dark ones below may replace them).
            ...{
                [DT_VARS.headerBg]: p.grey[50],
                [DT_VARS.rowBgStripe]: 'rgba(0,0,0,0.02)',
                [DT_VARS.pinnedShadow]: 'rgba(0,0,0,0.18)',
            },
            // Dark scheme: a nested `… :where(&)` rule under CSS variables, else merged here.
            ...(typeof theme.applyStyles === 'function'
                ? theme.applyStyles('dark', darkTokens)
                : p.mode === 'dark'
                    ? darkTokens
                    : {}),
        },
        '*:where(&[data-density="compact"])': resolveDensityTokens(theme, 'compact'),
        // `enableVirtualization` where the page (or a pane) scrolls the grid: every row is drawn
        // and the browser skips painting the ones out of sight. `auto` remembers a row's real
        // height once drawn; until then the density's row height stands in.
        // `backToTop` where the page scrolls the grid: the footer is sticky to that scroll, which
        // `overflow: hidden` would stop; `clip` clips the same (round corners) without blocking it.
        '&[data-sticky-footer]': { overflow: 'clip' },
        '& [data-paint-rows] > [role="row"]': {
            contentVisibility: 'auto',
            containIntrinsicHeight: 'auto var(--dt-row-height)',
        },
        '*:where(&[data-density="comfortable"])': resolveDensityTokens(theme, 'comfortable'),
        // Section variants (`variants` prop → data-*-variant attributes). Tokens only, so slots
        // keep working with every variant and any token override still wins. `subtle` header,
        // `neutral` selection and `solid` bulk bar are the base values above (the 2.0 look).
        ...variantBlocks(theme),
        // `palette.tanstackDataGrid.*` is the app's explicit choice: it wins over the scheme
        // defaults and the variants (but not over styleOverrides / sx / inline).
        ...(Object.keys(userPalTokens).length ? { '*:where(&[data-density])': userPalTokens } : {}),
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

        // `keepRowsWhileLoading`: the old rows fade while the new ones are read.
        '& [data-rows]': { transition: 'opacity 120ms ease' },
        '&[data-refreshing] [data-rows]': { opacity: 'var(--dt-refresh-opacity)' },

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
    borderBottom: 'var(--dt-header-border)',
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
    // Horizontal padding matches the body cell so header + data align. Vertical padding is
    // the header's own (smaller), so the header can be shorter than a row; headerHeight is a
    // min floor and a wrapped label still gets breathing room.
    paddingBlock: 'var(--dt-header-padding-y)',
    paddingInline: 'var(--dt-cell-padding-x)',
    color: 'var(--dt-header-color)',
    userSelect: 'none',
    outline: 'none',
    '&:focus-visible': { outline: '2px solid var(--dt-focus-ring)', outlineOffset: '-2px', zIndex: 1 },
    // No box-shadow column separator here — the per-column resize handle (rendered in
    // GridView) is the single vertical divider, so resizable columns don't show a double
    // line and non-resizable/pinned columns read cleanly. Column boundaries otherwise come
    // from the row borders + (for pinned columns) the pinned-edge shadow.
})) as unknown as DivSlot;

export const GridBody = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Body' })({}) as unknown as DivSlot;

// Row state comes from data attributes set by GridView (`data-stripe`, `data-hover`,
// `data-selected`, `data-clickable`), not a per-row `sx` object, so a row costs no style
// work per render. `:where()` keeps each state at the weight of the plain class, so
// `styleOverrides.row` / `slotProps.row.sx` override them by source order.
export const GridRow = styled('div', { name: 'MuiTanstackDataGrid', slot: 'Row' })({
    display: 'flex',
    minHeight: 'var(--dt-row-height)',
    background: 'var(--dt-row-bg)',
    borderBottom: 'var(--dt-row-border)',
    transition: 'background-color 120ms ease',
    cursor: 'default',
    // The card's own bottom border closes the grid; drop the last row's rule.
    '&:last-of-type': { borderBottom: 'none' },
    '&:where([data-stripe])': { '--dt-row-bg': 'var(--dt-row-bg-stripe)' },
    '&:where([data-hover]):hover': { '--dt-row-bg': 'var(--dt-row-bg-hover)' },
    // Selected stays selected while hovered (the rule above would otherwise replace it):
    // the `:hover` form has the hover rule's weight and comes after it.
    '&:where([data-selected]), &:where([data-selected]):hover': { '--dt-row-bg': 'var(--dt-row-bg-selected)' },
    '&:where([data-clickable])': { cursor: 'pointer' },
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
    '&:focus-visible': { outline: '2px solid var(--dt-focus-ring)', outlineOffset: '-2px', zIndex: 1 },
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
    '&:focus-visible': { outline: '2px solid var(--dt-focus-ring)', outlineOffset: '-2px', zIndex: 1 },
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
    borderBottom: 'var(--dt-row-border)',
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
// Centred in what is in sight, not in the full width of the columns: sticky to the start of the
// scroll box and as wide as it (`cqi`; GridView makes the scroller a container while one shows).
const overlayBase = {
    position: 'sticky',
    insetInlineStart: 0,
    width: ['100%', '100cqi'],
    boxSizing: 'border-box',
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

const refreshMove = keyframes({ from: { backgroundPositionX: '0px' }, to: { backgroundPositionX: '480px' } });

/**
 * `keepRowsWhileLoading`: a thin moving line under the headings. It is as wide as the columns, and
 * its pattern repeats, so some of it is in sight at any sideways scroll. It takes no room.
 */
export const GridRefreshIndicator = styled('div', { name: 'MuiTanstackDataGrid', slot: 'RefreshIndicator' })({
    position: 'absolute',
    top: '100%',
    insetInline: 0,
    height: 2,
    pointerEvents: 'none',
    backgroundImage: 'linear-gradient(90deg, transparent, var(--dt-refresh-color) 50%, transparent)',
    backgroundSize: '480px 100%',
    animation: `${refreshMove} 1.2s linear infinite`,
    '@media (prefers-reduced-motion: reduce)': { animation: 'none', backgroundImage: 'none', backgroundColor: 'var(--dt-refresh-color)' },
}) as unknown as DivSlot;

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
// Active-filter chips strip (`enableFilterChips`), between the toolbar and the header. Chips
// are plain spans + ButtonBase (two real buttons each), styled here by class so the whole
// strip themes through `styleOverrides.filterChips` / `slotProps.filterChips`. Colours come
// from the theme (CSS variables under `cssVariables`); external chips are outlined.
export const GridFilterChipsRoot = styled('div', { name: 'MuiTanstackDataGrid', slot: 'FilterChips' })(({ theme }) => {
    const p: any = ((theme as any).vars ?? theme).palette;
    // The grid's focus token; the fallback covers <GridFilterChips> placed outside a grid.
    const chipFocus = { outline: `2px solid var(${DT_VARS.focusRing}, ${focusRingColor(theme.palette)})`, outlineOffset: '-2px' };
    return {
        display: 'flex',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: theme.spacing(0.75),
        flexShrink: 0,
        paddingInline: theme.spacing(1.5),
        paddingBlock: theme.spacing(0.75),
        borderBottom: '1px solid var(--dt-border-color)',
        '& .dt-filter-chip': {
            display: 'inline-flex',
            alignItems: 'center',
            maxWidth: '100%',
            height: 28,
            borderRadius: 14,
            backgroundColor: p.action.selected,
            color: p.text.primary,
            ...theme.typography.body2,
            fontSize: '0.8125rem',
            overflow: 'hidden',
        },
        '& .dt-filter-chip[data-outlined]': {
            backgroundColor: 'transparent',
            boxShadow: `inset 0 0 0 1px ${p.divider}`,
        },
        '& .dt-filter-chip-label': {
            display: 'inline-flex',
            alignItems: 'center',
            minWidth: 0,
            height: '100%',
            paddingInline: theme.spacing(1.25),
            font: 'inherit',
            color: 'inherit',
            borderRadius: 14,
        },
        '& .dt-filter-chip-remove': {
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: 24,
            height: 24,
            marginInlineStart: theme.spacing(-0.75),
            marginInlineEnd: theme.spacing(0.25),
            borderRadius: '50%',
            fontSize: 16,
            color: p.text.secondary,
            '&:hover': { backgroundColor: p.action.hover, color: p.text.primary },
        },
        '& button.dt-filter-chip-label:hover': { backgroundColor: p.action.hover },
        '& .dt-filter-chip-label.Mui-focusVisible, & .dt-filter-chip-remove.Mui-focusVisible': chipFocus,
        '& .dt-filter-chips-logic': { color: p.text.secondary, fontWeight: 500, letterSpacing: '0.04em' },
        '& .dt-filter-chips-divider': { marginInline: theme.spacing(0.5) },
        '& .dt-filter-chips-clear': { textTransform: 'none', minWidth: 0 },
    };
}) as unknown as DivSlot;

export const GridFilterPanelRoot = styled('div', { name: 'MuiTanstackDataGrid', slot: 'FilterPanel' })(({ theme }) => ({
    backgroundColor: ((theme as any).vars ?? theme).palette.background.paper,
    border: `1px solid ${((theme as any).vars ?? theme).palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    padding: theme.spacing(2),
    overflowX: 'auto',
})) as unknown as DivSlot;
