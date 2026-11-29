import type { ColumnPinningState } from './tanstack.types';
import type { SortingState, ColumnOrderState, RowPinningState, ColumnVisibilityState } from '@tanstack/react-table';

import type { DataTableDensity } from '../theme/tokens';
import type { ExportScope } from './export.types';
import type { ColumnFilterState } from './filter.types';
import type { SelectionState } from './selection.types';

/** A pivot: rows per `rows` combination, columns per `columns` value combination, `values` aggregated. */
export interface PivotModel {
    /** Field / column ids that become the row dimensions (one row per combination). */
    rows: string[];
    /** Field / column ids whose values become columns (nested headers for several). */
    columns: string[];
    /** The measures aggregated at each intersection. */
    values: Array<{ field: string; aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count'; header?: string }>;
}

export interface PaginationModel {
    pageIndex: number;
    pageSize: number;
}

/** Full controllable table-state snapshot. */
export interface TableState {
    sorting?: SortingState;
    pagination?: PaginationModel;
    globalFilter?: string;
    columnFilter?: ColumnFilterState;
    columnVisibility?: ColumnVisibilityState;
    columnSizing?: Record<string, number>;
    columnOrder?: ColumnOrderState;
    columnPinning?: ColumnPinningState;
    /** Pinned rows by id — `{ top: [...], bottom: [...] }`. Client data mode only. */
    rowPinning?: RowPinningState;
    /** Row grouping: the grouped column ids, outermost first (`enableRowGrouping`). */
    grouping?: string[];
    /** The pivot (`enablePivoting`); `null` / absent = the normal table. */
    pivot?: PivotModel | null;
    selectionState?: SelectionState;
    /** TanStack ExpandedState — `true` means "expand all". */
    expanded?: boolean | Record<string, boolean>;
    density?: DataTableDensity;
}

/** Normalised filter/state passed to the server fetch handler. */
export interface TableFilters {
    globalFilter?: string;
    pagination?: PaginationModel;
    columnFilter?: ColumnFilterState;
    sorting?: SortingState;
}

export type DataRefreshReason = 'initial' | 'state-change' | 'refresh' | 'reload' | 'reset' | (string & {});

/** Context on an export page fetch (`meta.reason === 'export'`): which rows the file covers. */
export interface DataFetchExportMeta {
    scope: ExportScope;
    /** The grid's selection when `scope === 'selected'`. Filter by it server-side if you can. */
    selection?: SelectionState;
}

export interface DataFetchMeta {
    reason?: DataRefreshReason;
    delay?: number;
    force?: boolean;
    /** Present only on export page fetches (`reason: 'export'`). */
    export?: DataFetchExportMeta;
}

export interface DataRefreshOptions extends Omit<DataFetchMeta, 'export'> {
    resetPagination?: boolean;
}

export interface DataRefreshContext {
    filters: Partial<TableFilters>;
    state: Partial<TableState>;
    options: { resetPagination: boolean; force: boolean; reason: string };
}
