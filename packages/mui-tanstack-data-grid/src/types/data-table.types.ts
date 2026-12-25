import type { ColumnDef, ColumnPinningState, Row } from './tanstack.types';
import type { ReactNode, MouseEvent, RefObject, ComponentType } from 'react';
import type { SortingState, ColumnResizeMode, RowPinningState, PaginationState } from '@tanstack/react-table';

import type { DataTableDensity, DataTableVariants } from '../theme/tokens';
import type { ColumnFilterState } from './filter.types';
import type { SelectionState, SelectMode } from './selection.types';
import type { DataTableLoggingOptions } from './logging.types';
import type { DataTableApi, DataTableLayout, ResetLayoutAction } from './api.types';
import type { SavedView } from './views.types';
import type { DataTableSlots, PartialSlotProps } from './slots.types';
import type { DataTableLocaleText } from './locale.types';
import type { PersistOptions } from '../utils/persistence';
import type {
    ExportConcurrencyMode,
    ExportProgressPayload,
    ExportStateChange,
    ExportMode,
    ExcelWriter,
    ExportSink,
    ExportRequest,
    ExportJobRef,
    ExportJobStatus,
    ServerExportResult,
} from './export.types';
import type {
    TableState,
    TableFilters,
    DataFetchMeta,
    DataRefreshContext,
    PivotModel,
} from './state.types';

/**
 * The built-in toolbar controls, as ready-to-render elements, handed to
 * `renderToolbar` so callers can arrange them in any order/position. A control
 * is `null` when its feature flag is off (e.g. `search` is null without
 * `enableGlobalFilter`). Each `columns`/`density`/`export` element already
 * includes its popover/menu, so it works wherever you place it.
 */
/** How built-in toolbar controls render: `'icon'` (icon + tooltip) or `'text'` (icon + label). */
export type ToolbarVariant = 'icon' | 'text';

/** `fillHeight` options: the grid reaches the bottom of the window, so only its rows scroll. */
export interface DataTableFillHeight {
    /** The smallest height (px, default `360`); below it the grid keeps this height and the page scrolls. */
    minHeight?: number;
    /** Space left under the grid (px, default `0`), e.g. the page's bottom padding. */
    bottomOffset?: number;
}

/** `backToTop` options. */
export interface DataTableBackToTop {
    /** How far the rows must be scrolled (px) before the button shows. Default: one screen (the scroll box's height). */
    threshold?: number;
}

/** The built-in toolbar controls that can go under the toolbar's More menu (`toolbarOverflow`). */
export type ToolbarOverflowControl = 'columns' | 'density' | 'export' | 'refresh' | 'reset' | 'viewToggle';

/** Puts the built-in controls not in `keep` under one More (⋮) menu, for a narrow toolbar. */
export interface ToolbarOverflow {
    /** Controls that stay in the toolbar. Search, filters, views and layout always stay. Default `[]`. */
    keep?: ToolbarOverflowControl[];
    /** Only while the grid is narrower than this (px). Without it the More menu is always used. */
    belowWidth?: number;
}

/** How the toolbar's quick search shows: an always-visible field, or an icon that expands (2.0). */
export type SearchVariant = 'field' | 'collapsed';

/**
 * A filter the app applies outside the grid (a date range above the table, a tab, a URL
 * parameter), shown as an outlined chip in the active-filter strip. The grid never stores or
 * applies it: it only shows the label and calls the handlers.
 */
export interface DataTableExternalFilter {
    /** Stable id (also the React key). */
    id: string;
    /** The full chip text, e.g. "Period: Last 30 days". */
    label: string;
    /** Clicking the chip calls this with the chip element, to anchor the app's own editor. Without it the label isn't clickable. */
    onEdit?: (anchor: HTMLElement) => void;
    /** The chip's cross (and "Clear all") calls this. Without it the chip has no cross and "Clear all" leaves it. */
    onRemove?: () => void;
}

export interface DataTableToolbarControls {
    /** Collapsible global search. */
    search: ReactNode;
    /** Saved-views control (picker + save/update/delete). */
    views: ReactNode;
    /** The Layout control (save / discard / restore the one layout). */
    layout: ReactNode;
    /** Column-filter button + popover. */
    filter: ReactNode;
    /** Columns button + panel (show/hide, pin, reorder). */
    columns: ReactNode;
    /** Density selector button + menu. */
    density: ReactNode;
    /** Export button + menu (CSV/Excel). */
    export: ReactNode;
    /** Refresh button. */
    refresh: ReactNode;
    /** Reset button. */
    reset: ReactNode;
    /** Grid ⇄ list view toggle. */
    viewToggle: ReactNode;
    /** The More (⋮) menu holding the controls `toolbarOverflow` moved there (null when off). */
    more: ReactNode;
    /** Your `extraFilter` node. */
    extraFilter: ReactNode;
}

