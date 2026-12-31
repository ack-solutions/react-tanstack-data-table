import type { ColumnFilterRule, ColumnFilterState } from '../types/filter.types';
import type { ColumnDef, ColumnOf, TableOf } from '../types/tanstack.types';
import dayjs from 'dayjs';

import { toGroupAggregationFn } from './aggregation';

export type ColumnType = 'text' | 'number' | 'date' | 'boolean' | 'select' | 'actions';

/**
 * Display formatter for a typed column — number via `Intl`, date via `dayjs`
 * (avoids the `new Date('YYYY-MM-DD')` UTC-shift), boolean → Yes/No, select →
 * option label. Build once per column and reuse (the `Intl` instance is cached).
 * Empty values pass through untouched.
 */
export function makeTypeCellFormatter(def: any): (value: any) => any {
    const type = def?.type;
    if (type === 'number') {
        const nf = new Intl.NumberFormat();
        return (v) => (v === null || v === undefined || v === '' || Number.isNaN(Number(v)) ? v : nf.format(Number(v)));
    }
    if (type === 'date') {
        return (v) => {
            if (!v) return v;
            const d = dayjs(v);
            return d.isValid() ? d.format('MMM D, YYYY') : v;
        };
    }
    if (type === 'boolean') {
        return (v) => (v === null || v === undefined || v === '' ? v : v ? 'Yes' : 'No');
    }
    if (type === 'select') {
        const opts: any[] = def?.options || [];
        return (v) => {
            const o = opts.find((x) => x.value === v);
            return o ? o.label : v;
        };
    }
    return (v) => v;
}

/**
 * Normalize a user column:
 *  - compile `valueGetter` → a TanStack `accessorFn` (only when there's no
 *    `accessorKey`/`accessorFn`), so sorting, filtering, and export all read the
 *    derived value;
 *  - supply a default display `cell` when none is given. Precedence:
 *    explicit `cell` > `valueFormatter` > type default > raw value.
 * Display formatting (cell) never affects export, which reads the raw value.
 */
export function normalizeUserColumn<T extends Record<string, any>>(col: ColumnDef<T, any>): ColumnDef<T, any> {
    const def: any = { ...col };
    if (Array.isArray(def.columns)) def.columns = def.columns.map((c: any) => normalizeUserColumn(c));

    // Row grouping: a column's `aggregation` also gives its group-row subtotal.
    if (def.aggregation && def.aggregationFn == null) def.aggregationFn = toGroupAggregationFn(def.aggregation);

    if (typeof def.valueGetter === 'function' && def.accessorKey == null && def.accessorFn == null) {
        const vg = def.valueGetter;
        def.accessorFn = (row: T) => vg({ row });
    }
    if (def.cell == null) {
        if (typeof def.valueFormatter === 'function') {
            const vf = def.valueFormatter;
            def.cell = (ctx: any) => vf({ value: ctx.getValue(), row: ctx.row.original });
        } else if (def.type && def.type !== 'text') {
            const fmt = makeTypeCellFormatter(def);
            def.cell = (ctx: any) => fmt(ctx.getValue());
        }
    }
    return def;
}

export function getColumnType<T extends Record<string, any>>(column: ColumnOf<T, any>): ColumnType {
    if (column?.columnDef?.type) return column.columnDef.type as ColumnType;
    return 'text';
}

export function getCustomFilterComponent<T extends Record<string, any>>(column: ColumnOf<T, any>): any {
    return column?.columnDef?.filterComponent;
}

/** A column's custom cell editor (`columnDef.editComponent`), if any. */
export function getCustomEditComponent<T extends Record<string, any>>(column: ColumnOf<T, any>): any {
    return column?.columnDef?.editComponent;
}

