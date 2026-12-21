import type { ColumnPinningState, Row, TanStackTable } from './tanstack.types';
import type { DataTableLocaleText } from './locale.types';
import type { RowPinningState, SortingState, ColumnOrderState } from '@tanstack/react-table';

import type { ColumnFilterState } from './filter.types';
import type { SelectionState } from './selection.types';
import type { ExportMode, ExportScope } from './export.types';
import type { TableState, PaginationModel, PivotModel } from './state.types';
import type { DataTableDensity } from '../theme/tokens';
import type { SavedView } from './views.types';

export interface DataRefreshApiOptions {
    resetPagination?: boolean;
    force?: boolean;
    reason?: string;
}

export type DataRefreshApiInput = boolean | DataRefreshApiOptions;

/**
 * Which pieces `api.layout.reset()` (and the toolbar "Reset layout" button) restores
 * to their initial values. The default set is column-layout only —
 * `['columnOrder', 'columnPinning', 'columnSizing']` — so a reset never touches the
 * user's data, filters, sorting, or page. Opt into more by passing `resetActions`.
 */
export type ResetLayoutAction =
    | 'columnOrder'
    | 'columnPinning'
    | 'columnSizing'
    | 'columnVisibility'
    | 'rowPinning'
    | 'grouping'
    | 'filters'
    | 'sorting'
    | 'pagination';

export const DEFAULT_RESET_ACTIONS: ResetLayoutAction[] = ['columnOrder', 'columnPinning', 'columnSizing'];

export interface DataTableExportApiOptions {
    filename?: string;
    /** Override the table's `exportMode` for this one export. */
    mode?: ExportMode;
    /** Force a scope; otherwise derived from selection + active filters. */
    scope?: ExportScope;
    /** Explicit column-id whitelist (in order); otherwise visible columns. */
    columns?: string[];
    onlyVisibleColumns?: boolean;
    onlySelectedRows?: boolean;
    includeHeaders?: boolean;
    delimiter?: string;
    chunkSize?: number;
    strictTotalCheck?: boolean;
    sanitizeCSV?: boolean;
}

/** Serializable layout snapshot returned by `api.layout.saveLayout()`. */
export interface SavedLayout {
    columnVisibility: Record<string, boolean>;
    columnOrder: string[];
    columnSizing: Record<string, number>;
    columnPinning: ColumnPinningState;
    rowPinning?: RowPinningState;
    /** Row grouping (column ids); omitted when nothing is grouped. */
    grouping?: string[];
    /** The pivot; omitted when the table isn't pivoted. */
    pivot?: PivotModel | null;
    pagination?: PaginationModel;
    globalFilter?: string;
    columnFilter?: ColumnFilterState;
    sorting?: SortingState;
    density?: DataTableDensity;
}

/**
 * The single saved layout of the Layout control (`layoutSave`, `savedLayout`, `onLayoutSave`):
 * the layout part of a {@link SavedLayout}. Query state (sorting, filters, search, page) is not
 * part of it. `density` is omitted when the grid's density is a controlled prop.
 */
export interface DataTableLayout {
    /** Hidden columns only (`{ id: false }`); a visible column is not listed. */
    columnVisibility: Record<string, boolean>;
    /** `[]` when the columns are in their original order. */
    columnOrder: string[];
    columnSizing: Record<string, number>;
    columnPinning: ColumnPinningState;
    grouping: string[];
    density?: DataTableDensity;
}

/** The Layout control's save status. */
export type LayoutSaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Imperative handle exposed via `apiRef`. */
/** Where `api.data.scrollToRow` puts the row. */
export type ScrollToRowAlign = 'auto' | 'start' | 'center' | 'end';

export interface DataTableApi<T extends Record<string, any> = any> {
    table: {
        /** The underlying TanStack `Table` instance, for anything the grid API doesn't cover. */
        getTable: () => TanStackTable<T>;
    };