/**
 * Props for the `<DataTable>` component.
 *
 * Naming conventions: `enableX` = feature toggle · `onXChange` = state callback ·
 * `xMode` = client/server · `renderX` = render function · plain adjectives
 * (`striped`, `hover`) = visual modifiers. v1 names are kept as `@deprecated`
 * aliases and removed in v3.
 */
/** A single per-row action shown in the auto-generated actions column. */
export interface DataTableRowAction<T extends Record<string, any> = any> {
    /** Tooltip (icon mode) and menu-item text (menu mode). */
    label: string;
    /** Icon component (e.g. a per-path MUI icon or lucide icon). Required for icon mode. */
    icon?: ComponentType<any>;
    onClick: (row: Row<T>) => void;
    /** Render the action disabled for this row. */
    disabled?: boolean;
    /** Omit the action for this row entirely. */
    hidden?: boolean;
    /** MUI colour for the icon button / menu item. */
    color?: 'inherit' | 'primary' | 'secondary' | 'error' | 'info' | 'success' | 'warning';
}

/** Params passed to `renderListItem` for each row in list view. */
export interface DataTableListItemParams<T extends Record<string, any>> {
    /** The row's original data. */
    row: T;
    /** The underlying TanStack row node (for `getIsSelected`, `depth`, …). */
    rowNode: Row<T>;
    /** The imperative grid API (selection, editing, data CRUD, …). */
    api: DataTableApi<T>;
    /** The row's display index on the current page. */
    index: number;
    /** Whether the row is currently selected. */
    isSelected: boolean;
}

export interface DataTableProps<T extends Record<string, any>> {
    // ── Data ──────────────────────────────────────────────────────────────
    /** Column definitions. */
    columns: ColumnDef<T, any>[];
    /** Row data (client mode). */
    data?: T[];
    /** Total row count for server mode. */
    rowCount?: number;
    /** Returns a stable id for a row. Defaults to `row[idKey]`. */
    getRowId?: (row: T, index: number) => string;
    /** Shorthand for `getRowId` when the id is a single field (default: `'id'`). */
    idKey?: keyof T;
    /** Custom node rendered on the **right** of the toolbar. */
    extraFilter?: ReactNode | null;
    /** Custom node rendered on the **left of the footer** (opposite pagination) — e.g. a
     *  "show deleted" toggle. The footer appears whenever this or `enablePagination` is set. */
    footerFilter?: ReactNode | null;
    /** Show a sticky footer **summary row** with per-column `aggregation` totals (client mode). */
    enableAggregation?: boolean;
    /**
     * Totals worked out by the server, for server mode, where the grid only holds one page
     * and must not add it up. Shown in the sticky summary row: `label` ("Total of 29
     * invoices") under the first data column, and each column's figure under it. The keys
     * of `values` say which columns have a total: while `loading` their cells are grey,
     * and with `error` the label says it and the figures are left out. Takes the place of
     * `enableAggregation`'s totals.
     */
    serverTotals?: DataTableServerTotals | null;
    /**
     * Page mode: when every row of the page is ticked and there are more, the bulk bar offers
     * "Select all 129" (`localeText.selectAllMatching`), which selects every row the filters leave
     * (`selection.selectAllMatching()`). The bar then says "All 129 selected", or "128 of 129
     * selected" with some taken out again (`localeText.selectedOfAll`).
     */
    enableSelectAllMatching?: boolean;
    /**
     * Clears the selection when the rows change meaning: the quick search, a column filter or
     * `externalFilters` changes. Sorting, turning a page and refreshing keep it. Off by default.
     * `onSelectionChange` fires once with the empty selection.
     */
    clearSelectionOnQueryChange?: boolean;
    /**
     * Clears the selection whenever this value changes (compared with `Object.is`), e.g. the app's
     * own tab or "Show deleted". Lets the app say so without calling the API from an effect.
     */
    selectionResetKey?: unknown;
    /** Override built-in UI strings (operators, toolbar, pagination, …). Falls back to `enUS`. */
    localeText?: Partial<DataTableLocaleText>;
    /**
     * Rearrange / restyle the built-in toolbar. Receives the ready-made control
     * elements ({@link DataTableToolbarControls}) so you can place them in any
     * order or position (e.g. search on the right). Return your layout. For a
     * complete replacement, use `slots.toolbar` instead.
     */
    renderToolbar?: (controls: DataTableToolbarControls) => ReactNode;

    /** @deprecated Renamed to `rowCount`. */
    totalRow?: number;

