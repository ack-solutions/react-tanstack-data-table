/**
 * Layout snapshot for `api.layout.saveLayout()` and saved views. Normalizes the
 * capture so a view round-trips only the APPLIED state and a dirty check is stable:
 *  - the column filter drops its `pendingFilters`/`pendingLogic` staging buffer (which
 *    churns merely on opening the filter panel), keeping only applied filters;
 *  - density is captured only when the engine owns it (omitted when it's a controlled
 *    prop, which the engine can't restore anyway).
 * Compare two snapshots with {@link stableStringify} so Record key-insertion order
 * (column visibility/sizing toggled in a different order) never reads as a change.
 */
import type { TableState } from '../types/state.types';
import type { DataTableDensity } from '../theme/tokens';
import type { ViewBody } from '../types/views.types';
import type { DataTableLayout } from '../types/api.types';

/** JSON with object keys sorted recursively → structurally-equal values stringify equal. */
export function stableStringify(value: unknown): string {
    return JSON.stringify(value, (_key, v) =>
        v && typeof v === 'object' && !Array.isArray(v)
            ? Object.keys(v as Record<string, unknown>)
                  .sort()
                  .reduce((acc, k) => {
                      acc[k] = (v as Record<string, unknown>)[k];
                      return acc;
                  }, {} as Record<string, unknown>)
            : v,
    );
}

/**
 * Whether two view bodies are the same. A rule's `columnType` is left out: the grid fills it in,
 * and a view saved before it did must not read as changed.
 */
export function sameViewBody(a: Partial<ViewBody>, b: Partial<ViewBody>): boolean {
    const plain = (v: Partial<ViewBody>) => stableStringify(
        v.columnFilter?.filters ? { ...v, columnFilter: { ...v.columnFilter, filters: v.columnFilter.filters.map(({ columnType: _type, ...rule }) => rule) } } : v,
    );
    return plain(a) === plain(b);
}

export function buildViewSnapshot(state: Partial<TableState>, density?: DataTableDensity): ViewBody {
    const cf = state.columnFilter;
    return {
        columnVisibility: state.columnVisibility ?? {},
        columnOrder: state.columnOrder ?? [],
        columnSizing: state.columnSizing ?? {},
        columnPinning: state.columnPinning ?? { left: [], right: [] },
        rowPinning: state.rowPinning ?? { top: [], bottom: [] },
        pagination: state.pagination ?? { pageIndex: 0, pageSize: 10 },
        globalFilter: state.globalFilter ?? '',
        // Applied filters only — the pending staging buffer never belongs in a view.
        columnFilter: cf ? { filters: cf.filters ?? [], logic: cf.logic ?? 'AND', pendingFilters: [], pendingLogic: cf.logic ?? 'AND' } : cf,
        sorting: state.sorting ?? [],
        // Only when something is grouped, so views saved before grouping existed don't read as changed.
        ...(state.grouping?.length ? { grouping: state.grouping } : {}),
        ...(state.pivot ? { pivot: state.pivot } : {}),
        ...(density !== undefined ? { density } : {}),
    };
}

/**
 * The layout part of a snapshot (the Layout control's unit), normalised so equal-looking
 * layouts compare equal: a visible column isn't listed in `columnVisibility`, an order equal to
 * the columns' own order is `[]`, `grouping` is always an array. `density` stays only when the
 * snapshot has it (it is left out when density is a controlled prop).
 */
export function pickLayout(body: Partial<ViewBody>, defaultOrder: string[]): DataTableLayout {
    const visibility: Record<string, boolean> = {};
    for (const [id, visible] of Object.entries(body.columnVisibility ?? {})) if (visible === false) visibility[id] = false;
    const order = body.columnOrder ?? [];
    const isDefaultOrder = order.length === 0 || (order.length === defaultOrder.length && order.every((id, i) => id === defaultOrder[i]));
    return {
        columnVisibility: visibility,
        columnOrder: isDefaultOrder ? [] : [...order],
        columnSizing: { ...(body.columnSizing ?? {}) },
        columnPinning: { left: [...(body.columnPinning?.left ?? [])], right: [...(body.columnPinning?.right ?? [])] },
        grouping: [...(body.grouping ?? [])],
        ...(body.density !== undefined ? { density: body.density } : {}),
    };
}