    columnVisibility: {
        /** Show a hidden column. */
        showColumn: (columnId: string) => void;
        /** Hide a column. */
        hideColumn: (columnId: string) => void;
        /** Show the column if hidden, hide it if shown. */
        toggleColumn: (columnId: string) => void;
        /** Show every column. */
        showAllColumns: () => void;
        /** Hide every column that can be hidden. */
        hideAllColumns: () => void;
        /** Back to `initialState.columnVisibility`. */
        resetColumnVisibility: () => void;
        /** Whether the column is stepped aside because the grid is narrower than its `minGridWidth`. */
        isHiddenForRoom: (columnId: string) => boolean;
        /** Open the toolbar "Columns" management panel (registered by the toolbar; no-op if it isn't mounted). */
        openPanel: () => void;
    };

    columnOrdering: {
        /** Set the full column order (ids, left to right). */
        setColumnOrder: (columnOrder: ColumnOrderState) => void;
        /** Move one column to a position in the current order. */
        moveColumn: (columnId: string, toIndex: number) => void;
        /** Back to `initialState.columnOrder` (or the `columns` order). */
        resetColumnOrder: () => void;
    };

    columnPinning: {
        /** Pin a column to the left (inline-start) edge. */
        pinColumnLeft: (columnId: string) => void;
        /** Pin a column to the right (inline-end) edge. */
        pinColumnRight: (columnId: string) => void;
        /** Unpin a column. */
        unpinColumn: (columnId: string) => void;
        /** Set the whole pinning state: `{ left: ids, right: ids }`. */
        setPinning: (pinning: ColumnPinningState) => void;
        /** Back to `initialState.columnPinning` (and the default pins of the built-in columns). */
        resetColumnPinning: () => void;
    };

    /** Whole-row edit mode (`editMode: 'row'`). */
    editing: {
        /** Open a row for editing (all its editable cells). */
        startRowEdit: (rowId: string) => void;
        /** Commit the row being edited — fires `processRowUpdate` once. */
        saveRowEdit: () => void;
        /** Discard the row being edited. */
        cancelRowEdit: () => void;
        /** Id of the row in edit mode, or `null`. */
        getEditingRowId: () => string | null;
        /** Whether this row is in edit mode. */
        isRowInEditMode: (rowId: string) => boolean;
    };

    /** Pivoting (`enablePivoting`, client data). */
    pivot: {
        /** Show a pivot table (`null` = back to the normal table). */
        setPivotModel: (model: PivotModel | null) => void;
        /** The current pivot model, or `null`. */
        getPivotModel: () => PivotModel | null;
    };

    /** Row grouping (`enableRowGrouping`, client data). */
    grouping: {
        /** Set the grouped columns, outermost first (`[]` ungroups). */
        setGrouping: (columnIds: string[]) => void;
        /** Add a column as the innermost grouping level. */
        groupByColumn: (columnId: string) => void;
        /** Stop grouping by a column. */
        ungroupColumn: (columnId: string) => void;
        /** Remove all grouping. */
        clearGrouping: () => void;
        /** The grouped column ids, outermost first. */
        getGrouping: () => string[];
        /** Expand every group (`true`) or collapse every group (`false`). */
        expandAllGroups: (expanded: boolean) => void;
    };

    rowPinning: {
        /** Pin a row to the top band (client data only). */
        pinRowTop: (rowId: string) => void;
        /** Pin a row to the bottom band (client data only). */
        pinRowBottom: (rowId: string) => void;
        /** Unpin a row. */
        unpinRow: (rowId: string) => void;
        /** Set the whole row-pinning state: `{ top: ids, bottom: ids }`. */
        setRowPinning: (pinning: RowPinningState) => void;
        /** Back to `initialState.rowPinning`. */
        resetRowPinning: () => void;
        /** The pinned row ids: `{ top, bottom }`. */
        getPinnedRowIds: () => RowPinningState;
    };