    // ── Data modes / fetching ─────────────────────────────────────────────
    dataMode?: 'client' | 'server';
    initialState?: Partial<TableState>;
    /**
     * Opt-in view-state persistence. Set a stable `stateKey` to remember the
     * grid's state — pagination, sort, search, filters, column order / width /
     * visibility / pinning, density — across reloads and remounts with no extra
     * wiring (read into `initialState` on mount, written on change). Selection
     * and row expansion are excluded by default. Tune via {@link persist}.
     */
    stateKey?: string;
    persist?: PersistOptions;

    // ── Saved / named views ───────────────────────────────────────────────
    /**
     * Show a toolbar **Views** control that captures the current layout (filters,
     * sort, column visibility/order/size, pinning, density, page size) as a named
     * preset the user can switch between, update, and delete. Uncontrolled views are
     * stored under `dt:<stateKey>:views` (needs a `stateKey`; in-memory otherwise).
     */
    enableSavedViews?: boolean;
    /** Controlled views list (presence switches the feature to controlled mode). */
    views?: SavedView[];
    onViewsChange?: (views: SavedView[]) => void;
    /** Controlled active view id (`null` = the synthetic Default view). */
    activeViewId?: string | null;
    onActiveViewChange?: (id: string | null) => void;
    initialLoadData?: boolean;
    onDataStateChange?: (state: Partial<TableState>) => void;
    onFetchData?: (filters: Partial<TableFilters>, meta?: DataFetchMeta) => Promise<{ data: T[]; total: number }>;
    onFetchStateChange?: (filters: Partial<TableState>, options?: DataFetchMeta) => void;
    /**
     * `onFetchData` (or `onRefreshData`) rejected. The grid keeps the rows it already shows; with
     * nothing to show it renders a load-error overlay with a Retry button (`slots.errorOverlay`).
     */
    onFetchError?: (error: unknown, meta?: DataFetchMeta) => void;
    /**
     * Called whenever the data is refreshed or reloaded — the toolbar Refresh button,
     * `api.data.refresh()` / `reload()`. Use it to refetch data the grid doesn't load itself
     * (e.g. a React Query `refetch`). Runs alongside `onFetchData` when both are set.
     */
    onRefreshData?: (context: DataRefreshContext) => void | Promise<void>;

    // ── Export ────────────────────────────────────────────────────────────
    /** Where export work happens. Default `'client'`; switch per call via the API too. */
    exportMode?: ExportMode;
    exportFilename?: string;
    exportConcurrency?: ExportConcurrencyMode;
    /** Rows per page when paging server data for export (default 1000). */
    exportChunkSize?: number;
    /** Fail instead of writing a partial file when fewer rows arrive than the server's `total`. Default `false`. */
    exportStrictTotalCheck?: boolean;
    exportSanitizeCSV?: boolean;
    /** Client file sink: `'auto'` (stream where supported), `'stream'`, or `'blob'`. */
    exportSink?: ExportSink;
    /** Delay between paged fetches in ms. Default `0`. Raise for rate-limited APIs. */
    exportInterPageDelayMs?: number;
    /** Concurrent paged fetches when the total is known. Default `1` (sequential). */
    exportFetchConcurrency?: number;
    /** Max rows the client will build into a file before erroring (guard). */
    exportMaxClientRows?: number;
    /** Truncate XLSX at Excel's row cap instead of throwing. Default `false`. */
    exportTruncateXlsx?: boolean;
    /**
     * Build Excel files with your own writer (e.g. `exceljs`) instead of the optional `xlsx`
     * peer, which then need not be installed. Receives the formatted records; returns the bytes.
     */
    exportExcelWriter?: ExcelWriter;
    /** Poll interval for `server-async` jobs in ms. Default `2000`. */
    exportPollIntervalMs?: number;
    /** Force a renamed download for `{ fileUrl }` (buffers — avoid for huge files). */
    exportRenameDownload?: boolean;
    /** Emit progress at most every N rows (kills the per-row render storm). Default `2000`. */
    exportProgressEvery?: number;
    onExportProgress?: (progress: ExportProgressPayload) => void;
    onExportComplete?: (result: { success: boolean; filename: string; totalRows: number }) => void;
    onExportError?: (error: { message: string; code: string }) => void;
    onExportStateChange?: (state: ExportStateChange) => void;
    /**
     * `server-file` / `server-async`: the server builds the finished file from the
     * {@link ExportRequest} and returns `{ blob }`, `{ fileUrl }`, or `{ jobId }`.
     *
     * `client` / `server-data` with server data and no `onFetchData`: return ALL matching
     * rows as `{ data, total }` in one shot; the client formats and writes the file.
     */
    onServerExport?: (request: ExportRequest, signal?: AbortSignal) => Promise<ServerExportResult<T>>;
    /** `server-data`: stream raw rows from the server; the client formats + writes them. */
    onExportStream?: (request: ExportRequest, signal?: AbortSignal) => AsyncIterable<T[]> | Promise<AsyncIterable<T[]>>;
    /** `server-async`: poll an export job until it is ready (or errors). */
    onExportPoll?: (job: ExportJobRef, signal?: AbortSignal) => Promise<ExportJobStatus>;
    onExportCancel?: () => void;