export function getColumnOptions<T extends Record<string, any>>(column: ColumnOf<T, any>): any[] {
    if (column?.columnDef?.options) return column.columnDef.options || [];
    if (getColumnType(column) === 'boolean') {
        return [
            { value: true, label: 'Yes' },
            { value: false, label: 'No' },
        ];
    }
    // Faceted: auto-populate `select` options from the data's distinct values when none
    // are declared (needs the faceted model mounted; cardinality-guarded). These reflect
    // the data, not other active filters (the custom column filter isn't native).
    if (getColumnType(column) === 'select' && (column as any).table?.options?.gridFacets && typeof (column as any).getFacetedUniqueValues === 'function') {
        try {
            const map: Map<any, number> = (column as any).getFacetedUniqueValues();
            if (map && map.size > 0 && map.size <= 200) {
                return Array.from(map.keys())
                    .filter((v) => v !== null && v !== undefined && v !== '')
                    .sort((a, b) =>
                        typeof a === 'number' && typeof b === 'number'
                            ? a - b
                            : String(a).localeCompare(String(b), undefined, { numeric: true }),
                    )
                    .map((v) => ({ label: String(v), value: v }));
            }
        } catch {
            /* faceted model not mounted — fall through */
        }
    }
    return [];
}

/** Ensure every column (and nested group) has a stable `id`. */
export function withIdsDeep<T extends Record<string, any>>(cols: ColumnDef<T, any>[]): ColumnDef<T, any>[] {
    return cols.map((c, i) => ({
        ...c,
        id: c.id ?? (c as any).accessorKey ?? `col_${i}`,
        ...(Array.isArray((c as any).columns) && { columns: withIdsDeep((c as any).columns) }),
    }));
}

/**
 * The columns a file or a copy holds: the visible ones, plus those hidden only because the grid is
 * too narrow for them, so the result never depends on the window's width.
 */
export function getExportLeafColumns<T extends Record<string, any>>(table: TableOf<T>): ColumnOf<T, any>[] {
    if (!table.options?.gridRoomHidden?.length) return table.getVisibleLeafColumns();
    const noRoom = new Set(table.options.gridRoomHidden);
    return table.getAllLeafColumns().filter((c) => c.getIsVisible() || noRoom.has(c.id));
}

/** Every leaf column's `type` by column id (`'text'` when it has none). */
export function columnTypesById<T extends Record<string, any>>(cols: ColumnDef<T, any>[]): Map<string, string> {
    const types = new Map<string, string>();
    const walk = (list: any[]) => list.forEach((c) => (Array.isArray(c.columns) ? walk(c.columns) : types.set(c.id, c.type ?? 'text')));
    walk(withIdsDeep(cols));
    return types;
}

/**
 * Fill `columnType` in the rules that have none, from the column definitions. Returns the same
 * object when there is nothing to fill, so the state doesn't change for it.
 */
export function withFilterColumnTypes(state: ColumnFilterState, types: Map<string, string>): ColumnFilterState {
    const fill = (rules: ColumnFilterRule[] | undefined) => {
        if (!rules?.some((r) => !r.columnType && types.has(r.columnId))) return rules;
        return rules.map((r) => (!r.columnType && types.has(r.columnId) ? { ...r, columnType: types.get(r.columnId) } : r));
    };
    const filters = fill(state?.filters);
    const pendingFilters = fill(state?.pendingFilters);
    return filters === state?.filters && pendingFilters === state?.pendingFilters
        ? state
        : { ...state, filters: filters!, pendingFilters: pendingFilters! };
}

/**
 * CSS-safe token for a TanStack column id.
 * Dotted accessorKeys (e.g. `unit.user.firstName`) are kept as `column.id` for
 * filters/sort/server, but `.` terminates a CSS ident inside `var(--name)` — so
 * width vars must use a sanitized key (same `.` → `_` rule TanStack uses for
 * default ids). Does not change `column.id` itself.
 */
export function toColumnCssId(columnId: string): string {
    return columnId.replace(/\./g, '_');
}

/** Custom property name for a column's pixel width (`--col-<css-safe-id>-size`). */
export function columnSizeCssVarName(columnId: string): string {
    return `--col-${toColumnCssId(columnId)}-size`;
}

/** `var(--col-<css-safe-id>-size)` for width / flex-basis. */
export function columnSizeCssVar(columnId: string): string {
    return `var(${columnSizeCssVarName(columnId)})`;
}

export function isColumnFilterable<T extends Record<string, any>>(column: ColumnOf<T, any>): boolean {
    if (column?.columnDef?.filterable !== undefined) return column.columnDef.filterable;
    return true;
}