    columnResizing: {
        /** Set a column's width in px. */
        resizeColumn: (columnId: string, width: number) => void;
        /** Fit a column to its widest rendered cell (the header double-click). */
        autoSizeColumn: (columnId: string) => void;
        /** Fit every resizable column to its content. */
        autoSizeAllColumns: () => void;
        /** Back to `initialState.columnSizing` (or the column `size`s). */
        resetColumnSizing: () => void;
    };

    aggregation: {
        /** Per-column footer totals over the filtered rows: `{ [columnId]: value }`. */
        getTotals: () => Record<string, any>;
    };

    clipboard: {
        /** Copy the selected rows (visible export columns) to the clipboard as delimited text; resolves the count copied. */
        copySelectedRows: (options?: { includeHeaders?: boolean; delimiter?: string }) => Promise<number>;
    };

    filtering: {
        /** Set the quick-search text (resets to page 1). */
        setGlobalFilter: (filter: string) => void;
        /** Clear the quick-search text. */
        clearGlobalFilter: () => void;
        /** Replace the column-filter state; `isApply: true` applies it (resets the page, refetches in server mode). */
        setColumnFilters: (filters: ColumnFilterState, isApply?: boolean) => void;
        /** Add an applied rule for a column (e.g. `addColumnFilter('age', 'greaterThan', 30)`). */
        addColumnFilter: (columnId: string, operator: string, value: any) => void;
        /** Remove one applied rule by its rule id. */
        removeColumnFilter: (filterId: string) => void;
        /** Remove every column-filter rule (applied and pending). */
        clearAllFilters: () => void;
        /** Back to `initialState.columnFilter`, applied. */
        resetFilters: () => void;
        /** Open the toolbar column-filter panel with a rule pre-targeting `columnId` (registered by the filter control; no-op if it isn't mounted). */
        openColumnFilter: (columnId: string) => void;
        /** Remove all applied + pending filter rules for a single column (used by the column menu's "Clear filter"). */
        clearColumnFilter: (columnId: string) => void;
    };

    sorting: {
        /** Set the full sort model: `[{ id, desc }]`. */
        setSorting: (sorting: SortingState) => void;
        /** Sort by one column: `'asc'`, `'desc'`, or `false` to unsort it. */
        sortColumn: (columnId: string, direction: 'asc' | 'desc' | false) => void;
        /** Remove all sorting. */
        clearSorting: () => void;
        /** Back to `initialState.sorting`. */
        resetSorting: () => void;
    };

    pagination: {
        /** Go to a page (0-based), clamped to the pages that exist. */
        goToPage: (pageIndex: number) => void;
        /** Next page (stays on the last page). */
        nextPage: () => void;
        /** Previous page (stays on the first page). */
        previousPage: () => void;
        /** Change the page size and go to page 1. */
        setPageSize: (pageSize: number) => void;
        /** Go to page 1. */
        goToFirstPage: () => void;
        /** Go to the last page. */
        goToLastPage: () => void;
        /** Back to `initialState.pagination`. */
        resetPagination?: () => void;
    };

    selection: {
        /** Select a row (respects `isRowSelectable`). */
        selectRow: (rowId: string) => void;
        /** Deselect a row. */
        deselectRow: (rowId: string) => void;
        /** Select the row if not selected, deselect it if selected. */
        toggleRowSelection: (rowId: string) => void;
        /** `selectMode="page"`: add the current page's rows. `"all"`: select every row. */
        selectAll: () => void;
        /**
         * Select every row the filters leave, on every page, also in page mode: the selection becomes
         * `{ ids: [], type: 'exclude' }`, and rows unticked after it are the ones left out. In server
         * mode the app acts on them by its filters (the grid has only one page of them).
         */
        selectAllMatching: () => void;
        /** Clear the whole selection (every page). */
        deselectAll: () => void;
        /** What the header checkbox does: select / deselect the page (or everything in `"all"` mode). */
        toggleSelectAll: () => void;
        /** The selection as `{ ids, type: 'include' | 'exclude' }` (`exclude` after select-all in `"all"` mode). */
        getSelectionState: () => SelectionState;
        /** How many rows are selected (in `"all"` mode: total minus the excluded ids). */
        getSelectedCount: () => number;
        /** The selected rows that are loaded (server mode: the current page only). */
        getSelectedRows: () => Row<T>[];
        /** Whether a row is selected. */
        isRowSelected: (rowId: string) => boolean;
    };