    // ── Selection ─────────────────────────────────────────────────────────
    enableRowSelection?: boolean | ((row: Row<T>) => boolean);
    enableMultiRowSelection?: boolean;
    selectMode?: SelectMode;
    isRowSelectable?: (params: { row: T; id: string }) => boolean;
    onSelectionChange?: (selection: SelectionState) => void;

    // ── Row interaction ───────────────────────────────────────────────────
    onRowClick?: (event: MouseEvent<HTMLDivElement>, row: Row<T>) => void;
    selectOnRowClick?: boolean;
    /**
     * Per-row actions (Edit / Delete / View…). Providing this adds an auto-generated
     * `_actions` column (right-pinned when `enableColumnPinning` is on); the per-row
     * return value controls which actions show for that row (return `[]` for none).
     * Few actions render as inline icon buttons; more (or any without an icon) collapse
     * into an overflow menu.
     */
    getRowActions?: (row: Row<T>) => DataTableRowAction<T>[];
    /** Force the row-actions presentation. `'auto'` (default) picks icons vs menu. */
    rowActionsDisplay?: 'icons' | 'menu' | 'auto';

    // ── Editing ───────────────────────────────────────────────────────────
    /**
     * Commit an inline cell edit (mark columns with `editable`). Receives the updated
     * row and the original; return the row to persist (optionally transformed), or throw
     * to reject. On success the grid applies the returned row to its data; on a throw the
     * edit reverts. Without it, edits update the grid's local data directly.
     */
    processRowUpdate?: (newRow: T, oldRow: T) => T | Promise<T>;
    /** Called when `processRowUpdate` throws/rejects (the edit is reverted). */
    onProcessRowUpdateError?: (error: unknown) => void;
    /**
     * `'cell'` (default) edits one cell at a time (commit on Enter/blur). `'row'` opens
     * all of a row's editable cells together with explicit **Save** / **Cancel** in the
     * actions column; `processRowUpdate` then fires **once** with the fully-updated row.
     */
    editMode?: 'cell' | 'row';
    /** Row entered edit mode (`editMode: 'row'`). */
    onRowEditStart?: (params: { row: Row<T> }) => void;
    /** Row left edit mode — `reason` is `'save'` or `'cancel'`. */
    onRowEditStop?: (params: { row: Row<T>; reason: 'save' | 'cancel' }) => void;

    // ── Bulk actions ──────────────────────────────────────────────────────
    enableBulkActions?: boolean;
    renderBulkActions?: (selectionState: SelectionState) => ReactNode;
    /**
     * Drawn in the bulk bar right after Clear selection, on the left, while the actions keep to the
     * right: for what the selection adds up to, e.g. "Amount ₹4,12,600".
     */
    renderBulkSummary?: (selectionState: SelectionState) => ReactNode;
    /** @deprecated Renamed to `renderBulkActions`. */
    bulkActions?: (selectionState: SelectionState) => ReactNode;

    // ── Column resizing ───────────────────────────────────────────────────
    enableColumnResizing?: boolean;
    columnResizeMode?: ColumnResizeMode;
    onColumnSizingChange?: (sizing: Record<string, number>) => void;

    // ── Column reordering ─────────────────────────────────────────────────
    enableColumnReordering?: boolean;
    onColumnOrderChange?: (columnOrder: string[]) => void;
    /** @deprecated Renamed to `enableColumnReordering`. */
    enableColumnDragging?: boolean;
    /** @deprecated Renamed to `onColumnOrderChange`. */
    onColumnDragEnd?: (columnOrder: string[]) => void;

    // ── Column pinning ────────────────────────────────────────────────────
    enableColumnPinning?: boolean;
    onColumnPinningChange?: (pinning: ColumnPinningState) => void;

    // ── Row pinning ───────────────────────────────────────────────────────
    /**
     * Pin individual rows to the top and/or bottom so they stay visible while the
     * rest scroll — pinned rows survive sort, filter, and pagination. Pin via
     * `apiRef.current.rowPinning` or the exported `createRowPinAction` helper (spread
     * into `getRowActions`), and seed pins with `initialState.rowPinning`.
     * **Client data mode only** (like footer aggregation); ignored under server
     * pagination. Top-level rows only (not tree sub-rows).
     */
    enableRowPinning?: boolean;
    onRowPinningChange?: (pinning: RowPinningState) => void;

