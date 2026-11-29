/**
 * Pivoting: turn flat rows into a summary table — one row per combination of the `rows`
 * fields, one column per combination of the `columns` fields' values (× each measure), and
 * the measure aggregated at every intersection. A pure transform: the grid feeds its result
 * through the normal pipeline, so sorting, filtering, export, footer totals and row grouping
 * all work on the pivot table.
 */

import type { ColumnDef } from '../types/tanstack.types';
import type { PivotModel } from '../types/state.types';
import { computeAggregation, type AggregationFn } from './aggregation';

/** Id field on every pivot row (the grid uses it as the row id). */
export const PIVOT_ROW_ID = '__dtPivotId';
const BLANK = '(blank)';

export interface PivotResult<T extends Record<string, any>> {
    data: Record<string, any>[];
    columns: ColumnDef<T, any>[];
}

type AnyDef = Record<string, any>;

function leafDefs(columns: AnyDef[]): AnyDef[] {
    return columns.flatMap((c) => (Array.isArray(c.columns) ? leafDefs(c.columns) : [c]));
}

const defId = (def: AnyDef) => def.id ?? def.accessorKey;

/** Read a field the way the column does: accessorFn / valueGetter / accessorKey (dot paths), else the property. */
function readField(row: any, def: AnyDef | undefined, field: string, index: number): any {
    if (def) {
        if (typeof def.accessorFn === 'function') return def.accessorFn(row, index);
        if (typeof def.valueGetter === 'function') return def.valueGetter({ row });
        if (typeof def.accessorKey === 'string') return def.accessorKey.split('.').reduce((v: any, k: string) => v?.[k], row);
    }
    return field.split('.').reduce((v: any, k) => v?.[k], row);
}

const label = (v: any) => (v === null || v === undefined || v === '' ? BLANK : String(v));
const sortValues = (values: any[]) =>
    [...values].sort((a, b) => {
        if (typeof a === 'number' && typeof b === 'number') return a - b;
        return label(a).localeCompare(label(b), undefined, { numeric: true });
    });

/** True when the model would produce something (at least one measure or dimension). */
export function isPivotActive(model: PivotModel | null | undefined): model is PivotModel {
    return !!model && ((model.values?.length ?? 0) > 0 || (model.rows?.length ?? 0) > 0);
}

export function buildPivot<T extends Record<string, any>>(data: T[], columns: ColumnDef<T, any>[], model: PivotModel): PivotResult<T> {
    const defs = leafDefs(columns as AnyDef[]);
    const byId = new Map(defs.map((d) => [defId(d), d]));
    const rowFields = model.rows ?? [];
    const colFields = model.columns ?? [];
    const measures = model.values ?? [];

    // Bucket every source row by its row key, then its column key.
    const rowKeys = new Map<string, any[]>(); // key → the row field values
    const colKeys = new Map<string, any[]>(); // key → the column field values
    const buckets = new Map<string, Map<string, any[][]>>(); // rowKey → colKey → per-measure values
    data.forEach((row, index) => {
        const rv = rowFields.map((f) => readField(row, byId.get(f), f, index));
        const cv = colFields.map((f) => readField(row, byId.get(f), f, index));
        const rk = JSON.stringify(rv);
        const ck = JSON.stringify(cv);
        if (!rowKeys.has(rk)) rowKeys.set(rk, rv);
        if (!colKeys.has(ck)) colKeys.set(ck, cv);
        let byCol = buckets.get(rk);
        if (!byCol) buckets.set(rk, (byCol = new Map()));
        let cell = byCol.get(ck);
        if (!cell) byCol.set(ck, (cell = measures.map(() => [])));
        measures.forEach((m, i) => cell![i].push(readField(row, byId.get(m.field), m.field, index)));
    });

    // Column keys in a stable, readable order: by each column field's sorted values.
    const orderedColKeys = [...colKeys.entries()].sort(([, a], [, b]) => {
        for (let i = 0; i < a.length; i += 1) {
            const s = sortValues([a[i], b[i]]);
            if (label(a[i]) !== label(b[i])) return s[0] === a[i] ? -1 : 1;
        }
        return 0;
    });

    const valueKey = (ck: string, mi: number) => `${ck}::${mi}`;
    const out = [...rowKeys.entries()].map(([rk, rv]) => {
        const rec: Record<string, any> = { [PIVOT_ROW_ID]: rk };
        rowFields.forEach((f, i) => { rec[f] = rv[i]; });
        const byCol = buckets.get(rk)!;
        for (const [ck] of orderedColKeys) {
            const cell = byCol.get(ck);
            measures.forEach((m, mi) => {
                rec[valueKey(ck, mi)] = cell ? computeAggregation(m.aggregation, cell[mi]) : null;
            });
        }
        return rec;
    });

    // Row-dimension columns keep the source column's header / type / alignment / formatter.
    const dimensionColumns: AnyDef[] = rowFields.map((f) => {
        const src = byId.get(f) ?? {};
        return {
            id: f,
            accessorFn: (r: any) => r[f],
            header: src.header ?? f,
            ...(src.type ? { type: src.type } : {}),
            ...(src.align ? { align: src.align } : {}),
            ...(src.valueFormatter ? { valueFormatter: src.valueFormatter } : {}),
            ...(src.options ? { options: src.options } : {}),
            enableHiding: false,
        };
    });

    const measureHeader = (mi: number) => {
        const m = measures[mi];
        if (m.header) return m.header;
        const src = byId.get(m.field);
        const name = typeof src?.header === 'string' ? src.header : m.field;
        return `${name} (${m.aggregation})`;
    };
    const measureColumn = (ck: string, mi: number, header: string): AnyDef => {
        const agg: AggregationFn = measures[mi].aggregation;
        const id = valueKey(ck, mi);
        return {
            id,
            accessorFn: (r: any) => r[id],
            header,
            type: 'number',
            align: 'right',
            // Footer totals: exact for sum / count / min / max; an average of averages would be
            // wrong, so averages get no footer total.
            ...(agg !== 'avg' ? { aggregation: agg } : {}),
        };
    };

    let valueColumns: AnyDef[];
    if (!colFields.length) {
        valueColumns = measures.map((_, mi) => measureColumn(JSON.stringify([]), mi, measureHeader(mi)));
    } else {
        // Nest headers by each column field; under the last level, one column per measure
        // (or the measure itself when there's only one).
        const build = (keys: [string, any[]][], depth: number): AnyDef[] => {
            const groups = new Map<string, [string, any[]][]>();
            for (const entry of keys) {
                const g = label(entry[1][depth]);
                if (!groups.has(g)) groups.set(g, []);
                groups.get(g)!.push(entry);
            }
            return [...groups.entries()].map(([g, entries], gi) => {
                if (depth < colFields.length - 1) {
                    return { id: `pivot-group-${depth}-${gi}-${g}`, header: g, columns: build(entries, depth + 1) };
                }
                const [ck] = entries[0];
                if (measures.length === 1) return measureColumn(ck, 0, g);
                return { id: `pivot-group-${depth}-${gi}-${g}`, header: g, columns: measures.map((_, mi) => measureColumn(ck, mi, measureHeader(mi))) };
            });
        };
        valueColumns = build(orderedColKeys, 0);
    }

    return { data: out, columns: [...dimensionColumns, ...valueColumns] as ColumnDef<T, any>[] };
}
