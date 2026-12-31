import type { CellData, RowData, TableFeatures } from '@tanstack/react-table';
import type { ComponentType } from 'react';

import type { ColumnOf, RowOf } from '../core/grid-features';
import type { ColumnFilterRule } from './filter.types';
import type { ColumnDef } from './tanstack.types';

// Values kept identical to v1 (`_selection` / `_expanding`) so persisted v1 layout
// snapshots (columnOrder/visibility/pinning) still resolve after upgrade.
export const DEFAULT_SELECTION_COLUMN_ID = '_selection';
export const DEFAULT_EXPAND_COLUMN_ID = '_expanding';
export const DEFAULT_ACTIONS_COLUMN_ID = '_actions';

interface ColumnExportContext<TData extends RowData, TValue extends CellData> {
    value: any;
    row: TData;
    rowIndex: number;
    columnId: string;
    columnDef: DataTableColumnOptions<TData, TValue> & Record<string, any>;
}

/** Props a custom filter input (`columnDef.filterComponent`) receives. */
export interface ColumnInputProps<TData extends RowData, TValue extends CellData = unknown> {
    value: any;
    onChange: (value: any) => void;
    filter: ColumnFilterRule;
    column: ColumnOf<TData, TValue>;
}

/**
 * Props a custom cell editor (`columnDef.editComponent`) receives. In **cell** edit
 * mode call `onCommit(value)` to save (or `onCancel()` to discard); in **row** edit
 * mode push every change up with `onChange(value)` — the row's Save button commits
 * the buffered values together.
 */
export interface DataTableEditComponentProps<TData extends RowData = any, TValue extends CellData = unknown> {
    value: any;
    /** Buffer a change (row mode) — also fine to call in cell mode before onCommit. */
    onChange: (value: any) => void;
    /** Commit this cell (cell mode). */
    onCommit: (value: any) => void;
    /** Discard the edit. */
    onCancel: () => void;
    row: RowOf<TData>;
    column: ColumnOf<TData, TValue>;
    align: 'left' | 'center' | 'right';
    editMode: 'cell' | 'row';
    /** Focus this editor on mount — in row mode, only the row's first editable cell. */
    autoFocus: boolean;
}

/**
 * Extra column-definition options, augmented onto every TanStack `ColumnDef`.
 * (TanStack's own `size`, `minSize`, `maxSize`, `enableResizing`, `enableSorting`,
 * `header`, `cell` remain available too.)
 */
export interface DataTableColumnOptions<TData extends RowData, TValue extends CellData = unknown> {
    /** Data type — drives default filter operators/inputs. */
    type?: 'boolean' | 'number' | 'date' | 'select' | 'text';
    /** Options for `type: 'select'` columns. */
    options?: { label: string; value: string }[];
    /** Cell + header text alignment. */
    align?: 'left' | 'center' | 'right';
    /**
     * Derive the column's value from the row when there's no plain `accessorKey`
     * (e.g. a computed/combined field). Feeds sorting, filtering, and export — so
     * the whole grid agrees on one value.
     */
    valueGetter?: (params: { row: TData }) => any;
    /**
     * Format the value for **display only** (the cell). Sorting/filtering/export
     * keep using the raw value. Ignored if the column defines its own `cell`.
     */
    valueFormatter?: (params: { value: any; row: TData }) => any;
    /**
     * Footer aggregation for this column (needs `enableAggregation`). A built-in
     * reducer (`'sum' | 'avg' | 'min' | 'max' | 'count'`) over the filtered rows,
     * or a function receiving the filtered row data. Client-mode only.
     */
    aggregation?: 'sum' | 'avg' | 'min' | 'max' | 'count' | ((rows: TData[]) => any);
    /**
     * The narrowest the grid's own box may be for this column to show (px). Below it the
     * column steps aside to make room, and comes back when the grid is wide enough again.
     * It is measured on the grid, not the window, and is never saved as hidden: the
     * Columns panel shows the column as needing more room.
     */
    minGridWidth?: number;
    /** Overrides the grid's `fitHeadings` for this column: at least as wide as its whole heading. */
    fitHeadings?: boolean;
    /**
     * Grouped by this column, the group with no value (undefined, null or empty text) stays after
     * the other groups of its level, whatever the sort. Its row still says what the column's
     * `cell` draws for it, so `cell` can name it ("No category").
     */
    groupEmptyLast?: boolean;
    /** Mark the column as filterable in the column-filter UI. */
    filterable?: boolean;
    /** Hide the per-column header ⋮ menu for just this column (needs `enableColumnMenu`). */
    disableColumnMenu?: boolean;
    /** Wrap cell text instead of truncating with an ellipsis (default: false). */
    wrapText?: boolean;
    /** Allow inline editing of this column's cells (needs a `processRowUpdate` or local data). */
    editable?: boolean | ((row: TData) => boolean);
    /**
     * Clicks anywhere in this column's cells never trigger the row click (`onRowClick` /
     * `selectOnRowClick`). Use it for a cell that holds its own control (a dropdown, a
     * switch, a link): a near-miss beside the control then does nothing instead of, say,
     * opening the row. Clicks from a menu the cell portals are covered too. On by default
     * for the built-in selection, expand, and actions columns.
     */
    disableRowClick?: boolean;
    /** Conditional class for body cells (DataGrid-style). */
    cellClassName?: string | ((context: { value: any; row: TData }) => string);
    /** Conditional class for the header cell. */
    headerClassName?: string;
    // Export controls
    /** Leave this column out of every export (CSV, Excel, server). */
    hideInExport?: boolean;
    /** The column's header in exported files (default: its `header`). */
    exportHeader?: string | ((context: { columnId: string; defaultHeader: string; columnDef: DataTableColumnOptions<TData, TValue> & Record<string, any> }) => string);
    /** Transform the raw value before it's formatted for export. */
    exportValue?: (context: ColumnExportContext<TData, TValue>) => any;
    /** How the value is written to the file — a fixed format, or a function returning the value. */
    exportFormat?: 'auto' | 'string' | 'number' | 'boolean' | 'json' | 'date' | ((context: ColumnExportContext<TData, TValue>) => any);
    // Custom inputs
    /** A custom inline editor for this column's cells (needs `editable`). */
    editComponent?: ComponentType<DataTableEditComponentProps<TData, TValue>>;
    /**
     * How a filter chip writes this column's filter value, e.g. a date in your own format. Without
     * it a date uses the column's `valueFormatter` (with no `row`), and every other type its default.
     */
    filterValueFormatter?: (value: any, rule: ColumnFilterRule) => string;
    /** A custom value input for this column in the filter panel. */
    filterComponent?: ComponentType<ColumnInputProps<TData, TValue>>;
}

declare module '@tanstack/react-table' {
    // The grid's column options, on every ColumnDef of a table with the grid's features.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface ColumnDef_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData, TValue extends CellData> {
        gridCompatFeature: DataTableColumnOptions<TData, TValue>;
    }
}

export type DataTableColumn<TData extends RowData, TValue extends CellData = unknown> = ColumnDef<TData, TValue>;