    // ── Column visibility ─────────────────────────────────────────────────
    enableColumnVisibility?: boolean;
    onColumnVisibilityChange?: (visibility: Record<string, boolean>) => void;

    // ── Column menu (header kebab) ─────────────────────────────────────────
    /**
     * Per-column header "⋮" menu with sort (asc/desc/clear), hide column, and
     * autosize — actions that reuse the existing engine APIs (so each item is
     * gated by `enableSorting`/`enableColumnVisibility`/`enableColumnResizing`).
     * Default `true`. Opt a single column out via `columnDef.disableColumnMenu`.
     */
    enableColumnMenu?: boolean;
    /**
     * Lay the header "⋮" over the end of its heading instead of beside it. Hidden until the
     * heading is hovered or focused (and while its menu is open or its column is filtered), it
     * then takes no room, so a column can be as narrow as its title and sort arrow. The ⋮ sits
     * on the header's background, over the end of a long title. Default `false`.
     */
    columnMenuOverlay?: boolean;
    /**
     * Never cut off a heading: each column is at least as wide as its title and the controls beside
     * it (sort arrow, ⋮ menu), measured on screen. It raises a smaller `minSize` and never lowers
     * one; resizing and Autosize stop there too, a `maxSize` still wins, and nothing is saved.
     * Only plain-text headings are measured; `wrapText` columns wrap instead. A column's own
     * `fitHeadings` overrides this. Default `false`.
     */
    fitHeadings?: boolean;
    /**
     * When the column menu offers **Filter**. `'auto'` (default): only while the built-in filter
     * control is shown (a `slots.columnFilterControl` hides it, as the replacement may not open a
     * panel). `'always'`: whenever filtering is on; the item calls `api.filtering.openColumnFilter`,
     * which a custom control reads from `engine.signals.filterPanelRequest`.
     */
    columnMenuFilter?: 'auto' | 'always';
    /**
     * Edge shadow on the last left-pinned / first right-pinned column. `'scroll'`
     * (default) — only while content is scrolled under that side. `'always'` — always
     * drawn. `'none'` — never. Its colour is the `--dt-pinned-shadow` token.
     */
    pinnedShadow?: 'scroll' | 'always' | 'none';
    /**
     * Named looks per section: `header` (`'subtle'` · `'plain'` · `'tinted'`), `selection`
     * (`'tint'` · `'neutral'`) and `bulkBar` (`'soft'` · `'solid'` · `'neutral'`). They set
     * `--dt-*` tokens only, so slots work with every variant and a token you set still wins.
     * Merged key by key over the theme's `defaultProps.variants` (see `createDataTableTheme`).
     * Defaults: `{ header: 'subtle', selection: 'tint', bulkBar: 'soft' }`.
     */
    variants?: DataTableVariants;

    // ── Row grouping ──────────────────────────────────────────────────────
    /**
     * Group rows by one or more columns into collapsible group rows, with per-group subtotals
     * from each column's `aggregation`. Set the grouping with `initialState.grouping`, the
     * column ⋮ menu ("Group by this column"), or `apiRef.current.grouping`. Client data only.
     */
    enableRowGrouping?: boolean;
    /** The grouping changed (column ids, outermost first). */
    onRowGroupingChange?: (grouping: string[]) => void;
    /**
     * Pivoting: show a summary table — one row per combination of `pivot.rows`, one column per
     * value of `pivot.columns`, and `pivot.values` aggregated at each intersection. Set it with
     * `initialState.pivot` or `apiRef.current.pivot.setPivotModel(…)`. Client data only. While
     * pivoted, rows are summaries, so row actions, the detail panel, tree rows and row clicks
     * are off.
     */
    enablePivoting?: boolean;
    /** The pivot model changed (`null` = back to the normal table). */
    onPivotModelChange?: (pivot: PivotModel | null) => void;

    // ── Row expansion ─────────────────────────────────────────────────────
    enableRowExpansion?: boolean;
    /**
     * Where the expand/collapse arrow goes. `'column'` (default) — its own narrow column.
     * `'first-cell'` — at the start of the first data cell, so no column is spent on it
     * (rows that can't expand keep an empty slot so text stays aligned; tree depth
     * indents the arrow).
     */
    expandPlacement?: 'column' | 'first-cell';
    getRowCanExpand?: (row: Row<T>) => boolean;
    renderDetailPanel?: (row: Row<T>) => ReactNode;
    /**
     * Tree data: return a row's child rows. Enables hierarchical rows with an
     * expander that appears only on rows that have children, and depth indentation.
     * Mutually exclusive with `renderDetailPanel` (use one or the other).
     */
    getSubRows?: (originalRow: T, index: number) => T[] | undefined;
    /** @deprecated Renamed to `enableRowExpansion`. */
    enableExpanding?: boolean;
    /** @deprecated Renamed to `renderDetailPanel`. */
    renderSubComponent?: (row: Row<T>) => ReactNode;

