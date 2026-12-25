/**
 * Custom Column Filter feature for TanStack Table.
 *
 * Advanced column filtering: draft (pending) → apply, AND/OR logic, per-type
 * operators (text/number/date/boolean/select). Ported from v1 with `moment`
 * replaced by `dayjs` (lightweight pass). Shared types now live in
 * `../types/filter.types`.
 */
import { createFilteredRowModel, functionalUpdate, makeStateUpdater, tableMemo } from '@tanstack/react-table';
import type { Row, RowData, RowModel, TableFeature, TableFeatures, Updater } from '@tanstack/react-table';
import dayjs from 'dayjs';

import type { ColumnFilterRule, ColumnFilterState } from '../types/filter.types';

export interface ColumnFilterOptions {
    enableAdvanceColumnFilter?: boolean;
    onColumnFilterChange?: (updater: Updater<ColumnFilterState>) => void;
    onColumnFilterApply?: (state: ColumnFilterState) => void;
}

export interface ColumnFilterInstance {
    setColumnFilterState: (updater: Updater<ColumnFilterState> | ColumnFilterState) => void;
    addPendingColumnFilter: (columnId: string, operator: string, value: any) => void;
    updatePendingColumnFilter: (filterId: string, updates: Partial<ColumnFilterRule>) => void;
    removePendingColumnFilter: (filterId: string) => void;
    clearAllPendingColumnFilters: () => void;
    setPendingFilterLogic: (logic: 'AND' | 'OR') => void;
    applyPendingColumnFilters: () => void;
    resetColumnFilter: () => void;
    addColumnFilter: (columnId: string, operator: string, value: any) => void;
    updateColumnFilter: (filterId: string, updates: Partial<ColumnFilterRule>) => void;
    removeColumnFilter: (filterId: string) => void;
    clearAllColumnFilters: () => void;
    setFilterLogic: (logic: 'AND' | 'OR') => void;
    getActiveColumnFilters: () => ColumnFilterRule[];
    getPendingColumnFilters: () => ColumnFilterRule[];
    getColumnFilterState: () => ColumnFilterState;
}

declare module '@tanstack/react-table' {
    interface Plugins {
        gridColumnFilterFeature: TableFeature;
    }
    interface TableState_FeatureMap {
        gridColumnFilterFeature: { columnFilter: ColumnFilterState };
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface TableOptions_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
        gridColumnFilterFeature: ColumnFilterOptions;
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface Table_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
        gridColumnFilterFeature: ColumnFilterInstance;
    }
}

/** A rule moved to another column loses its old `columnType`; the grid fills in the new column's. */
const updateRule = (rule: ColumnFilterRule, updates: Partial<ColumnFilterRule>): ColumnFilterRule => {
    const next = { ...rule, ...updates };
    if (updates.columnId !== undefined && updates.columnId !== rule.columnId && updates.columnType === undefined) delete next.columnType;
    return next;
};