    data: {
        /** Re-run `onFetchData` with the current state and call `onRefreshData`. `true` / `{ resetPagination: true }` goes to page 1. */
        refresh: (options?: DataRefreshApiInput) => void;
        /** Like `refresh`, with `meta.reason: 'reload'`. */
        reload: (options?: DataRefreshApiOptions) => void;
        /** Reset the grid's whole state (columns, filters, sorting, page, selection, expansion) to its initial values, then reload. */
        resetAll: () => void;
        /** All rows the grid holds (client: the full data; server: the loaded page). A copy. */
        getAllData: () => T[];
        /** A row's data by id (any loaded row, not just the current page). */
        getRowData: (rowId: string) => T | undefined;
        /** The row at a display index on the current page. */
        getRowByIndex: (index: number) => T | undefined;
        /**
         * Scroll a row of the rows shown (the current page) into view, also one not drawn yet under
         * `enableVirtualization`. `align` is where it lands; `'auto'` (default) moves only when it is out of
         * sight. Returns whether the row is among the rows shown.
         */
        scrollToRow: (rowId: string, options?: { align?: ScrollToRowAlign }) => boolean;
        /** Merge changes into a row (by id). The grid keeps a local copy until a new `data` prop or fetch replaces it. */
        updateRow: (rowId: string, updates: Partial<T>) => void;
        /** Merge changes into the row at an index in the data. */
        updateRowByIndex: (index: number, updates: Partial<T>) => void;
        /** Insert a row (at `index`, default the end). */
        insertRow: (newRow: T, index?: number) => void;
        /** Remove a row by id. */
        deleteRow: (rowId: string) => void;
        /** Remove the row at an index in the data. */
        deleteRowByIndex: (index: number) => void;
        /** Remove the selected rows and clear the selection. No-op after select-all in `selectMode="all"` (no explicit id list). */
        deleteSelectedRows: () => void;
        /** Replace every row. */
        replaceAllData: (newData: T[]) => void;
        /** Merge changes into several rows: `[{ rowId, data }]`. */
        updateMultipleRows: (updates: Array<{ rowId: string; data: Partial<T> }>) => void;
        /** Insert several rows (at `startIndex`, default the end). */
        insertMultipleRows: (newRows: T[], startIndex?: number) => void;
        /** Remove several rows by id. */
        deleteMultipleRows: (rowIds: string[]) => void;
        /** Set one field of a row (by id). */
        updateField: (rowId: string, fieldName: keyof T, value: any) => void;
        /** Set one field of the row at an index in the data. */
        updateFieldByIndex: (index: number, fieldName: keyof T, value: any) => void;
        /** Rows matching a predicate (searches all held rows, ignoring filters). */
        findRows: (predicate: (row: T) => boolean) => T[];
        /** Index in the data of the first row matching a predicate, or `-1`. */
        findRowIndex: (predicate: (row: T) => boolean) => number;
        /** Number of rows held (before filtering). */
        getDataCount: () => number;
        /** Number of rows after filtering (client filtering). */
        getFilteredDataCount: () => number;
    };