    // ── List view ─────────────────────────────────────────────────────────
    /**
     * Render each row as a single full-width **list item** instead of a columnar
     * row — great for narrow/mobile layouts. The engine is unchanged (sorting,
     * filtering, pagination, selection, virtualization all still apply); only the
     * row rendering switches. Requires {@link renderListItem}. Controlled: pair
     * with {@link onListViewChange}, or omit and use {@link enableListView} for an
     * uncontrolled toolbar toggle.
     */
    listView?: boolean;
    /** Called when the built-in toolbar toggle switches modes (for controlled `listView`). */
    onListViewChange?: (listView: boolean) => void;
    /**
     * List view turns on while the grid is narrower than this (px), when `renderListItem` is
     * given. The user's own toggle wins once used; a controlled `listView` always wins.
     */
    listViewBelowWidth?: number;
    /** Called with the grid's own width (px) when it changes; measured on the grid, not the window. */
    onGridWidthChange?: (width: number) => void;
    // ── Saving the layout (the toolbar Layout control) ───────────────────────────
    /**
     * How the layout (column widths, order, pinning, hidden columns, density, grouping) is
     * kept. `'auto'` (default): every change is saved (browser storage with `stateKey`, or
     * `onLayoutSave`). `'manual'`: nothing is kept until the user presses Save in the Layout
     * control; until then the control shows "Unsaved changes". Sorting, filters, search and
     * the page persist as before in both modes (`persist.include`).
     */
    layoutSave?: 'auto' | 'manual';
    /**
     * The saved layout from your backend, as the baseline. `undefined` = not used / not loaded
     * yet; `null` = loaded, nothing saved. A new value (compared by value) is applied when the
     * user hasn't changed the layout since the last save, else it only becomes the baseline.
     */
    savedLayout?: Partial<DataTableLayout> | null;
    /**
     * Save the layout to your backend: called by Save (manual) or after each change, debounced
     * by `persist.debounceMs` (auto). While the promise is pending the control shows
     * "Saving…"; a rejection keeps the layout unsaved and shows the failure. One call at a time.
     */
    onLayoutSave?: (layout: DataTableLayout) => void | Promise<void>;
    /** The layout became different from / equal to the saved one. */
    onLayoutDirtyChange?: (dirty: boolean) => void;
    /**
     * Show the toolbar Layout control. Default: shown when the grid can save (`stateKey`,
     * `onLayoutSave` or `savedLayout`) and the toolbar is shown; `enableSavedViews` shows the
     * Views control instead. `true` also shows the toolbar for it.
     */
    enableLayoutControl?: boolean;

    /** Show a grid ⇄ list toggle in the toolbar. */
    enableListView?: boolean;
    /** Renders a row's content in list view. Owns the whole row (avatar, text, actions, …). */
    renderListItem?: (params: DataTableListItemParams<T>) => ReactNode;
    /** Fixed row height in px (overrides the density row height). Handy for list items. */
    rowHeight?: number;

    // ── Pagination ────────────────────────────────────────────────────────
    enablePagination?: boolean;
    paginationMode?: 'client' | 'server';
    onPaginationChange?: (pagination: PaginationState) => void;
    /** Page-size choices in the footer (default `[5, 10, 25, 50, 100]`); `[]` hides the selector. */
    rowsPerPageOptions?: number[];
    /** Below this grid width (px) the footer drops "Rows per page" (label and select) and keeps the range and arrows. */
    footerCompactBelowWidth?: number;
    /**
     * What that narrow footer drops: `'range'` (default) the "Rows per page" label and its select,
     * `'label'` only the words, so the page size can still be changed (the select keeps its
     * accessible name). Does nothing without `footerCompactBelowWidth`.
     */
    footerCompact?: 'range' | 'label';

    // ── Clipboard ─────────────────────────────────────────────────────────
    /** Show a "Copy" action in the bulk-actions bar (also available via `apiRef.clipboard`). */
    enableClipboardCopy?: boolean;
    /** Called after a successful clipboard copy with the number of rows copied. */
    onClipboardCopy?: (rowCount: number) => void;

