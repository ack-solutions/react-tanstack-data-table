/**
 * Keeps a group with no value ("No category") after the other groups of its level, whatever
 * the sort and when there is none, for a grouped column with `groupEmptyLast` (#29). It wraps
 * TanStack's sorted row model, so the groups are sorted as usual first.
 */
import { copyInstancePropertiesWithoutMemos, createSortedRowModel } from '@tanstack/react-table';

const isEmpty = (value: unknown) => value === undefined || value === null || value === '';

function emptyLast(table: any, rows: any[]): { rows: any[]; changed: boolean } {
    let changed = false;
    const kept: any[] = [];
    const last: any[] = [];
    rows.forEach((row) => {
        let next = row;
        if (row.subRows?.length) {
            const inner = emptyLast(table, row.subRows);
            if (inner.changed) {
                next = Object.create(Object.getPrototypeOf(row));
                copyInstancePropertiesWithoutMemos(next, row);
                next.subRows = inner.rows;
                changed = true;
            }
        }
        const columnId = row.groupingColumnId;
        const wantsLast = columnId != null && table.getColumn(columnId)?.columnDef?.groupEmptyLast === true;
        // TanStack keys a group by its value as text ("undefined"), so the row's own value is read.
        (wantsLast && isEmpty(row.leafRows?.[0]?.getValue(columnId)) ? last : kept).push(next);
    });
    if (!last.length) {
        return { rows: changed ? kept : rows, changed };
    }
    const ordered = [...kept, ...last];
    return { rows: ordered, changed: changed || ordered.some((row, i) => row !== rows[i]) };
}

export function createGroupEmptyLastSortedRowModel() {
    const sorted = createSortedRowModel() as (table: any) => () => any;
    return (table: any) => {
        const getSorted = sorted(table);
        let input: any;
        let output: any;
        return () => {
            const model = getSorted();
            if (model !== input) {
                input = model;
                const result = emptyLast(table, model.rows);
                output = result.changed ? { ...model, rows: result.rows } : model;
            }
            return output;
        };
    };
}