    layout: {
        /**
         * Reset a configurable subset of the layout to its initial values, without
         * touching data (no reload). Defaults to {@link DEFAULT_RESET_ACTIONS}
         * (`columnOrder` + `columnPinning` + `columnSizing`). This backs the toolbar
         * "Reset layout" button.
         */
        reset: (actions?: ResetLayoutAction[]) => void;
        /** Reset the ENTIRE view state (columns, filters, sorting, pagination, density). */
        resetLayout: () => void;
        /** `resetLayout()` + reload the data. */
        resetAll: () => void;
        /** Snapshot of the layout (columns, sizing, pinning, filters, sorting, page, density) to persist yourself. */
        saveLayout: () => SavedLayout;
        /** Apply a snapshot from `saveLayout()` (missing keys are left as they are). */
        restoreLayout: (layout: Partial<SavedLayout>) => void;
        /**
         * The Layout control's Save: keep the current layout as the saved one (browser storage,
         * or `onLayoutSave`). Ignored while a save is pending or in pivot mode.
         */
        save: () => void;
        /** Back to the saved layout (drops the unsaved changes). Never writes. */
        discard: () => void;
        /**
         * Back to the ORIGINAL layout (`initialState`), hidden columns, density and grouping
         * included; sorting, filters and the page are kept. Auto mode saves it as usual; manual
         * mode leaves it unsaved until `save()`.
         */
        restoreOriginal: () => void;
        /** The layout differs from the saved one. */
        isDirty: () => boolean;
        /** The saved layout (the original one when nothing is saved yet). */
        getSavedLayout: () => DataTableLayout;
        /** `idle` · `saving` · `saved` · `error`. */
        getSaveStatus: () => LayoutSaveStatus;
        /** Scrolls back to the first row (the grid's own scroll, or the page / pane that scrolls it). */
        scrollToTop: () => void;
        /** The grid's own width in px (its box, not the window); `null` before it is mounted. */
        getGridWidth: () => number | null;
    };

    /** Saved/named views — capture the current layout as a named preset and switch between them. */
    views: {
        /** All saved views. */
        listViews: () => SavedView[];
        /** Id of the active view, or `null` for the default. */
        getActiveViewId: () => string | null;
        /** The active view, or `null` for the default. */
        getActiveView: () => SavedView | null;
        /** Capture the current layout as a new named view and make it active. */
        saveView: (name: string) => SavedView;
        /** Overwrite a view's captured layout with the current one. */
        updateView: (id: string) => void;
        /** Apply a saved view's layout and make it active. */
        applyView: (id: string) => void;
        /** Rename a view. */
        renameView: (id: string, name: string) => void;
        /** Delete a view. Deleting the active one switches back to the default view and resets the layout. */
        deleteView: (id: string) => void;
        /** Clear the active view and reset the layout to its initial state. */
        resetView: () => void;
        /** True when the current layout diverges from the active view (or any layout when none is active). */
        isDirty: () => boolean;
    };

    state: {
        /** The full TanStack table state. */
        getTableState: () => Partial<TableState>;
        /** The column-filter state: applied `filters` + `logic`, and the `pending*` drafts. */
        getCurrentFilters: () => ColumnFilterState;
        /** The sort model: `[{ id, desc }]`. */
        getCurrentSorting: () => SortingState;
        /** The page: `{ pageIndex, pageSize }`. */
        getCurrentPagination: () => PaginationModel;
        /** Same as `selection.getSelectionState()`. */
        getCurrentSelection: () => SelectionState;
        /** The quick-search text. */
        getGlobalFilter: () => string;
        /** The resolved UI strings (your `localeText` merged over the English defaults). */
        getLocaleText: () => DataTableLocaleText;
    };

    /**
     * Call `listener` after every grid render (state, data or prop change). Returns the
     * unsubscribe function. Used by `<GridColumnsPanel>` / `<GridFilterPanel>` / `useGridApi`
     * to stay in sync with a grid rendered elsewhere.
     */
    subscribe: (listener: () => void) => () => void;

    export: {
        /** Export to CSV using the active (or per-call) export mode. */
        exportCSV: (options?: DataTableExportApiOptions) => Promise<void>;
        /** Export to XLSX (small/medium only — Excel caps at 1,048,576 rows). */
        exportExcel: (options?: DataTableExportApiOptions) => Promise<void>;
        /** Whether an export is running. */
        isExporting: () => boolean;
        /** Abort the running export. */
        cancelExport: () => void;
    };
}