const makeFilterId = () => `filter_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

export const ColumnFilterFeature: TableFeature = {
    getInitialState: (state: any) => ({
        columnFilter: { filters: [], logic: 'AND', pendingFilters: [], pendingLogic: 'AND' },
        ...state,
    }),

    getDefaultTableOptions: (table: any) => ({
        enableAdvanceColumnFilter: true,
        onColumnFilterChange: makeStateUpdater('columnFilter' as any, table),
        onColumnFilterApply: () => undefined,
    }) as any,

    // Internals use `any`: the table's type depends on the features registered with it.
    constructTableAPIs: (table: any): void => {
        table.setColumnFilterState = (updater: Updater<ColumnFilterState> | ColumnFilterState) => {
            if (!table.options.enableAdvanceColumnFilter) return;
            const safeUpdater: Updater<ColumnFilterState> = (old) => functionalUpdate(updater, old);
            return table.options.onColumnFilterChange?.(safeUpdater);
        };

        // Pending (draft) filters
        table.addPendingColumnFilter = (columnId: string, operator: string, value: any) => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({
                ...old,
                pendingFilters: [...old.pendingFilters, { id: makeFilterId(), columnId, operator, value }],
            }));
        };

        table.updatePendingColumnFilter = (filterId: string, updates: Partial<ColumnFilterRule>) => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({
                ...old,
                pendingFilters: old.pendingFilters.map((f: ColumnFilterRule) => (f.id === filterId ? updateRule(f, updates) : f)),
            }));
        };

        table.removePendingColumnFilter = (filterId: string) => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({
                ...old,
                pendingFilters: old.pendingFilters.filter((f: ColumnFilterRule) => f.id !== filterId),
            }));
        };

        table.clearAllPendingColumnFilters = () => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({ ...old, pendingFilters: [] }));
        };

        table.resetColumnFilter = () => {
            if (!table.options.enableAdvanceColumnFilter) return;
            const newState: ColumnFilterState = { pendingFilters: [], pendingLogic: 'AND', filters: [], logic: 'AND' };
            table.setColumnFilterState(newState);
            table.options.onColumnFilterApply?.(newState);
        };

        table.setPendingFilterLogic = (logic: 'AND' | 'OR') => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({ ...old, pendingLogic: logic }));
        };

        table.applyPendingColumnFilters = () => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => {
                const newState = { ...old, filters: [...old.pendingFilters], logic: old.pendingLogic };
                setTimeout(() => table.options.onColumnFilterApply?.(newState), 0);
                return newState;
            });
        };

        // Active filters (direct)
        table.addColumnFilter = (columnId: string, operator: string, value: any) => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({
                ...old,
                filters: [...old.filters, { id: makeFilterId(), columnId, operator, value }],
            }));
        };

        table.updateColumnFilter = (filterId: string, updates: Partial<ColumnFilterRule>) => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({
                ...old,
                filters: old.filters.map((f: ColumnFilterRule) => (f.id === filterId ? updateRule(f, updates) : f)),
            }));
        };

        table.removeColumnFilter = (filterId: string) => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({ ...old, filters: old.filters.filter((f: ColumnFilterRule) => f.id !== filterId) }));
        };

        table.clearAllColumnFilters = () => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({ ...old, filters: [] }));
        };

        table.setFilterLogic = (logic: 'AND' | 'OR') => {
            if (!table.options.enableAdvanceColumnFilter) return;
            table.setColumnFilterState((old: ColumnFilterState) => ({ ...old, logic }));
        };

        // Getters
        const current = (): ColumnFilterState =>
            table.atoms.columnFilter?.get() ?? { filters: [], logic: 'AND', pendingFilters: [], pendingLogic: 'AND' };
        table.getActiveColumnFilters = () => current().filters.filter((f) => f.columnId && f.operator);
        table.getPendingColumnFilters = () => current().pendingFilters.filter((f) => f.columnId && f.operator);
        table.getColumnFilterState = current;
    },
};

/** Client-side predicate: does a row match the given custom column filters? */
export function matchesCustomColumnFilters(
    row: any,
    filters: ColumnFilterRule[],
    logic: 'AND' | 'OR' = 'AND',
): boolean {
    if (filters.length === 0) return true;
    const activeFilters = filters.filter((f) => f.columnId && f.operator);
    if (activeFilters.length === 0) return true;

    // Cells by column id (memoised per row by TanStack) — O(1) per rule instead of scanning
    // every cell of every row for every rule.
    const cellsById = typeof row.getAllCellsByColumnId === 'function' ? row.getAllCellsByColumnId() : null;
    const test = (filter: ColumnFilterRule): boolean => {
        let columnValue: any;
        let columnType = filter.columnType || 'text';
        try {
            const cell = cellsById ? cellsById[filter.columnId] : row.getAllCells().find((c: any) => c.column.id === filter.columnId);
            if (cell) {
                columnValue = cell.getValue();
                if (!filter.columnType && cell.column.columnDef?.type) {
                    columnType = cell.column.columnDef.type;
                }
            }
        } catch (error) {
            console.warn(`Error getting value for column ${filter.columnId}:`, error);
            columnValue = row.original?.[filter.columnId] ?? ''; // `??`: a value of 0 is kept
        }
        return evaluateFilterCondition(columnValue, filter.operator, filter.value, columnType);
    };

    // Short-circuit: AND stops at the first miss, OR at the first hit.
    return logic === 'AND' ? activeFilters.every(test) : activeFilters.some(test);
}

/**
 * The grid's filtered row model: TanStack's own (quick search / global filter) and then the
 * rule builder's filters. Register it as the `filteredRowModel` slot.
 */
export const createCombinedFilteredRowModel = () => {
    const base = createFilteredRowModel();
    return (_table: any) => {
        const table = _table;
        const baseModel = base(table);
        return tableMemo({
            feature: 'gridColumnFilterFeature' as any,
            table,
            fnName: 'table.getFilteredRowModel',
            memoDeps: () => [
                table.options.manualFiltering,
                table.options.manualFiltering ? table.getCoreRowModel() : baseModel(),
                table.atoms.columnFilter?.get(),
                table.options.enableAdvanceColumnFilter,
            ],
            fn: (): RowModel<any, any> => combinedFilteredRowModel(table, baseModel),
        });
    };
};

function combinedFilteredRowModel(table: any, baseModel: () => RowModel<any, any>): RowModel<any, any> {
    if (table.options.manualFiltering) return table.getCoreRowModel();

    const baseFilteredModel = baseModel();
    const { filters, logic } = table.atoms.columnFilter?.get() ?? { filters: [], logic: 'AND' };

    if (!filters.length || !table.options.enableAdvanceColumnFilter) {
        return baseFilteredModel;
    }

    // Tree-aware: keep a row if it OR any descendant matches, so a matching child
    // isn't lost when its parent doesn't match (the kept branch shows in full).
    const matchesOrDescendant = (row: any): boolean =>
        matchesCustomColumnFilters(row, filters, logic) ||
        (Array.isArray(row.subRows) && row.subRows.length > 0 && row.subRows.some(matchesOrDescendant));
    const filteredRows = baseFilteredModel.rows.filter(matchesOrDescendant);

    const flatRows: Row<any, any>[] = [];
    const rowsById: Record<string, Row<any, any>> = {};
    const addRow = (row: Row<any, any>) => {
        flatRows.push(row);
        rowsById[row.id] = row;
        row.subRows?.forEach(addRow);
    };
    filteredRows.forEach(addRow);

    return { rows: filteredRows, flatRows, rowsById };
}

const isBlank = (v: any) => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
// Empty cells compare as '' (not the words "null" / "undefined").
const asText = (v: any) => (v === null || v === undefined ? '' : String(v));
const asNumber = (v: any) => (isBlank(v) ? NaN : Number(v));

function evaluateFilterCondition(columnValue: any, operator: string, filterValue: any, type = 'text'): boolean {
    const toDay = (val: any) => {
        if (!val) return null;
        const d = dayjs(val);
        return d.isValid() ? d : null;
    };

    if (type === 'date') {
        if (operator === 'isEmpty') return columnValue === null || columnValue === undefined || columnValue === '';
        if (operator === 'isNotEmpty') return columnValue !== null && columnValue !== undefined && columnValue !== '';

        const dCol = columnValue ? toDay(columnValue) : null;

        if (operator === 'between') {
            // Inclusive range; `{ from, to }`. Either bound may be omitted (open-ended).
            const { from, to } = filterValue && typeof filterValue === 'object' ? filterValue : ({} as any);
            const dFrom = from ? toDay(from) : null;
            const dTo = to ? toDay(to) : null;
            if (!dCol || (!dFrom && !dTo)) return false;
            if (dFrom && dCol.isBefore(dFrom, 'day')) return false;
            if (dTo && dCol.isAfter(dTo, 'day')) return false;
            return true;
        }

        const dFilter = filterValue ? toDay(filterValue) : null;
        if (!dCol || !dFilter) return false;
        switch (operator) {
            case 'equals':
                return dCol.isSame(dFilter, 'day');
            case 'notEquals':
                return !dCol.isSame(dFilter, 'day');
            case 'after':
                return dCol.isAfter(dFilter, 'day');
            case 'before':
                return dCol.isBefore(dFilter, 'day');
            default:
                return true;
        }
    }

    if (type === 'boolean') {
        if (operator === 'is') {
            if (filterValue === 'any') return true;
            if (filterValue === 'true') return columnValue === true || columnValue === 'true' || columnValue === 1 || columnValue === '1' || columnValue === 'Yes' || columnValue === 'yes';
            if (filterValue === 'false') return columnValue === false || columnValue === 'false' || columnValue === 0 || columnValue === '0' || columnValue === 'No' || columnValue === 'no';
            return false;
        }
        return true;
    }

    if (type === 'select') {
        // Options are strings (`{ label, value: string }`), the cell may hold a number or
        // boolean: compare both as strings so `1` matches option `'1'`.
        if (operator === 'in' || operator === 'notIn') {
            const values = Array.isArray(filterValue)
                ? filterValue
                : [filterValue].filter((v) => v !== undefined && v !== null && v !== '');
            if (values.length === 0) return operator === 'notIn';
            const hit = values.some((v: any) => asText(v) === asText(columnValue));
            return operator === 'in' ? hit : !hit;
        }
        if (operator === 'equals' || operator === 'notEquals') {
            const same = asText(columnValue) === asText(filterValue);
            return operator === 'equals' ? same : !same;
        }
    }

    if (type === 'number') {
        switch (operator) {
            case 'equals':
            case 'notEquals':
            case 'greaterThan':
            case 'greaterThanOrEqual':
            case 'lessThan':
            case 'lessThanOrEqual': {
                // `Number(null)` / `Number('')` are 0, so empty cells used to match `= 0`, `< 5`, …
                // and an empty filter value meant "0". Now: no usable filter value → the rule matches
                // nothing (as `between` and date rules already do); an empty or non-numeric cell is
                // never equal, smaller or larger — it only passes `notEquals`.
                const target = asNumber(filterValue);
                if (Number.isNaN(target)) return false;
                const n = asNumber(columnValue);
                if (Number.isNaN(n)) return operator === 'notEquals';
                if (operator === 'equals') return n === target;
                if (operator === 'notEquals') return n !== target;
                if (operator === 'greaterThan') return n > target;
                if (operator === 'greaterThanOrEqual') return n >= target;
                if (operator === 'lessThan') return n < target;
                return n <= target;
            }
            case 'between': {
                // Inclusive range; `{ from, to }`. Either bound may be omitted (open-ended).
                // A blank/whitespace/unparseable bound is treated as absent — with no
                // usable bound the rule is a no-op (matches nothing), never match-all.
                const { from, to } = filterValue && typeof filterValue === 'object' ? filterValue : ({} as any);
                if (columnValue === null || columnValue === undefined || columnValue === '') return false;
                const n = Number(columnValue);
                if (Number.isNaN(n)) return false;
                const lo = String(from ?? '').trim() === '' ? NaN : Number(from);
                const hi = String(to ?? '').trim() === '' ? NaN : Number(to);
                const loOk = !Number.isNaN(lo);
                const hiOk = !Number.isNaN(hi);
                if (!loOk && !hiOk) return false;
                if (loOk && n < lo) return false;
                if (hiOk && n > hi) return false;
                return true;
            }
        }
    }

    // Text operators: all case-insensitive, empty cells read as '' (they used to read as
    // "null" / "undefined", so `contains "nu"` matched every empty cell). `equals` used strict
    // `===`, so a number in a text column never equalled the typed value and `Admin` ≠ `admin`.
    const text = asText(columnValue).toLowerCase();
    const query = asText(filterValue).toLowerCase();
    switch (operator) {
        case 'contains':
            return text.includes(query);
        case 'notContains':
            return !text.includes(query);
        case 'startsWith':
            return text.startsWith(query);
        case 'endsWith':
            return text.endsWith(query);
        case 'equals':
            return text === query;
        case 'notEquals':
            return text !== query;
        case 'isEmpty':
            return columnValue === null || columnValue === undefined || columnValue === '';
        case 'isNotEmpty':
            return columnValue !== null && columnValue !== undefined && columnValue !== '';
        default:
            return true;
    }
}