    // ── Filtering ─────────────────────────────────────────────────────────
    enableGlobalFilter?: boolean;
    enableColumnFilter?: boolean;
    /**
     * Show a strip of active-filter chips under the toolbar: the APPLIED column-filter rules
     * (edit in place, remove, "Clear all") and any {@link externalFilters}. Default `false`.
     * Works without `enableColumnFilter` (then it shows the external filters only). The strip
     * is hidden while there is nothing to show.
     */
    enableFilterChips?: boolean;
    /**
     * The app's own filters, shown as outlined chips after the grid's (needs
     * {@link enableFilterChips}). "Clear all" calls each one's `onRemove`, after clearing the
     * grid's rules, in the same click.
     */
    externalFilters?: DataTableExternalFilter[];
    filterMode?: 'client' | 'server';
    onColumnFilterChange?: (state: ColumnFilterState, isApplied?: boolean) => void;
    onGlobalFilterChange?: (globalFilter: string) => void;
    /** @deprecated Use `onColumnFilterChange` (its second arg is `isApplied`). */
    onColumnFiltersChange?: (filterState: ColumnFilterState, isApplied?: boolean) => void;

    // ── Sorting ───────────────────────────────────────────────────────────
    enableSorting?: boolean;
    sortingMode?: 'client' | 'server';
    onSortingChange?: (sorting: SortingState) => void;

    // ── Appearance ────────────────────────────────────────────────────────
    /**
     * **Controlled** row density. When set, it overrides the density selector
     * every render (the selector becomes a no-op). Maps v1 `small`→`compact`,
     * `medium`→`standard`. For a starting density that the user can still change,
     * use {@link defaultDensity} (or `initialState.density`) instead.
     */
    density?: DataTableDensity;
    /**
     * **Uncontrolled** density; the density selector can still change it. When this value changes
     * later, the grid follows it until the user has picked another density.
     */
    defaultDensity?: DataTableDensity;
    hover?: boolean;
    striped?: boolean;
    /** Columns stretch to fill the width (and still respect min/max). */
    fitToScreen?: boolean;
    /** @deprecated Renamed to `density` (`small`→`compact`, `medium`→`standard`). */
    tableSize?: 'small' | 'medium';
    /** @deprecated Renamed to `hover`. */
    enableHover?: boolean;
    /** @deprecated Renamed to `striped`. */
    enableStripes?: boolean;
    /** Conditional class for a row. */
    getRowClassName?: (params: { row: Row<T>; index: number }) => string;
    /** Conditional class for a cell. */
    getCellClassName?: (params: { row: Row<T>; columnId: string; value: any }) => string;

    // ── Sticky / scroll / height ──────────────────────────────────────────
    //
    // Three height modes (like MUI X / AG Grid):
    //   • Auto (default) — grid grows to content, no inner scroll.
    //   • Capped (`maxHeight`) — body scrolls past the cap.
    //   • Fixed/fill (`height`) — grid is exactly `height`; body flexes & scrolls.
    // In any bounded mode the header pins to the top and the footer to the bottom
    // while the body scrolls between them.

    /** Pin the header to the top; on its own it bounds the body at `maxHeight` (default `480`). */
    stickyHeader?: boolean;
    /** Pin the footer (pagination) to the bottom; like `stickyHeader`, it bounds the body. */
    stickyFooter?: boolean;
    /** Cap the scroll viewport; beyond it the body scrolls. Active on its own. */
    maxHeight?: string | number;
    /** Fixed grid height (use `'100%'` to fill a flex/positioned parent); body scrolls to fill. */
    height?: string | number;
    /** Optional floor so a near-empty grid doesn't collapse. */
    minHeight?: string | number;
    /**
     * The grid reaches from where it starts to the bottom of the window, so the page does not
     * scroll and only the rows do (header, totals and footer stay in sight). Follows a window
     * resize and anything above the grid that changes height. Does nothing inside a box that
     * scrolls by itself (a tab, a side pane): there `height` / `maxHeight` apply, else the grid
     * grows with its rows. `true` or `{ minHeight, bottomOffset }`. Off by default.
     */
    fillHeight?: boolean | DataTableFillHeight;
    /**
     * A "Back to top" button in the footer once the rows are scrolled past `threshold` (default
     * one screen). It scrolls back to the first row (smoothly; at once if the user prefers reduced
     * motion) and moves focus there. Where the page or a pane scrolls the grid, the footer stays at
     * the bottom of what is in sight, so the button is reachable. Works when the grid
     * scrolls its own rows and when the page (or a pane) scrolls it. Off by default.
     * Also `apiRef.current.layout.scrollToTop()`.
     */
    backToTop?: boolean | DataTableBackToTop;
    /** @deprecated Renamed to `stickyHeader`. */
    enableStickyHeaderOrFooter?: boolean;

