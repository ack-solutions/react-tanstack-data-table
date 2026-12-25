/**
 * The default values of the `--dt-*` CSS variables, derived from the MUI theme + density.
 *
 * The grid does NOT apply these inline: `GridRoot` emits them as CSS (base values for the
 * standard density, one `:where([data-density=…])` block per other density, scheme-aware
 * colours), so `styleOverrides.root`, `sx` and `slotProps.root.style` can override any of
 * them. `resolveDataTableTokens` is the single source of those values; the hook is kept for
 * apps that read the defaults (for example to style a custom component the same way).
 */
import { useTheme } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';
import { useMemo } from 'react';
import type { CSSProperties } from 'react';

import { DENSITY_PRESETS, DT_VARS, type DataTableDensity } from './tokens';
import { resolveDataGridPalette } from './palette';

/** Tokens whose value depends on the density (emitted per `data-density`). */
export const DENSITY_TOKEN_NAMES = [
    DT_VARS.rowHeight,
    DT_VARS.headerHeight,
    DT_VARS.cellPaddingX,
    DT_VARS.cellPaddingY,
    DT_VARS.headerPaddingY,
    DT_VARS.fontSize,
] as const;

/** Only the density-dependent tokens for one density. */
export function resolveDensityTokens(theme: Theme, density: DataTableDensity): Record<string, string> {
    const d = DENSITY_PRESETS[density] ?? DENSITY_PRESETS.standard;
    // Font size follows the theme's body2 size, scaled per density (via CSS calc so
    // any unit — rem/px/em — works). A numeric fontSize is normalised to px first.
    const baseFont = theme.typography.body2?.fontSize ?? '0.875rem';
    const baseFontStr = typeof baseFont === 'number' ? `${baseFont}px` : baseFont;
    return {
        [DT_VARS.rowHeight]: `${d.rowHeight}px`,
        [DT_VARS.headerHeight]: `${d.headerHeight}px`,
        // Padding tracks the theme's spacing scale (units → theme.spacing()).
        [DT_VARS.cellPaddingX]: theme.spacing(d.cellPaddingX),
        [DT_VARS.cellPaddingY]: theme.spacing(d.cellPaddingY),
        [DT_VARS.headerPaddingY]: theme.spacing(d.headerPaddingY),
        [DT_VARS.fontSize]: d.fontScale === 1 ? baseFontStr : `calc(${baseFontStr} * ${d.fontScale})`,
    };
}

/**
 * Every token's default for one density. Mode-dependent colours (`--dt-header-bg`,
 * `--dt-row-bg-stripe`, `--dt-pinned-shadow`) are included only when set through
 * `palette.tanstackDataGrid`; otherwise `GridRoot` emits their light / dark defaults.
 */
export function resolveDataTableTokens(theme: Theme, density: DataTableDensity = 'standard'): Record<string, string | number> {
    const pal = resolveDataGridPalette(theme);
    const p: any = (theme.vars ?? theme).palette;
    // Raw overrides only (so an unset mode-dependent token falls through to the
    // GridRoot styled's scheme-aware default instead of pinning to one mode).
    const userPal = (theme.palette as unknown as { tanstackDataGrid?: Record<string, string> }).tanstackDataGrid ?? {};
    return {
        [DT_VARS.borderColor]: pal.borderColor,
        [DT_VARS.headerColor]: pal.headerColor,
        [DT_VARS.headerBorder]: `1px solid var(${DT_VARS.borderColor})`,
        // Row lines one step lighter than the frame; follows a changed --dt-border-color.
        [DT_VARS.rowBorder]: `1px solid color-mix(in srgb, var(${DT_VARS.borderColor}) 55%, transparent)`,
        [DT_VARS.rowBg]: p.background.paper,
        [DT_VARS.rowBgHover]: pal.rowHoverBg,
        [DT_VARS.rowBgSelected]: pal.selectedBg,
        [DT_VARS.pinnedBg]: pal.pinnedBg,
        [DT_VARS.resizeHandle]: p.primary.main,
        // Light / classic-mode value; GridRoot adds the dark-scheme one.
        [DT_VARS.focusRing]: pal.focusRing ?? p.primary.main,
        // Selection ("bulk actions") bar. Defaults from the primary palette (like the
        // resize handle) — self-flips per colorScheme via `p = (theme.vars ?? theme).palette`.
        [DT_VARS.bulkBarBg]: p.primary.main,
        [DT_VARS.bulkBarFg]: p.primary.contrastText,
        [DT_VARS.refreshColor]: p.primary.main,
        [DT_VARS.refreshOpacity]: 0.5,
        ...(userPal.headerBg ? { [DT_VARS.headerBg]: userPal.headerBg } : {}),
        ...(userPal.stripeBg ? { [DT_VARS.rowBgStripe]: userPal.stripeBg } : {}),
        ...resolveDensityTokens(theme, density),
        // Outer card radius. Derives from the theme but floors at 8px so the
        // default reads modern; consumers can drop it via --dt-radius / sx.
        [DT_VARS.radius]: `${Math.max(Number(theme.shape.borderRadius) || 0, 8)}px`,
        [DT_VARS.zHeader]: 3,
        [DT_VARS.zPinned]: 2,
        // Pinned-row bands sit above the header corner (so a both-row+column-pinned
        // cell out-ranks the sticky header and other pinned columns).
        [DT_VARS.zRowPinned]: 4,
    };
}

/** The token defaults for the current theme, as a style object. The grid itself doesn't use it. */
export function useDataTableTokens(density: DataTableDensity = 'standard'): CSSProperties {
    const theme = useTheme();
    return useMemo(() => resolveDataTableTokens(theme, density) as CSSProperties, [theme, density]);
}
