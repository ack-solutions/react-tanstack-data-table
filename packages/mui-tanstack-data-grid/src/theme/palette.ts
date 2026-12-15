/**
 * Grid palette namespace — the "set colours once, in the theme" path.
 *
 * Mirrors MUI X DataGrid's `palette.DataGrid`. Every key DEFAULTS from the base
 * MUI palette, so it is never a second source of truth: set `palette.divider`
 * (or `palette.tanstackDataGrid.borderColor`) once and the grid follows.
 */
import { darken, decomposeColor, getContrastRatio, lighten, recomposeColor } from '@mui/material/styles';
import type { Theme } from '@mui/material/styles';

export interface TanstackDataGridPalette {
    headerBg: string;
    headerColor: string;
    borderColor: string;
    pinnedBg: string;
    rowHoverBg: string;
    selectedBg: string;
    stripeBg: string;
    /** The keyboard focus ring (cells, headers, filter chips). Default: see {@link focusRingColor}. */
    focusRing?: string; // optional, so a full palette object typed with this interface in 2.0 still compiles
}

/**
 * Resolve the effective grid palette: user overrides
 * (`theme.palette.tanstackDataGrid`) layered on defaults derived from the base
 * MUI palette.
 */
export function resolveDataGridPalette(theme: Theme): TanstackDataGridPalette {
    // Prefer the CSS-variable palette (`theme.vars`) so colours follow
    // `colorSchemes` under MUI `cssVariables: true`; fall back to the resolved
    // palette for classic themes (where `palette.mode` reflects the active scheme).
    const p: any = (theme.vars ?? theme).palette;
    const user = (theme.palette as unknown as { tanstackDataGrid?: Partial<TanstackDataGridPalette> }).tanstackDataGrid ?? {};
    const dark = theme.palette.mode === 'dark';
    return {
        // headerBg / stripeBg are mode-dependent: their scheme-aware defaults are
        // emitted by the GridRoot styled (via `applyStyles('dark')`). The values
        // below are only used by direct callers of this helper.
        headerBg: user.headerBg ?? (dark ? p.grey[900] : p.grey[50]),
        headerColor: user.headerColor ?? p.text.primary,
        borderColor: user.borderColor ?? p.divider,
        pinnedBg: user.pinnedBg ?? p.background.paper,
        rowHoverBg: user.rowHoverBg ?? p.action.hover,
        selectedBg: user.selectedBg ?? p.action.selected,
        stripeBg: user.stripeBg ?? (dark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)'),
        focusRing: user.focusRing ?? focusRingColor(theme.palette),
    };
}

/** Opaque `a` over `b` at `weight` (0–1), like `color-mix(in srgb, a w%, b)`. */
function mixColors(a: string, b: string, weight: number): string {
    const ca = decomposeColor(a).values;
    const cb = decomposeColor(b).values;
    return recomposeColor({ type: 'rgb', values: [0, 1, 2].map((i) => Math.round(ca[i] * weight + cb[i] * (1 - weight))) as [number, number, number] });
}

/**
 * The focus ring default for one palette (the light or the dark scheme). WCAG 2.2 asks for 3:1
 * against the surfaces next to the ring: the paper and the tinted ones (selected rows and the
 * tinted header mix up to 16% of the primary into the paper). `primary.main` is kept when it
 * passes, so the default blue looks as before; otherwise `primary.dark` / `primary.light`, then
 * `primary.main` darkened (light scheme) or lightened (dark scheme) step by step. A colour MUI
 * can't parse (a CSS variable, for example) is used as it is.
 */
export function focusRingColor(palette: Theme['palette']): string {
    const main = palette.primary.main;
    try {
        const paper = palette.background.paper;
        const surfaces = [paper, mixColors(main, paper, 0.16)];
        const passes = (c: string) => surfaces.every((s) => getContrastRatio(c, s) >= 3);
        const isDark = palette.mode === 'dark';
        const candidates = [main, isDark ? palette.primary.light : palette.primary.dark];
        for (let step = 1; step <= 9; step++) candidates.push(isDark ? lighten(main, step / 10) : darken(main, step / 10));
        return candidates.find(passes) ?? (isDark ? palette.common.white : palette.common.black);
    } catch {
        return main;
    }
}