    // ── Virtualization ────────────────────────────────────────────────────
    enableVirtualization?: boolean;
    estimatedRowHeight?: number;
    /**
     * Under this many rows nothing is virtualized and every row is drawn plainly (the browser's
     * Find in page sees them all). Default `0`: `enableVirtualization` always applies.
     */
    virtualizationThreshold?: number;
    /** @deprecated Renamed to `estimatedRowHeight`. */
    estimateRowHeight?: number;

    // ── Toolbar ───────────────────────────────────────────────────────────
    /**
     * How the built-in toolbar controls render:
     *  - `'icon'` (default) — icon-only buttons with a tooltip (compact).
     *  - `'text'` — a labelled button (icon **+** text), clearer for new users.
     *  - `'auto'` — `'text'` while the grid is at least `toolbarTextMinWidth` wide, `'icon'` below.
     */
    toolbarVariant?: ToolbarVariant | 'auto';
    /** With `toolbarVariant="auto"`: the grid width (px) from which the controls show their labels. Default `950`. */
    toolbarTextMinWidth?: number;
    /**
     * Puts the built-in controls (Columns, Density, Export, Refresh, Reset, the list toggle) under
     * one More (⋮) menu, except those in `keep`; each item opens what its button opens. For a
     * narrow grid: `belowWidth` turns it on by the grid's own width. A control a slot replaces stays.
     */
    toolbarOverflow?: ToolbarOverflow;
    /**
     * Client mode: how long the quick search waits after the last key before it filters the
     * rows (ms, default `200`). Typing then filters once instead of once per key, which keeps
     * large local data responsive. `0` filters on every key (the 2.0 behaviour), and so
     * `onGlobalFilterChange` fires on every key again. Enter and the clear button apply at once.
     * Server mode ignores this: its fetch already waits 400 ms after the last key.
     */
    searchDebounceMs?: number;
    /**
     * The quick search: `'field'` (default) shows the input all the time; `'collapsed'` is a
     * search icon that expands into the field (the 2.0 look).
     */
    searchVariant?: SearchVariant;
    enableDensitySelector?: boolean;
    enableExport?: boolean;
    /**
     * Show the toolbar "Reset layout" button. It restores the column layout to its
     * initial state **without touching data** (no reload) — see {@link resetActions}
     * to configure exactly what it resets.
     */
    enableReset?: boolean;
    /**
     * What the "Reset layout" button restores. Defaults to column layout only:
     * `['columnOrder', 'columnPinning', 'columnSizing']`. Add `'columnVisibility'`,
     * `'rowPinning'`, `'filters'`, `'sorting'`, and/or `'pagination'` to widen it.
     */
    resetActions?: ResetLayoutAction[];
    /** Show the toolbar "Refresh data" button — re-fetches the data (calls `onFetchData` in server mode). */
    enableRefresh?: boolean;
    /** @deprecated Renamed to `enableDensitySelector`. */
    enableTableSizeControl?: boolean;

    // ── Loading / empty ───────────────────────────────────────────────────
    /** Rows are being read: skeleton rows (or `slots.loadingOverlay`) replace the body. */
    loading?: boolean;
    /**
     * While new rows are read, keep the old ones on screen, faded, with a thin moving line under the
     * headings, instead of skeletons, so nothing jumps. Follows `loading` and the grid's own
     * `onFetchData` reads. With no rows yet the skeletons show. Default `false`.
     */
    keepRowsWhileLoading?: boolean;
    noRowsMessage?: string | ReactNode;
    skeletonRows?: number;
    /** @deprecated Renamed to `noRowsMessage`. */
    emptyMessage?: string | ReactNode;

    // ── Customization ─────────────────────────────────────────────────────
    slots?: Partial<DataTableSlots>;
    slotProps?: PartialSlotProps;
    /** Imperative handle (data CRUD, selection, sorting, export, …). */
    apiRef?: RefObject<DataTableApi<T> | null>;
    /** Per-instance style overrides on the root. */
    sx?: Record<string, any>;
    className?: string;
    /** Accessible name of the grid (put on the `role="grid"` element). */
    'aria-label'?: string;
    /** Id of the element that names the grid, such as the heading above it. */
    'aria-labelledby'?: string;

    // ── Debug ─────────────────────────────────────────────────────────────
    logging?: boolean | DataTableLoggingOptions;
}

/** The figures of the summary row when the server adds them up (`serverTotals`). */
export interface DataTableServerTotals {
    /** Each column's figure by column id; a key with no value is a total still to come. */
    values: Record<string, ReactNode | undefined>;
    /** What the figures are, under the first data column, such as "Total of 29 invoices". */
    label?: ReactNode;
    /** The figures are being read: their cells are grey, the label stays. */
    loading?: boolean;
    /** The figures could not be read: this is shown in place of the label, and no figure. */
    error?: ReactNode;
}
