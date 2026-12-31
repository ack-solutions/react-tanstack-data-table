/**
 * useDataTable — the headless engine.
 *
 * Owns all table logic (data, sorting, filtering, pagination, selection, column
 * state, server fetch, export, the imperative API). No DOM — the render layer
 * consumes the result. Ported from v1 `use-data-table-engine.ts` with:
 *  - deprecated prop aliases resolved (enableColumnDragging→enableColumnReordering, …)
 *  - `console.log` debug noise replaced by the gated logger
 *  - real `getRowId` support (stable row identity across pages)
 *  - the obsolete MUI-`<table>` layout math removed (the div/grid layer sizes columns)
 */
import { useTable } from '@tanstack/react-table';
import type { RowPinningState, PaginationState } from '@tanstack/react-table';
import type { ColumnPinningState } from '../types/tanstack.types';
import { resolveScrollLayout, type ScrollLayout } from '../components/grid/scroll-layout';
import { useFillHeight, useGridWidth, useIsomorphicLayoutEffect } from './use-grid-measure';
import { useVirtualizer } from '@tanstack/react-virtual';
import { useTheme } from '@mui/material/styles';
import { useMemo, useReducer, useState, useRef, useCallback, useEffect, type RefObject } from 'react';

import type { DataTableProps } from '../types/data-table.types';
import type { DataTableApi, DataTableLayout, LayoutSaveStatus, ScrollToRowAlign } from '../types/api.types';
import type { ViewBody } from '../types/views.types';
import type { SavedView, SavedViewsFile } from '../types/views.types';
import type { TableState, TableFilters, DataFetchMeta, DataRefreshOptions } from '../types/state.types';
import type { ColumnFilterState } from '../types/filter.types';
import { DENSITY_PRESETS, type DataTableDensity } from '../theme/tokens';
import type { ExportPhase, ExportProgressPayload } from '../types/export.types';

import { gridFeatures, type RowOf, type TableOf } from './grid-features';
import { DEFAULT_SELECTION_COLUMN_ID, DEFAULT_EXPAND_COLUMN_ID, DEFAULT_ACTIONS_COLUMN_ID } from '../types/column.types';
import { resolveLocaleText } from '../locale/default-locale';
import type { DataTableLocaleText } from '../types/locale.types';
import {
    createExpandingColumn,
    createSelectionColumn,
    createActionsColumn,
    normalizeUserColumn,
    generateRowId,
    sanitizeRowPinning,
    createRowEditAction,
    withIdsDeep,
    useDebouncedFetch,
    createLogger,
    resolveStorage,
    readPersistedState,
    readPersistedViews,
    buildViewSnapshot,
    sameViewBody,
    columnTypesById,
    withFilterColumnTypes,
    pickLayout,
    LAYOUT_KEYS,
} from '../utils';
import { DEFAULT_INITIAL_STATE, uiReducer, type EngineAction, type EngineUIState } from './engine-state';
import { useEvent, useLatestRef } from './hook-utils';
import { useExportRunner } from './use-export-runner';
import { buildPivot, isPivotActive, PIVOT_ROW_ID } from '../utils/pivot';
import { usePersistenceWriter } from './use-persistence-writer';
import { useLayoutSave, type LayoutSaveController } from './use-layout-save';
import type { EngineApiContext } from './api/context';
import { installDataApi } from './api/data-api';
import { installLayoutApi } from './api/layout-api';
import { installQueryApi } from './api/query-api';
import { installColumnsApi } from './api/columns-api';
import { installSelectionApi } from './api/selection-api';
import { installExportApi } from './api/export-api';
import { installGroupingApi } from './api/grouping-api';

// Stable empty array so derived.topRows/bottomRows keep a constant identity when
// row pinning is off (avoids needless re-renders downstream).
const EMPTY_ROWS: never[] = [];
// Stable empty state for features that are off (a fresh [] each render would break memos).
const EMPTY_LIST: never[] = [];
// `fitHeadings` off (or nothing measured yet).
const NO_WIDTHS: Record<string, number> = {};

export interface UseDataTableResult<T extends Record<string, any> = any> {
    table: TableOf<T>;
    localeText: DataTableLocaleText;
    refs: {
        tableContainerRef: RefObject<HTMLDivElement | null>;
        apiRef: RefObject<DataTableApi<T> | null>;
        exportControllerRef: RefObject<AbortController | null>;
    };
    derived: {
        isServerMode: boolean;
        isServerPagination: boolean;
        isServerFiltering: boolean;
        isServerSorting: boolean;
        tableData: T[];
        tableTotalRow: number;
        /** `tableTotalRow` is the real total (`false`: server pages with no total given). */
        totalKnown: boolean;
        tableLoading: boolean;
        /** The last `onFetchData` failure, or `null` (cleared by the next successful load). */
        fetchError: unknown;
        rows: RowOf<T>[];
        /** Pinned-row bands (empty unless row pinning is active in client mode). */
        topRows: RowOf<T>[];
        bottomRows: RowOf<T>[];
        visibleLeafColumns: TableOf<T>['getVisibleLeafColumns'];
        fitToScreen: boolean;
        density: DataTableDensity;
        isTree: boolean;
        /** Pivoting is on (enabled, client data, and a pivot model is set). */
        pivotActive: boolean;
        /** Row grouping is on (enabled + client data). */
        rowGroupingActive: boolean;
        isExporting: boolean;
        exportPhase: ExportPhase | null;
        exportProgress: ExportProgressPayload;
        isSomeRowsSelected: boolean;
        selectedRowCount: number;
        savedViews: SavedView[];
        activeViewId: string | null;
        viewsDirty: boolean;
        /** The height model: root styles, and whether the rows scroll inside the grid (`bounded`). */
        scrollLayout: ScrollLayout;
        /** `'rows'`: the virtualizer draws the rows in sight; `'paint'`: every row is drawn, painting skipped out of sight; `'off'`. */
        virtualization: 'rows' | 'paint' | 'off';
        /** The grid's own width (px) while something follows it (`minGridWidth`, the width props), else `null`. */
        gridWidth: number | null;
        /** The Layout control (one saved layout): mode, dirty flag, what changed, save status. */
        layout: {
            /** The grid can save a layout (`stateKey`, `onLayoutSave` or `savedLayout`). */
            enabled: boolean;
            mode: 'auto' | 'manual';
            dirty: boolean;
            changedKeys: (keyof DataTableLayout)[];
            atOriginal: boolean;
            status: LayoutSaveStatus;
            error: unknown;
            /** Save is off (pivot mode). */
            saveBlocked: boolean;
        };
    };
    /**
     * Ephemeral cross-component UI signals (NOT persisted — kept out of the reducer so
     * they never leak into saved views / persistence). The header ⋮ column menu writes
     * these via `api`; the toolbar filter/columns controls subscribe and open their panel.
     */
    signals: {
        /** Open the toolbar filter panel pre-targeting a column (bumped nonce re-triggers the same column). */
        filterPanelRequest: { columnId: string; nonce: number } | null;
        /** Open the toolbar "Columns" panel (each bump re-opens). */
        columnsPanelSignal: number;
    };
    state: EngineUIState;
    actions: {
        fetchData: (overrides?: Partial<TableState>, options?: { delay?: number; meta?: DataFetchMeta }) => Promise<any>;
        handleColumnFilterChangeHandler: (updater: any, isApply?: boolean) => void;
        handleColumnReorder: (draggedColumnId: string, targetColumnId: string) => void;
        resetAllAndReload: () => void;
        triggerRefresh: (options?: boolean | DataRefreshOptions, fallbackReason?: string) => Promise<void>;
        setDensity: (density: DataTableDensity) => void;
        /** `fitHeadings`: the width each heading needs, by column id. */
        setHeadingWidths: (widths: Record<string, number>) => void;
        handleCancelExport: () => void;
        renderRowModel: { rowVirtualizer: ReturnType<typeof useVirtualizer<HTMLDivElement, Element>> };
    };
    api: DataTableApi<T>;
}

export function useDataTable<T extends Record<string, any>>(props: DataTableProps<T>): UseDataTableResult<T> {
    const {
        initialState,
        stateKey,
        persist,
        layoutSave = 'auto',
        savedLayout,
        onLayoutSave,
        onLayoutDirtyChange,
        columns,
        data = [],
        idKey = 'id' as keyof T,
        getRowId: getRowIdProp,

        dataMode = 'client',
        initialLoadData = true,
        onFetchData,
        onFetchStateChange,
        onDataStateChange,

        enableRowSelection = false,
        enableMultiRowSelection = true,
        selectOnRowClick,
        selectMode = 'page',
        isRowSelectable,
        onSelectionChange,
        enableBulkActions = false,

        enableColumnResizing = false,
        columnResizeMode = 'onChange',
        onColumnSizingChange,

        enableColumnPinning = false,
        onColumnPinningChange,
        enableRowPinning = false,
        onRowPinningChange,
        enableSavedViews = false,
        views: controlledViews,
        onViewsChange,
        activeViewId: controlledActiveViewId,
        onActiveViewChange,

        onColumnVisibilityChange,
        enableColumnVisibility = true,

        getRowCanExpand,

        enablePagination = false,
        paginationMode = 'client',

        enableGlobalFilter = true,

        enableColumnFilter = false,
        filterMode = 'client',

        enableSorting = true,
        sortingMode = 'client',
        onSortingChange,

        exportFilename = 'export',
        exportConcurrency = 'cancelAndRestart',
        exportChunkSize = 1000,
        exportStrictTotalCheck = false,
        exportSanitizeCSV = true,
        exportMode = 'client',
        exportSink = 'auto',
        exportInterPageDelayMs = 0,
        exportFetchConcurrency = 1,
        exportMaxClientRows,
        exportTruncateXlsx = false,
        exportExcelWriter,
        exportPollIntervalMs = 2000,
        exportRenameDownload = false,
        exportProgressEvery = 2000,
        onExportProgress,
        onExportComplete,
        onExportError,
        onServerExport,
        onExportStream,
        onExportPoll,
        onExportCancel,
        onExportStateChange,

        fitToScreen = true,
        enableVirtualization = false,

        loading = false,

        onPaginationChange,
        onGlobalFilterChange,

        slots = {},
        slotProps = {},

        logging,
    } = props;

    // --- resolve deprecated aliases (v1 names still accepted)
    const rowCount = props.rowCount ?? props.totalRow ?? 0;
    const enableColumnReordering = props.enableColumnReordering ?? props.enableColumnDragging ?? false;
    const onColumnOrderChange = props.onColumnOrderChange ?? props.onColumnDragEnd;
    const enableExpanding = props.enableRowExpansion ?? props.enableExpanding ?? false;
    // Tree data: `getSubRows` turns on the same expansion machinery (expanded model +
    // expander column), but the expander shows only on rows that actually have children.
    const getSubRows = props.getSubRows;
    const hasTree = !!getSubRows;
    const expandEnabled = enableExpanding || hasTree;
    const onColumnFilterChange = props.onColumnFilterChange ?? props.onColumnFiltersChange;
    // Density is controlled when `density` (or the deprecated `tableSize`) is passed;
    // otherwise it's uncontrolled (driven by the toolbar's density selector → ui.density).
    const controlledDensity: DataTableDensity | undefined =
        props.density ?? (props.tableSize === 'small' ? 'compact' : props.tableSize === 'medium' ? 'standard' : undefined);

    // Row actions: keep the latest callback in a ref so an inline `getRowActions`
    // doesn't change column identity every render; `hasRowActions` (a stable bool)
    // gates the column + its right-pin.
    const getRowActionsRef = useRef(props.getRowActions);
    getRowActionsRef.current = props.getRowActions;
    const hasRowActions = !!props.getRowActions;
    const rowActionsDisplay = props.rowActionsDisplay;
    // Whole-row edit mode forces an actions column (to host Edit/Save/Cancel) and
    // wraps getRowActions so those actions show even with zero consumer wiring.
    const editRowMode = props.editMode === 'row';
    const actionsColumnEnabled = hasRowActions || editRowMode;

    // Merge the consumer's localeText over the English defaults (once).
    const localeText = useMemo(() => resolveLocaleText(props.localeText), [props.localeText]);

    const theme = useTheme();
    const log = useMemo(() => createLogger('engine', logging), [logging]);

    const isServerMode = dataMode === 'server';
    const isServerPagination = paginationMode === 'server' || isServerMode;
    const isServerFiltering = filterMode === 'server' || isServerMode;
    const isServerSorting = sortingMode === 'server' || isServerMode;
    // Row pinning is client-data-mode only: under manualPagination TanStack's
    // getRow(id, true) searches only the loaded page and throws for off-page pinned
    // ids. Hard-gate so server-mode grids simply ignore it.
    const rowPinningActive = enableRowPinning && !isServerPagination;
    // Row grouping is client-data only: a server page holds one page of rows, so groups (and
    // their subtotals) would be page-local and wrong.
    const rowGroupingActive = !!props.enableRowGrouping && !isServerMode && !isServerPagination;
    // Expanded state + model: the expander / detail panel / tree, and group rows.
    const expansionModelEnabled = expandEnabled || rowGroupingActive;

    // Persistence: read the saved snapshot once on mount (storage is synchronous),
    // then seed the engine from it on top of the caller's `initialState`.
    const persistStorage = useMemo(() => resolveStorage(persist), [persist]);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once on mount
    const persistedInitial = useMemo(() => readPersistedState(persistStorage, stateKey), []);

    // Saved views: controlled when `views` is supplied; else a built-in store seeded
    // once from `dt:<stateKey>:views` (in-memory when there's no stateKey).
    const viewsControlled = controlledViews !== undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- read once on mount
    const seededViews = useMemo<SavedViewsFile>(() => readPersistedViews(persistStorage, stateKey), []);
    const [viewsFile, setViewsFile] = useState<SavedViewsFile>(seededViews);
    const savedViews = viewsControlled ? controlledViews! : viewsFile.views;
    const activeViewId = viewsControlled ? (controlledActiveViewId ?? null) : viewsFile.activeViewId;

    // Two different "initial" states:
    //  - `initialStateConfig` (the FACTORY state): defaults + the caller's `initialState`.
    //    Every reset (api.layout.reset / resetLayout / resetAll, resetSorting, …) returns
    //    to this — never to the saved snapshot, or "Reset" would do nothing after a reload.
    //  - `seedState`: the factory state with the saved snapshot on top. It only seeds the
    //    reducer's first state (where the user left off).
    const initialStateConfig = useMemo(
        () => ({ ...DEFAULT_INITIAL_STATE, ...initialState }),
        [initialState],
    );
    const seedState = useMemo(() => ({ ...initialStateConfig, ...persistedInitial }), [initialStateConfig, persistedInitial]);

    // Uncontrolled density: `defaultDensity` / `initialState.density` are the factory value;
    // a saved snapshot seeds the first state. The controlled `density` prop wins at render.
    const initialDensity: DataTableDensity = controlledDensity ?? props.defaultDensity ?? initialStateConfig.density ?? 'standard';
    const seedDensity: DataTableDensity = controlledDensity ?? persistedInitial.density ?? initialDensity;

    // Default-pin the special columns (selection, expander) to the LEFT so the
    // checkbox/expander stay visible while scrolling. This merges with — rather
    // than replaces — any `initialState.columnPinning` the caller supplies, so
    // pinning e.g. an actions column right doesn't drop the select/expand pin.
    // The caller can still override by pinning a special column themselves.
    // Factory pinning from `initialState` (what resets return to) and the seed pinning
    // (a saved snapshot, when there is one). Both get the special columns auto-pinned.
    const withSpecialPins = useCallback((provided: ColumnPinningState | undefined): ColumnPinningState => {
        if (!enableColumnPinning) return provided ?? DEFAULT_INITIAL_STATE.columnPinning;
        const left = [...(provided?.left ?? [])];
        const right = [...(provided?.right ?? [])];
        const pinned = new Set([...left, ...right]);
        const autoLeft: string[] = [];
        if (enableRowSelection && !pinned.has(DEFAULT_SELECTION_COLUMN_ID)) autoLeft.push(DEFAULT_SELECTION_COLUMN_ID);
        if (expandEnabled && !pinned.has(DEFAULT_EXPAND_COLUMN_ID)) autoLeft.push(DEFAULT_EXPAND_COLUMN_ID);
        const autoRight: string[] = [];
        if (actionsColumnEnabled && !pinned.has(DEFAULT_ACTIONS_COLUMN_ID)) autoRight.push(DEFAULT_ACTIONS_COLUMN_ID);
        return { left: [...autoLeft, ...left], right: [...right, ...autoRight] };
    }, [enableColumnPinning, enableRowSelection, expandEnabled, actionsColumnEnabled]);
    const initialColumnPinning = useMemo(() => withSpecialPins(initialState?.columnPinning), [initialState, withSpecialPins]);
    const seedColumnPinning = useMemo(
        () => (persistedInitial.columnPinning ? withSpecialPins(persistedInitial.columnPinning) : initialColumnPinning),
        [persistedInitial, withSpecialPins, initialColumnPinning],
    );

    // Row pinning has no special-column analog — just the caller's seed (persisted seeds the first state).
    const initialRowPinning = useMemo<RowPinningState>(
        () => initialState?.rowPinning ?? DEFAULT_INITIAL_STATE.rowPinning,
        [initialState],
    );
    const seedRowPinning = persistedInitial.rowPinning ?? initialRowPinning;

    const initialUIState: EngineUIState = useMemo(
        () => ({
            sorting: seedState.sorting ?? DEFAULT_INITIAL_STATE.sorting,
            pagination: seedState.pagination ?? DEFAULT_INITIAL_STATE.pagination,
            globalFilter: seedState.globalFilter ?? DEFAULT_INITIAL_STATE.globalFilter,
            selectionState: seedState.selectionState ?? DEFAULT_INITIAL_STATE.selectionState,
            columnFilter: seedState.columnFilter ?? DEFAULT_INITIAL_STATE.columnFilter,
            expanded: seedState.expanded ?? {},
            density: seedDensity,
            columnOrder: seedState.columnOrder ?? DEFAULT_INITIAL_STATE.columnOrder,
            columnPinning: seedColumnPinning,
            rowPinning: seedRowPinning,
            grouping: seedState.grouping ?? DEFAULT_INITIAL_STATE.grouping,
            pivot: seedState.pivot ?? null,
            columnVisibility: seedState.columnVisibility ?? DEFAULT_INITIAL_STATE.columnVisibility,
            columnSizing: seedState.columnSizing ?? DEFAULT_INITIAL_STATE.columnSizing,
        }),
        [seedState, seedDensity, seedColumnPinning, seedRowPinning],
    );

    // Filter rules carry their column's `type` (#40). Filled in here, on the way into the state, so
    // it covers every source: the panel, `apiRef`, `initialState`, a stored state, a saved view.
    const filterTypes = useMemo(() => columnTypesById<T>(columns as any), [columns]);
    const filterTypesRef = useRef(filterTypes);
    filterTypesRef.current = filterTypes;
    const [ui, rawDispatch] = useReducer(uiReducer, initialUIState, (s) => ({ ...s, columnFilter: withFilterColumnTypes(s.columnFilter, filterTypes) }));
    const dispatch = useCallback((action: EngineAction) => {
        if (action.type === 'SET_COLUMN_FILTER' || action.type === 'SET_COLUMN_FILTER_RESET_PAGE') {
            rawDispatch({ ...action, payload: withFilterColumnTypes(action.payload, filterTypesRef.current) });
        } else if (action.type === 'RESET_ALL' && action.payload.columnFilter) {
            rawDispatch({ ...action, payload: { ...action.payload, columnFilter: withFilterColumnTypes(action.payload.columnFilter, filterTypesRef.current) } });
        } else {
            rawDispatch(action);
        }
    }, []);

    // A changed `defaultDensity` is followed until the user picks another density (#39). "Picked"
    // means "differs from the default", the same rule that decides whether a density is saved.
    const densityFollow = useRef({ factory: initialDensity, density: ui.density, picked: seedDensity !== initialDensity });
    useIsomorphicLayoutEffect(() => {
        const seen = densityFollow.current;
        if (ui.density !== seen.density) {
            seen.density = ui.density;
            seen.picked = ui.density !== seen.factory;
        }
        if (initialDensity === seen.factory) return;
        seen.factory = initialDensity;
        if (seen.picked || controlledDensity !== undefined) return;
        seen.density = initialDensity;
        dispatch({ type: 'SET_DENSITY', payload: initialDensity });
    }, [initialDensity, ui.density, controlledDensity, dispatch]);

    const [serverData, setServerData] = useState<T[] | null>(null);
    const [serverTotal, setServerTotal] = useState<number>(0);
    // Last load failure (cleared by the next successful load). Drives the error overlay.
    const [fetchError, setFetchError] = useState<unknown>(null);


    // Ephemeral cross-component panel-open signals (see UseDataTableResult.signals). NOT in
    // the reducer so they never leak into saved views / persistence. A monotonic nonce lets
    // re-opening the SAME column re-fire the subscriber effect.
    const [filterPanelRequest, setFilterPanelRequest] = useState<{ columnId: string; nonce: number } | null>(null);
    const [columnsPanelSignal, setColumnsPanelSignal] = useState(0);
    const panelNonceRef = useRef(0);

    const tableContainerRef = useRef<HTMLDivElement>(null);
    const roomHiddenRef = useRef<string[]>([]);
    const apiRef = useRef<DataTableApi<T> | null>(null);
    const layoutControllerRef = useRef<LayoutSaveController | null>(null);
    const lastSentRef = useRef<string>('');

    const uiRef = useLatestRef(ui);
    const dataRef = useLatestRef(data);
    const serverDataRef = useLatestRef(serverData);
    const nextFetchDelayRef = useRef<number>(0);

    const onFetchDataRef = useLatestRef(onFetchData);
    const onFetchStateChangeRef = useLatestRef(onFetchStateChange);
    const onFetchErrorRef = useLatestRef(props.onFetchError);
    const onRefreshDataRef = useLatestRef(props.onRefreshData);
    const onDataStateChangeRef = useLatestRef(onDataStateChange);
    const onSortingChangeRef = useLatestRef(onSortingChange);
    const onPaginationChangeRef = useLatestRef(onPaginationChange);
    const onGlobalFilterChangeRef = useLatestRef(onGlobalFilterChange);
    const onColumnFilterChangeRef = useLatestRef(onColumnFilterChange);
    const onColumnOrderChangeRef = useLatestRef(onColumnOrderChange);
    const onColumnPinningChangeRef = useLatestRef(onColumnPinningChange);
    const onRowPinningChangeRef = useLatestRef(onRowPinningChange);
    const onRowGroupingChangeRef = useLatestRef(props.onRowGroupingChange);
    const onPivotModelChangeRef = useLatestRef(props.onPivotModelChange);
    const rowPinningActiveRef = useLatestRef(rowPinningActive);
    const onViewsChangeRef = useLatestRef(onViewsChange);
    const onActiveViewChangeRef = useLatestRef(onActiveViewChange);
    const savedViewsRef = useLatestRef(savedViews);
    const activeViewIdRef = useLatestRef(activeViewId);
    const viewsControlledRef = useLatestRef(viewsControlled);
    const onColumnVisibilityChangeRef = useLatestRef(onColumnVisibilityChange);
    const onColumnSizingChangeRef = useLatestRef(onColumnSizingChange);
    const onSelectionChangeRef = useLatestRef(onSelectionChange);
    const onExportProgressRef = useLatestRef(onExportProgress);
    const onExportCompleteRef = useLatestRef(onExportComplete);
    const onExportErrorRef = useLatestRef(onExportError);
    const onExportCancelRef = useLatestRef(onExportCancel);
    const onExportStateChangeRef = useLatestRef(onExportStateChange);
    const onServerExportRef = useLatestRef(onServerExport);
    const onExportStreamRef = useLatestRef(onExportStream);
    const onExportPollRef = useLatestRef(onExportPoll);
    const onClipboardCopyRef = useLatestRef(props.onClipboardCopy);

    const fetchHandler = useEvent((filters: any, opts: any) => onFetchDataRef.current?.(filters, opts));
    const { debouncedFetch, isLoading: fetchLoading } = useDebouncedFetch<T>(fetchHandler);

    // Client data: `api.data.*` writes (and inline-edit saves) keep a local copy in `serverData`.
    // A NEW `data` prop must replace that copy — it used to be ignored forever after the first
    // edit, so a refetched list never showed. Compared row by row, not by array identity, so an
    // app that rebuilds the array each render (`data={rows.filter(…)}`) keeps its local edits.
    const lastDataRef = useRef(data);
    useEffect(() => {
        const prev = lastDataRef.current;
        lastDataRef.current = data;
        if (onFetchData || prev === data) return;
        const changed = prev.length !== data.length || data.some((row, i) => row !== prev[i]);
        if (changed) setServerData(null);
    }, [data, onFetchData]);

    const sourceData = useMemo(() => (serverData !== null ? serverData : data), [serverData, data]);
    // Pivoting (client data): the grid shows a summary table built from the rows. Its rows are
    // summaries, not the app's records, so per-record features (row actions, detail panel, tree
    // sub-rows, row clicks) are off while pivoted.
    const pivotActive = !!props.enablePivoting && !isServerMode && !isServerPagination && isPivotActive(ui.pivot);
    const pivotResult = useMemo(
        () => (pivotActive ? buildPivot<T>(sourceData, columns, ui.pivot!) : null),
        [pivotActive, sourceData, columns, ui.pivot],
    );
    const tableData = (pivotResult ? pivotResult.data : sourceData) as T[];
    const tableTotalRow = useMemo(
        () => (serverData !== null ? serverTotal : rowCount || data.length),
        [serverData, serverTotal, rowCount, data],
    );
    const tableLoading = useMemo(
        () => (onFetchData ? loading || fetchLoading : loading),
        [onFetchData, loading, fetchLoading],
    );

    const getRowId = useCallback(
        // TanStack passes the parent row for sub-rows; namespace the positional
        // fallback under it so tree children don't collide on `row-<index>`.
        (row: T, index: number, parent?: { id: string }) =>
            (row as any)?.[PIVOT_ROW_ID] !== undefined
                ? (row as any)[PIVOT_ROW_ID]
                : getRowIdProp ? getRowIdProp(row, index) : generateRowId(row, index, idKey, parent?.id),
        [getRowIdProp, idKey],
    );

    // Feed the table only pinned ids that exist in the current data — TanStack's
    // getRow(id, true) throws for an unknown id, so a stale initialState/persisted pin
    // or a deleted/swapped row would otherwise hard-crash the render. (Top-level ids;
    // row pinning is top-level + client-mode only.)
    const sanitizedRowPinning = useMemo<RowPinningState>(() => {
        if (!rowPinningActive) return ui.rowPinning;
        const top = ui.rowPinning.top ?? [];
        const bottom = ui.rowPinning.bottom ?? [];
        // TanStack v9 needs both sides (v8 tolerated a missing one).
        if (!top.length && !bottom.length) return { top, bottom };
        const validIds = new Set<string>(tableData.map((row, i) => getRowId(row, i)));
        const clean = sanitizeRowPinning(ui.rowPinning, validIds);
        return { top: clean.top ?? [], bottom: clean.bottom ?? [] };
    }, [rowPinningActive, ui.rowPinning, tableData, getRowId]);

    const enhancedColumns = useMemo(() => {
        // Normalize user columns first (valueGetter → accessorFn, default type/format cells).
        let cols = (pivotResult ? pivotResult.columns : columns).map((c) => normalizeUserColumn<T>(c));
        // `expandPlacement="first-cell"` draws the arrow inside the first data cell instead.
        if (expandEnabled && !pivotActive && props.expandPlacement !== 'first-cell') {
            cols = [
                createExpandingColumn<T>({
                    ...(slotProps?.expandColumn && typeof slotProps.expandColumn === 'object' ? slotProps.expandColumn : {}),
                    expandIcon: slots?.expandIcon,
                    collapseIcon: slots?.collapseIcon,
                    expandLabel: localeText.expandRow,
                    collapseLabel: localeText.collapseRow,
                }),
                ...cols,
            ];
        }
        if (enableRowSelection) {
            cols = [
                createSelectionColumn<T>({
                    // With `selectOnRowClick` the row click IS the selection gesture, so the
                    // checkbox cell stays part of it; otherwise it ignores row clicks.
                    disableRowClick: !selectOnRowClick,
                    ...(slotProps?.selectionColumn && typeof slotProps.selectionColumn === 'object'
                        ? slotProps.selectionColumn
                        : {}),
                    multiSelect: enableMultiRowSelection,
                    selectRowLabel: localeText.selectRow,
                    selectAllLabel: localeText.selectAllRows,
                    selectGroupLabel: localeText.selectGroup,
                }),
                ...cols,
            ];
        }
        if (actionsColumnEnabled && !pivotActive) {
            cols = [
                ...cols,
                createActionsColumn<T>({
                    ...(slotProps?.actionsColumn && typeof slotProps.actionsColumn === 'object' ? slotProps.actionsColumn : {}),
                    // In row-edit mode prepend Edit/Save/Cancel (lazy api) to any consumer actions.
                    getRowActions: editRowMode
                        ? (row: any) => [...createRowEditAction(apiRef, row, localeText), ...(getRowActionsRef.current?.(row) ?? [])]
                        : (row: any) => getRowActionsRef.current!(row),
                    display: rowActionsDisplay,
                    moreIcon: slots?.moreActionsIcon,
                }),
            ];
        }
        return withIdsDeep(cols);
        // eslint-disable-next-line react-hooks/exhaustive-deps
        // Depend on the two strings the columns actually consume — not the whole
        // localeText object, which is a fresh reference each render for inline
        // partial overrides and would otherwise rebuild every column.
    }, [columns, pivotResult, pivotActive, expandEnabled, props.expandPlacement, enableRowSelection, enableMultiRowSelection, selectOnRowClick, hasRowActions, actionsColumnEnabled, editRowMode, rowActionsDisplay, slotProps?.expandColumn, slotProps?.selectionColumn, slotProps?.actionsColumn, slots?.expandIcon, slots?.collapseIcon, slots?.moreActionsIcon, localeText.expandRow, localeText.collapseRow, localeText.selectRow, localeText.selectAllRows, localeText.selectGroup, localeText.editRow, localeText.editSave, localeText.editCancel]);

    const fetchData = useEvent(
        async (overrides: Partial<TableState> = {}, options?: { delay?: number; meta?: DataFetchMeta }) => {
            const s = uiRef.current;
            const filters: Partial<TableFilters> = {
                globalFilter: s.globalFilter,
                pagination: s.pagination,
                columnFilter: s.columnFilter,
                sorting: s.sorting,
                ...overrides,
            };
            onFetchStateChangeRef.current?.(filters, options?.meta);
            const handler = onFetchDataRef.current;
            if (!handler) return;
            const delay = options?.delay ?? 0;
            let result: Awaited<ReturnType<typeof debouncedFetch>>;
            try {
                result = await debouncedFetch(filters, { debounceDelay: delay, meta: options?.meta });
            } catch (error) {
                // Every caller fires this without awaiting it, so a rejection used to escape as an
                // unhandled promise rejection with no feedback. Keep the rows already shown, record
                // the error for the overlay, and tell the app.
                setFetchError(error ?? new Error('Failed to load data'));
                onFetchErrorRef.current?.(error, options?.meta);
                log.warn('onFetchData rejected', error);
                return null;
            }
            if (result && Array.isArray(result.data) && result.total !== undefined) {
                setServerData(result.data);
                setServerTotal(result.total);
                setFetchError(null);
            }
            return result;
        },
    );

    // Under row grouping, the grouped columns come first, after the built-in left columns
    // (checkbox, expander). TanStack's own 'reorder' mode would put them before the checkbox.
    const groupingColumnOrder = useMemo(() => {
        if (!rowGroupingActive || !ui.grouping.length) return null;
        const leading: string[] = [];
        for (const c of enhancedColumns as any[]) {
            if (c.id === DEFAULT_SELECTION_COLUMN_ID || c.id === DEFAULT_EXPAND_COLUMN_ID) leading.push(c.id);
            else break;
        }
        const placed = new Set([...leading, ...ui.grouping]);
        const rest = (enableColumnReordering ? ui.columnOrder : []).filter((id) => !placed.has(id));
        return [...leading, ...ui.grouping, ...rest];
    }, [rowGroupingActive, ui.grouping, ui.columnOrder, enableColumnReordering, enhancedColumns]);

    // A column with `minGridWidth` steps aside while the grid's own box is narrower, and comes
    // back when it is wide enough. Only the table sees it hidden: the saved visibility (and so
    // persistence, views and Reset) never holds it.
    const roomColumns = useMemo(() => {
        const found: { id: string; min: number }[] = [];
        const walk = (cols: any[]) => cols.forEach((col) => {
            if (Array.isArray(col?.columns)) walk(col.columns);
            const id = col?.id ?? (typeof col?.accessorKey === 'string' ? col.accessorKey : undefined);
            if (id && typeof col?.minGridWidth === 'number') found.push({ id, min: col.minGridWidth });
        });
        walk(enhancedColumns as any[]);
        return found;
    }, [enhancedColumns]);
    // One measurement of the grid's own box for everything that follows its width.
    const wantGridWidth = roomColumns.length > 0 || props.toolbarVariant === 'auto' || props.listViewBelowWidth != null
        || props.footerCompactBelowWidth != null || props.toolbarOverflow?.belowWidth != null || !!props.onGridWidthChange;
    const gridWidth = useGridWidth(tableContainerRef, wantGridWidth);
    const onGridWidthChangeRef = useLatestRef(props.onGridWidthChange);
    useEffect(() => {
        if (gridWidth != null) onGridWidthChangeRef.current?.(gridWidth);
    }, [gridWidth, onGridWidthChangeRef]);
    const roomHidden = useMemo(
        () => (gridWidth == null ? [] : roomColumns.filter((c) => gridWidth < c.min).map((c) => c.id)),
        [gridWidth, roomColumns],
    );
    roomHiddenRef.current = roomHidden;
    // Hidden for room and nothing else: exports and Copy still include these.
    const roomOnlyHidden = useMemo(() => roomHidden.filter((id) => ui.columnVisibility[id] !== false), [roomHidden, ui.columnVisibility]);
    const shownColumnVisibility = useMemo(
        () => (roomHidden.length ? { ...ui.columnVisibility, ...Object.fromEntries(roomHidden.map((id) => [id, false])) } : ui.columnVisibility),
        [roomHidden, ui.columnVisibility],
    );

    // TanStack v9 pins columns to logical `start` / `end`; the grid's state and API keep 1.x's
    // `left` / `right` and map here (memoised: a fresh object would recompute every header).
    const tanstackColumnPinning = useMemo(
        () => ({ start: ui.columnPinning.left ?? [], end: ui.columnPinning.right ?? [] }),
        [ui.columnPinning],
    );

    // `fitHeadings`: GridView measures each heading; its width becomes the column's floor. It goes
    // in as `minSize`, so drawing, resizing and Autosize all respect it and nothing is saved.
    const [headingWidths, setHeadingWidths] = useState<Record<string, number>>(NO_WIDTHS);
    const fittedColumns = useMemo(() => {
        if (headingWidths === NO_WIDTHS) return enhancedColumns;
        const walk = (cols: any[]): any[] => cols.map((c) => {
            if (Array.isArray(c.columns)) return { ...c, columns: walk(c.columns) };
            const width = headingWidths[c.id];
            return width > (c.minSize ?? 0) ? { ...c, minSize: width } : c;
        });
        return walk(enhancedColumns as any[]) as typeof enhancedColumns;
    }, [enhancedColumns, headingWidths]);

    // TanStack v9: the features (and their row models) are fixed when the table is created —
    // see core/grid-features.ts. What v8 did by passing or omitting `get*RowModel` options,
    // the options and the controlled state below do.
    const table = useTable<typeof gridFeatures, T>({
        features: gridFeatures,
        data: tableData,
        columns: fittedColumns,
        // initialState.columnPinning is left/right (1.x shape); TanStack v9 takes start/end.
        initialState: {
            ...(initialStateConfig as any),
            columnPinning: {
                start: (initialStateConfig as any).columnPinning?.left ?? [],
                end: (initialStateConfig as any).columnPinning?.right ?? [],
            },
        },
        state: {
            // A feature that is off has no state (v8 registered no row model for it, so an
            // initialState.sorting / grouping was ignored).
            sorting: enableSorting ? ui.sorting : EMPTY_LIST,
            ...(enablePagination ? { pagination: ui.pagination } : {}),
            ...(enableGlobalFilter ? { globalFilter: ui.globalFilter } : {}),
            // TanStack's expanded state is `true | Record<id, boolean>`; a stored `false` means none.
            ...(expansionModelEnabled ? { expanded: ui.expanded === false ? {} : ui.expanded } : {}),
            grouping: rowGroupingActive ? ui.grouping : EMPTY_LIST,
            ...(groupingColumnOrder ? { columnOrder: groupingColumnOrder } : enableColumnReordering ? { columnOrder: ui.columnOrder } : {}),
            ...(enableColumnPinning ? { columnPinning: tanstackColumnPinning } : {}),
            ...(rowPinningActive ? { rowPinning: sanitizedRowPinning } : {}),
            ...(enableColumnVisibility ? { columnVisibility: shownColumnVisibility } : {}),
            ...(enableColumnResizing ? { columnSizing: ui.columnSizing } : {}),
            ...(enableColumnFilter ? { columnFilter: ui.columnFilter } : {}),
            ...(enableRowSelection ? { selectionState: ui.selectionState } : {}),
        },

        selectMode,
        enableAdvanceSelection: !!enableRowSelection,
        isRowSelectable: isRowSelectable as any,

        ...(enableRowSelection
            ? {
                  onSelectionStateChange: (updaterOrValue: any) => {
                      dispatch({
                          type: 'SET_SELECTION',
                          payload:
                              typeof updaterOrValue === 'function'
                                  ? updaterOrValue(uiRef.current.selectionState)
                                  : updaterOrValue,
                      });
                  },
              }
            : {}),

        enableAdvanceColumnFilter: enableColumnFilter,
        onColumnFilterChange: (updater: any) => {
            const next = typeof updater === 'function' ? updater(uiRef.current.columnFilter) : updater;
            dispatch({ type: 'SET_COLUMN_FILTER', payload: next });
        },
        onColumnFilterApply: (state: ColumnFilterState) => {
            dispatch({ type: 'SET_COLUMN_FILTER_RESET_PAGE', payload: state });
        },

        ...(enableSorting
            ? {
                  onSortingChange: (updaterOrValue: any) => {
                      const prev = uiRef.current.sorting;
                      const next = typeof updaterOrValue === 'function' ? updaterOrValue(prev) : updaterOrValue;
                      const cleaned = (next || []).filter((s: any) => s?.id);
                      onSortingChangeRef.current?.(cleaned);
                      dispatch({ type: 'SET_SORTING_RESET_PAGE', payload: cleaned });
                  },
              }
            : {}),

        ...(enablePagination
            ? {
                  onPaginationChange: (updater: any) => {
                      const prev = uiRef.current.pagination;
                      const next = typeof updater === 'function' ? updater(prev) : updater;
                      onPaginationChangeRef.current?.(next);
                      dispatch({ type: 'SET_PAGINATION', payload: next });
                  },
              }
            : {}),

        ...(enableGlobalFilter
            ? {
                  onGlobalFilterChange: (updaterOrValue: any) => {
                      const prev = uiRef.current.globalFilter;
                      const next = typeof updaterOrValue === 'function' ? updaterOrValue(prev) : updaterOrValue;
                      onGlobalFilterChangeRef.current?.(next);
                      nextFetchDelayRef.current = 400;
                      dispatch({ type: 'SET_GLOBAL_FILTER_RESET_PAGE', payload: next });
                  },
              }
            : {}),

        ...(expansionModelEnabled
            ? {
                  onExpandedChange: (u: any) => {
                      const prev = uiRef.current.expanded;
                      const next = typeof u === 'function' ? u(prev) : u;
                      dispatch({ type: 'SET_EXPANDED', payload: next });
                  },
              }
            : {}),
        ...(hasTree && !pivotActive ? { getSubRows: getSubRows as any } : {}),

        ...(enableColumnReordering
            ? {
                  onColumnOrderChange: (u: any) => {
                      const prev = uiRef.current.columnOrder;
                      const next = typeof u === 'function' ? u(prev) : u;
                      onColumnOrderChangeRef.current?.(next);
                      dispatch({ type: 'SET_COLUMN_ORDER', payload: next });
                  },
              }
            : {}),
        ...(enableColumnPinning
            ? {
                  // TanStack hands over start/end; the grid's state and callbacks stay left/right.
                  onColumnPinningChange: (u: any) => {
                      const prevLR = uiRef.current.columnPinning;
                      const prev: any = { start: prevLR.left ?? [], end: prevLR.right ?? [] };
                      const raw: any = typeof u === 'function' ? u(prev) : u;
                      const next = { left: raw.start ?? [], right: raw.end ?? [] };
                      onColumnPinningChangeRef.current?.(next);
                      dispatch({ type: 'SET_COLUMN_PINNING', payload: next });
                  },
              }
            : {}),
        ...(rowPinningActive
            ? {
                  onRowPinningChange: (u: any) => {
                      const prev = uiRef.current.rowPinning;
                      const next = typeof u === 'function' ? u(prev) : u;
                      onRowPinningChangeRef.current?.(next);
                      dispatch({ type: 'SET_ROW_PINNING', payload: next });
                  },
              }
            : {}),
        ...(enableColumnVisibility
            ? {
                  onColumnVisibilityChange: (u: any) => {
                      const prev = uiRef.current.columnVisibility;
                      const next = typeof u === 'function' ? u(prev) : u;
                      onColumnVisibilityChangeRef.current?.(next);
                      dispatch({ type: 'SET_COLUMN_VISIBILITY', payload: next });
                  },
              }
            : {}),
        ...(enableColumnResizing
            ? {
                  onColumnSizingChange: (u: any) => {
                      const prev = uiRef.current.columnSizing;
                      const next = typeof u === 'function' ? u(prev) : u;
                      onColumnSizingChangeRef.current?.(next);
                      dispatch({ type: 'SET_COLUMN_SIZING', payload: next });
                  },
              }
            : {}),

        // Faceted values power auto-populated `select` filter options (distinct values).
        // Only when ALL data is local — under server pagination/filtering the grid holds a
        // single page, so the values would be partial; getColumnOptions then falls back to
        // a free-text input.
        gridRoomHidden: roomOnlyHidden,
        gridContainer: tableContainerRef,
        gridFacets: enableColumnFilter && !isServerFiltering && !isServerPagination,
        ...(rowGroupingActive
            ? {
                  // Each group row shows its value + count in its grouping column and subtotals
                  // in the others. Grouped columns are moved by `groupingColumnOrder` above.
                  groupedColumnMode: false as const,
                  onGroupingChange: (u: any) => {
                      const next: string[] = typeof u === 'function' ? u(uiRef.current.grouping) : u;
                      onRowGroupingChangeRef.current?.(next);
                      dispatch({ type: 'SET_GROUPING', payload: next });
                  },
              }
            : {}),
        enableGrouping: rowGroupingActive,
        // TanStack's grouping feature gives EVERY column a default `aggregatedCell` (toString)
        // and `aggregationFn: 'auto'` (sums any number column). Clear both, so only a column's
        // own `aggregation` / `aggregationFn` / `aggregatedCell` makes a subtotal, and the grid
        // formats it.
        defaultColumn: { aggregatedCell: undefined, aggregationFn: undefined } as any,

        enableSorting,
        manualSorting: isServerSorting,
        // No filter feature on → no filtering at all (v8 registered no filtered row model).
        manualFiltering: isServerFiltering || !(enableColumnFilter || enableGlobalFilter),

        enableColumnResizing,
        columnResizeMode,
        columnResizeDirection: theme.direction,

        enableColumnPinning,
        // Row pinning (client-data only). keepPinnedRows stays at its default (true) —
        // that's what re-hydrates pinned rows by id so they survive sort/filter/pagination.
        enableRowPinning: rowPinningActive,
        // Expansion: tree rows are expandable only when they have children; detail-panel
        // rows default to expandable (callers can override via getRowCanExpand).
        // Group rows always expand; other rows follow the detail-panel / tree rules.
        ...(expansionModelEnabled
            ? {
                  getRowCanExpand: ((r: any) => {
                      if (r.getIsGrouped?.()) return true;
                      if (!expandEnabled) return false;
                      return (getRowCanExpand ?? (hasTree ? (x: any) => (x.subRows?.length ?? 0) > 0 : () => true))(r);
                  }) as any,
              }
            : {}),

        // Pagination off → every row (v8 registered no paginated row model).
        manualPagination: isServerPagination || !enablePagination,
        autoResetPageIndex: false,

        // Only pin rowCount in server pagination (where TanStack needs the total it can't
        // derive). In client mode leave it unset so table.getRowCount() falls back to the
        // filtered pre-pagination model — keeping SelectionFeature counts consistent with
        // the filtered footer/selection totals.
        rowCount: isServerPagination ? (tableTotalRow ?? tableData.length) : undefined,
        getRowId,
    });

    // When row pinning is active, the scrolling/virtualized list is the CENTER rows
    // (getRowModel still contains the pinned rows, so rendering it would double them).
    const rows = rowPinningActive ? table.getCenterRows() : table.getRowModel().rows;
    const topRows = rowPinningActive ? table.getTopRows() : EMPTY_ROWS;
    const bottomRows = rowPinningActive ? table.getBottomRows() : EMPTY_ROWS;

    // Single source of truth for the "total rows" count: server modes use the pinned
    // rowCount option; client mode falls back (via the unset option) to the filtered,
    // pre-pagination model. This is the SAME value SelectionFeature reads, so the footer,
    // aria, selection counts, getSelectedRows(), and getSelectedCount() all agree.
    const effectiveTotalRow = table.getRowCount();

    // Keep the page in range when rows disappear (a delete, a smaller server total). The page
    // used to stay put, leaving an empty page and an out-of-range pager. Skipped while loading
    // and while the total is unknown (0), so a restored page survives until its data arrives.
    useEffect(() => {
        if (!enablePagination || tableLoading) return;
        const { pageIndex, pageSize } = ui.pagination;
        if (pageIndex <= 0 || effectiveTotalRow <= 0 || pageSize <= 0) return;
        const lastPage = Math.ceil(effectiveTotalRow / pageSize) - 1;
        if (pageIndex <= lastPage) return;
        const next = { pageIndex: lastPage, pageSize };
        onPaginationChangeRef.current?.(next as PaginationState);
        nextFetchDelayRef.current = 0;
        dispatch({ type: 'SET_PAGINATION', payload: next });
    }, [enablePagination, tableLoading, ui.pagination, effectiveTotalRow, onPaginationChangeRef]);

    // Reactive dirty flag for the Views control (recomputes on every layout change, and
    // on the render that populates the api — unlike an imperative api.views.isDirty() read).
    const activeViewBody = savedViews.find((v) => v.id === activeViewId)?.state;
    const viewsDirty = enableSavedViews && !!activeViewBody
        ? !sameViewBody(buildViewSnapshot({ ...table.getState(), columnVisibility: ui.columnVisibility }, controlledDensity !== undefined ? undefined : ui.density), activeViewBody)
        : false;

    // Selection totals count the underlying rows; with grouping, getRowCount() counts groups.
    const selectionTotal =
        rowGroupingActive && ui.grouping.length > 0
            ? table.getFilteredRowModel().rows.length
            : effectiveTotalRow;

    const isSomeRowsSelected = useMemo(() => {
        if (!enableBulkActions || !enableRowSelection) return false;
        if (ui.selectionState.type === 'exclude') return ui.selectionState.ids.length < selectionTotal;
        return ui.selectionState.ids.length > 0;
    }, [enableBulkActions, enableRowSelection, ui.selectionState, selectionTotal]);

    const selectedRowCount = useMemo(() => {
        if (!enableBulkActions || !enableRowSelection) return 0;
        // Clamp: the exclude `ids` accumulate across the full dataset and can exceed the
        // filtered total, so never report a negative count (matches SelectionFeature).
        if (ui.selectionState.type === 'exclude') return Math.max(0, selectionTotal - ui.selectionState.ids.length);
        return ui.selectionState.ids.length;
    }, [enableBulkActions, enableRowSelection, ui.selectionState, selectionTotal]);

    // Same rule as the view: the rows of the model, which are one page's when paginated, so a long
    // page (say 500 rows) draws only what is in sight. Rows are measured once drawn; the estimate is
    // a fixed `rowHeight`, else the explicit estimate, else the density's row height.
    // `fillHeight` and the height props decide whether the rows scroll inside the grid. If they do,
    // the virtualizer draws only the rows in sight ('rows'); if the page (or a pane) scrolls them,
    // there is no box to virtualize against, so every row is drawn and the browser skips painting
    // the ones out of sight (`content-visibility`, 'paint'). Under `virtualizationThreshold` rows
    // nothing is virtualized ('off').
    const fill = useFillHeight(tableContainerRef, props.fillHeight);
    const scrollLayout = useMemo(
        () => resolveScrollLayout({
            stickyHeader: props.stickyHeader ?? props.enableStickyHeaderOrFooter,
            stickyFooter: props.stickyFooter,
            enableVirtualization,
            height: props.height,
            minHeight: props.minHeight,
            maxHeight: props.maxHeight,
            fill,
        }),
        [props.stickyHeader, props.enableStickyHeaderOrFooter, props.stickyFooter, enableVirtualization, props.height, props.minHeight, props.maxHeight, fill],
    );
    const longList = enableVirtualization && rows.length > 0 && rows.length >= (props.virtualizationThreshold ?? 0);
    const shouldVirtualize = longList && scrollLayout.bounded;
    const virtualization: 'rows' | 'paint' | 'off' = shouldVirtualize ? 'rows' : longList ? 'paint' : 'off';
    const estimateRowHeight = props.estimatedRowHeight ?? props.estimateRowHeight ?? props.rowHeight
        ?? DENSITY_PRESETS[controlledDensity ?? ui.density]?.rowHeight ?? 52;
    const rowVirtualizer = useVirtualizer({
        count: rows.length,
        getScrollElement: () => tableContainerRef.current,
        estimateSize: () => estimateRowHeight,
        overscan: 8,
        enabled: shouldVirtualize,
    });

    // Brings one of the rows shown into view, drawn or not (`api.data.scrollToRow`): a virtual row is
    // reached through the virtualizer, which draws it; any other is found by its `data-row-id`.
    const scrollToRowRef = useLatestRef((rowId: string, align: ScrollToRowAlign = 'auto'): boolean => {
        const index = rows.findIndex((row) => row.id === rowId);
        if (index < 0) return false;
        if (shouldVirtualize) {
            rowVirtualizer.scrollToIndex(index, { align });
            return true;
        }
        const id = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(rowId) : rowId;
        const el = tableContainerRef.current?.querySelector(`[role="row"][data-row-id="${id}"]`);
        el?.scrollIntoView?.({ block: align === 'auto' ? 'nearest' : align });
        return !!el;
    });

    const serverKey = useMemo(() => {
        if (!(isServerMode || isServerPagination || isServerFiltering || isServerSorting)) return null;
        return JSON.stringify({
            sorting: ui.sorting,
            pagination: ui.pagination,
            globalFilter: ui.globalFilter,
            columnFilter: { filters: ui.columnFilter.filters, logic: ui.columnFilter.logic },
        });
    }, [isServerMode, isServerPagination, isServerFiltering, isServerSorting, ui.sorting, ui.pagination, ui.globalFilter, ui.columnFilter]);
    const serverKeyRef = useLatestRef(serverKey);
    const lastServerKeyRef = useRef<string | null>(null);

    useEffect(() => {
        if (!initialLoadData) return;
        if (serverKeyRef.current) lastServerKeyRef.current = serverKeyRef.current;
        if (onFetchData || onFetchStateChange) {
            void fetchData({}, { delay: 0, meta: { reason: 'initial' } });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!serverKey) return;
        if (serverKey === lastServerKeyRef.current) return;
        lastServerKeyRef.current = serverKey;
        const delay = nextFetchDelayRef.current ?? 0;
        nextFetchDelayRef.current = 0;
        // A microtask, not a 0 ms timer: it still runs after this commit, but BEFORE a 0 ms
        // fetch timer scheduled in the same click (an app calling `api.data.refresh()` next to
        // a filter change, e.g. from a chip's `onRemove`). useDebouncedFetch then replaces that
        // pending call, so one action sends one request, with the new state, instead of two.
        let cancelled = false;
        queueMicrotask(() => {
            if (cancelled) return;
            log.debug('stateChange fetch', delay);
            void fetchData({}, { delay, meta: { reason: 'state-change' } });
        });
        return () => { cancelled = true; };
    }, [serverKey, fetchData, log]);

    const handleColumnFilterChangeHandler = useCallback(
        (updater: any, isApply = false) => {
            const prev = uiRef.current.columnFilter;
            const next = withFilterColumnTypes(typeof updater === 'function' ? updater(prev) : updater, filterTypesRef.current);
            if (isApply) {
                nextFetchDelayRef.current = 0;
                dispatch({ type: 'SET_COLUMN_FILTER_RESET_PAGE', payload: next });
            } else {
                dispatch({ type: 'SET_COLUMN_FILTER', payload: next });
            }
            onColumnFilterChangeRef.current?.(next, isApply);
        },
        [onColumnFilterChangeRef, uiRef],
    );

    useEffect(() => {
        const cb = onDataStateChangeRef.current;
        if (!cb) return;
        const live = table.getState();
        const payload = {
            sorting: live.sorting,
            pagination: live.pagination,
            globalFilter: live.globalFilter,
            columnFilter: live.columnFilter,
            columnVisibility: ui.columnVisibility, // without the columns that only lack room
            columnSizing: live.columnSizing,
            columnOrder: live.columnOrder,
            columnPinning: live.columnPinning,
            rowPinning: live.rowPinning,
        };
        const key = JSON.stringify(payload);
        if (key === lastSentRef.current) return;
        lastSentRef.current = key;
        cb(payload as Partial<TableState>);
    }, [table, ui.sorting, ui.pagination, ui.globalFilter, ui.columnFilter, ui.columnVisibility, ui.columnSizing, ui.columnOrder, ui.columnPinning, ui.rowPinning, onDataStateChangeRef]);


    const normalizeRefreshOptions = useCallback(
        (options?: boolean | DataRefreshOptions, fallbackReason = 'refresh') => {
            if (typeof options === 'boolean') return { resetPagination: options, force: false, reason: fallbackReason };
            return {
                resetPagination: options?.resetPagination ?? false,
                force: options?.force ?? false,
                reason: options?.reason ?? fallbackReason,
            };
        },
        [],
    );

    const triggerRefresh = useCallback(
        async (options?: boolean | DataRefreshOptions, fallbackReason = 'refresh') => {
            const n = normalizeRefreshOptions(options, fallbackReason);
            const current = uiRef.current.pagination;
            const nextPagination = enablePagination
                ? { pageIndex: n.resetPagination ? 0 : current.pageIndex, pageSize: current.pageSize }
                : undefined;
            if (nextPagination) {
                nextFetchDelayRef.current = 0;
                dispatch({ type: 'SET_PAGINATION', payload: nextPagination });
                onPaginationChangeRef.current?.(nextPagination as PaginationState);
            }
            const paginationChanged =
                !!nextPagination &&
                (nextPagination.pageIndex !== current.pageIndex || nextPagination.pageSize !== current.pageSize);
            // `onRefreshData` lets an app refetch data the grid doesn't load itself (it was
            // declared and documented but never called). A failure goes to `onFetchError`.
            const onRefresh = onRefreshDataRef.current;
            if (onRefresh) {
                const s = uiRef.current;
                const pagination = nextPagination ?? current;
                const filters = { globalFilter: s.globalFilter, pagination, columnFilter: s.columnFilter, sorting: s.sorting };
                try {
                    await onRefresh({
                        filters,
                        state: { ...filters, columnVisibility: s.columnVisibility, columnOrder: s.columnOrder, columnPinning: s.columnPinning, columnSizing: s.columnSizing, selectionState: s.selectionState },
                        options: n,
                    });
                } catch (error) {
                    onFetchErrorRef.current?.(error, { reason: n.reason, force: n.force });
                }
            }
            if (!paginationChanged) {
                await fetchData({}, { delay: 0, meta: { reason: n.reason, force: n.force } });
            }
        },
        [enablePagination, fetchData, normalizeRefreshOptions, onPaginationChangeRef, onRefreshDataRef, onFetchErrorRef, uiRef],
    );

    const getResetPayload = useCallback((): Partial<EngineUIState> => {
        const resetPagination = enablePagination
            ? initialStateConfig.pagination || { pageIndex: 0, pageSize: 10 }
            : uiRef.current.pagination;
        return {
            sorting: initialStateConfig.sorting || [],
            globalFilter: initialStateConfig.globalFilter ?? '',
            columnFilter: withFilterColumnTypes((initialStateConfig.columnFilter ?? DEFAULT_INITIAL_STATE.columnFilter) as ColumnFilterState, filterTypesRef.current),
            ...(enablePagination ? { pagination: resetPagination } : {}),
            selectionState: initialStateConfig.selectionState ?? DEFAULT_INITIAL_STATE.selectionState,
            expanded: {},
            columnVisibility: initialStateConfig.columnVisibility || {},
            columnSizing: initialStateConfig.columnSizing || {},
            columnOrder: initialStateConfig.columnOrder || [],
            columnPinning: initialColumnPinning,
            rowPinning: initialRowPinning,
            grouping: initialStateConfig.grouping ?? [],
            pivot: initialStateConfig.pivot ?? null,
        };
    }, [enablePagination, initialStateConfig, initialRowPinning, uiRef]);

    const resetAllAndReload = useCallback(() => {
        const payload = getResetPayload();
        dispatch({ type: 'RESET_ALL', payload });
        void fetchData(
            {
                sorting: payload.sorting as any,
                globalFilter: payload.globalFilter as any,
                columnFilter: payload.columnFilter as any,
                ...(enablePagination ? { pagination: payload.pagination as any } : {}),
            },
            { delay: 0, meta: { reason: 'reset', force: true } },
        );
    }, [enablePagination, fetchData, getResetPayload]);

    // --- export runner (state + the run / cancel / queue policy)
    const {
        exportPhase,
        exportProgress,
        isExporting,
        exportControllerRef,
        runExportWithPolicy,
        handleCancelExport,
        handleExportProgressInternal,
        handleExportStateChangeInternal,
    } = useExportRunner({ exportConcurrency, onExportProgressRef, onExportStateChangeRef, onExportCancelRef, onExportErrorRef });

    // --- stable API (created once, methods read latest via refs)
    // Listeners of `api.subscribe` (standalone panels): told after every engine render.
    const listenersRef = useRef<Set<() => void>>(new Set());
    if (!apiRef.current) {
        apiRef.current = {} as DataTableApi<T>;
        // Pre-seed the editing namespace — whole-row edit state lives in GridView, which
        // registers the handlers; pre-seeding keeps createRowEditAction's lazy reads safe.
        apiRef.current.editing = {} as DataTableApi<T>['editing'];
        // Defined here, not in the install effect, so a component mounted before the grid
        // (a sibling earlier in the tree) can subscribe in its own effect.
        const listeners = listenersRef.current;
        apiRef.current.subscribe = (listener: () => void) => {
            listeners.add(listener);
            return () => { listeners.delete(listener); };
        };
    }
    const tableRef = useLatestRef(table);
    const localeTextRef = useLatestRef(localeText);

    useEffect(() => {
        const api = apiRef.current!;

        api.table = { getTable: () => tableRef.current };

        // The namespaces live in ./api/*; each reads the engine through this context.
        const ctx: EngineApiContext<T> = {
            onRowGroupingChangeRef,
            onPivotModelChangeRef,
            localeTextRef,
            activeViewIdRef,
            controlledDensity,
            dataMode,
            dataRef,
            dispatch,
            enablePagination,
            exportChunkSize,
            exportControllerRef,
            exportExcelWriter,
            exportFetchConcurrency,
            exportFilename,
            exportInterPageDelayMs,
            exportMaxClientRows,
            exportMode,
            exportPollIntervalMs,
            exportProgressEvery,
            exportRenameDownload,
            exportSanitizeCSV,
            exportSink,
            exportStrictTotalCheck,
            exportTruncateXlsx,
            getRowId,
            handleCancelExport,
            handleColumnFilterChangeHandler,
            handleExportProgressInternal,
            handleExportStateChangeInternal,
            initialColumnPinning,
            initialDensity,
            initialRowPinning,
            initialStateConfig,
            layoutControllerRef,
            nextFetchDelayRef,
            onActiveViewChangeRef,
            onClipboardCopyRef,
            onColumnOrderChangeRef,
            onColumnPinningChangeRef,
            onColumnSizingChangeRef,
            onColumnVisibilityChangeRef,
            onExportCompleteRef,
            onExportErrorRef,
            onExportPollRef,
            onExportStreamRef,
            onFetchDataRef,
            onGlobalFilterChangeRef,
            onPaginationChangeRef,
            onRowPinningChangeRef,
            onServerExportRef,
            onSortingChangeRef,
            onViewsChangeRef,
            panelNonceRef,
            resetAllAndReload,
            rowPinningActiveRef,
            runExportWithPolicy,
            savedViewsRef,
            serverDataRef,
            setColumnsPanelSignal,
            setFilterPanelRequest,
            setServerData,
            setServerTotal,
            setViewsFile,
            tableContainerRef,
            scrollToRowRef,
            roomHiddenRef,
            tableRef,
            triggerRefresh,
            uiRef,
            viewsControlledRef,
        };
        installDataApi(api, ctx);
        installLayoutApi(api, ctx);
        installQueryApi(api, ctx);
        installColumnsApi(api, ctx);
        installSelectionApi(api, ctx);
        installExportApi(api, ctx);
        installGroupingApi(api, ctx);
    }, [dataMode, exportChunkSize, exportFilename, exportSanitizeCSV, exportStrictTotalCheck, exportMode, exportSink, exportInterPageDelayMs, exportFetchConcurrency, exportMaxClientRows, exportTruncateXlsx, exportExcelWriter, exportPollIntervalMs, exportRenameDownload, exportProgressEvery, fetchData, handleCancelExport, handleColumnFilterChangeHandler, handleExportProgressInternal, handleExportStateChangeInternal, initialStateConfig, resetAllAndReload, runExportWithPolicy, triggerRefresh, tableTotalRow, getRowId, tableRef, uiRef, serverDataRef, dataRef, enablePagination]);

    // ── The Layout control: one saved layout (reuses the views snapshot / apply / compare) ──
    // After the install effect, so `api.layout.restoreLayout` exists when a `savedLayout`
    // present at mount is applied.
    const layoutDensity = controlledDensity !== undefined ? undefined : ui.density;
    // The DEFINED leaf order. Not `getAllLeafColumns()`: TanStack 9 returns those already sorted
    // by the current `columnOrder`, so every order would look like the default (#20).
    const defaultLeafOrder = useMemo(
        () => table.getAllFlatColumns().filter((c) => c.columns.length === 0).map((c) => c.id),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [table, enhancedColumns],
    );
    // Density is kept only when it differs from the grid's default (`defaultDensity` /
    // `initialState.density`), so an app-wide default still reaches a grid whose layout was saved
    // before the user ever changed its density (#24).
    const toLayout = useCallback(
        (body: Partial<ViewBody>) => {
            const layout = pickLayout(body, defaultLeafOrder);
            if (layout.density === initialDensity) delete layout.density;
            return layout;
        },
        [defaultLeafOrder, initialDensity],
    );
    const originalLayout = useMemo(
        () => toLayout({
            columnVisibility: initialStateConfig.columnVisibility,
            columnOrder: initialStateConfig.columnOrder,
            columnSizing: initialStateConfig.columnSizing,
            columnPinning: initialColumnPinning,
            grouping: initialStateConfig.grouping,
            ...(controlledDensity !== undefined ? {} : { density: initialDensity }),
        }),
        [toLayout, initialStateConfig, initialColumnPinning, initialDensity, controlledDensity],
    );
    // A partial layout (from a backend) means "these keys; the rest as originally".
    const normalizeLayout = useCallback(
        (l: Partial<DataTableLayout>): DataTableLayout => {
            const merged: Partial<ViewBody> = { ...originalLayout, ...l };
            if (controlledDensity !== undefined) delete merged.density;
            return toLayout(merged);
        },
        [toLayout, originalLayout, controlledDensity],
    );
    const currentLayout = useMemo(
        () => toLayout(buildViewSnapshot({ columnVisibility: ui.columnVisibility, columnOrder: ui.columnOrder, columnSizing: ui.columnSizing, columnPinning: ui.columnPinning, grouping: ui.grouping }, layoutDensity)),
        [toLayout, ui.columnVisibility, ui.columnOrder, ui.columnSizing, ui.columnPinning, ui.grouping, layoutDensity],
    );
    // Manual mode's first baseline: the layout stored on mount (the grid was seeded from it).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const persistedLayout = useMemo(() => (LAYOUT_KEYS.some((k) => (persistedInitial as Record<string, unknown>)[k] !== undefined) ? currentLayout : null), []);
    const layoutSavingEnabled = !!stateKey || !!onLayoutSave || savedLayout !== undefined;
    const { controller: layoutController, onStorageWrite } = useLayoutSave({
        mode: layoutSave,
        current: currentLayout,
        original: originalLayout,
        persisted: persistedLayout,
        savedLayout,
        normalize: normalizeLayout,
        onLayoutSave,
        onLayoutDirtyChange,
        usesStorage: !onLayoutSave && !!stateKey && !!persistStorage,
        debounceMs: persist?.debounceMs ?? 300,
        saveBlocked: pivotActive,
        // A layout without `density` means the default one.
        apply: (layout) => apiRef.current?.layout?.restoreLayout?.(controlledDensity !== undefined ? layout : { density: initialDensity, ...layout }),
    });
    layoutControllerRef.current = layoutController;

    // Persistence: write the state and the saved views to storage (debounced). In manual
    // layout mode the layout keys are the SAVED layout, so an unsaved change never persists.
    const layoutOverride = useMemo(
        () => (layoutSave === 'manual' ? (layoutController.baseline as Partial<TableState>) : undefined),
        [layoutSave, layoutController.baseline],
    );
    usePersistenceWriter({ stateKey, persistStorage, persist, table, ui, uiRef, controlledDensity, defaultDensity: initialDensity, viewsControlled, viewsFile, layoutOverride, onStateWrite: onStorageWrite });

    const handleColumnReorder = useCallback(
        (draggedId: string, targetId: string) => {
            const currentOrder =
                uiRef.current.columnOrder.length > 0
                    ? uiRef.current.columnOrder
                    : enhancedColumns.map((c: any, idx: number) => c.id ?? c.accessorKey ?? `column_${idx}`);
            const from = currentOrder.indexOf(draggedId);
            const to = currentOrder.indexOf(targetId);
            if (from === -1 || to === -1) return;
            const next = [...currentOrder];
            next.splice(from, 1);
            next.splice(to, 0, draggedId);
            dispatch({ type: 'SET_COLUMN_ORDER', payload: next });
            onColumnOrderChangeRef.current?.(next);
        },
        [enhancedColumns, onColumnOrderChangeRef, uiRef],
    );

    useEffect(() => {
        onSelectionChangeRef.current?.(ui.selectionState);
    }, [onSelectionChangeRef, ui.selectionState]);

    // `clearSelectionOnQueryChange` / `selectionResetKey`: a selection made under one search or
    // filter must not stand under the next (a bulk action would reach rows no longer shown).
    // Sorting, the page and a refresh are not part of the key, so they keep it.
    const clearSelection = () => {
        const sel = uiRef.current.selectionState;
        if (sel.type === 'exclude' || sel.ids.length > 0) tableRef.current.deselectAll?.();
    };
    const queryKey = props.clearSelectionOnQueryChange
        ? JSON.stringify([ui.globalFilter, ui.columnFilter.filters, ui.columnFilter.logic, (props.externalFilters ?? []).map((f) => f.id)])
        : null;
    const lastQueryKeyRef = useRef(queryKey);
    useEffect(() => {
        const prev = lastQueryKeyRef.current;
        lastQueryKeyRef.current = queryKey;
        if (prev !== null && queryKey !== null && prev !== queryKey) clearSelection();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [queryKey]);
    const lastResetKeyRef = useRef(props.selectionResetKey);
    useEffect(() => {
        if (Object.is(lastResetKeyRef.current, props.selectionResetKey)) return;
        lastResetKeyRef.current = props.selectionResetKey;
        clearSelection();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [props.selectionResetKey]);

    // After every engine render (and after the install effect above), tell subscribers.
    useEffect(() => {
        listenersRef.current.forEach((listener) => listener());
    });

    return {
        table,
        localeText,
        refs: { tableContainerRef, apiRef, exportControllerRef },
        signals: { filterPanelRequest, columnsPanelSignal },
        derived: {
            isServerMode,
            isServerPagination,
            isServerFiltering,
            isServerSorting,
            tableData,
            tableTotalRow: effectiveTotalRow,
            // Server data with no `rowCount`: the number at hand is only this page's rows.
            totalKnown: !isServerPagination || !enablePagination
                || (serverData !== null ? serverTotal >= 0 : (props.rowCount ?? props.totalRow ?? -1) >= 0),
            tableLoading,
            fetchError,
            rows,
            topRows,
            bottomRows,
            visibleLeafColumns: table.getVisibleLeafColumns,
            fitToScreen,
            density: controlledDensity ?? ui.density,
            isTree: hasTree,
            rowGroupingActive,
            pivotActive,
            isExporting,
            exportPhase,
            exportProgress,
            isSomeRowsSelected,
            selectedRowCount,
            savedViews,
            activeViewId,
            viewsDirty,
            scrollLayout,
            virtualization,
            gridWidth,
            layout: {
                enabled: layoutSavingEnabled,
                mode: layoutController.mode,
                dirty: layoutController.dirty,
                changedKeys: layoutController.changedKeys,
                atOriginal: layoutController.atOriginal,
                status: layoutController.status,
                error: layoutController.error,
                saveBlocked: pivotActive,
            },
        },
        state: ui,
        actions: {
            fetchData,
            handleColumnFilterChangeHandler,
            handleColumnReorder,
            resetAllAndReload,
            triggerRefresh,
            setDensity: (density: DataTableDensity) => dispatch({ type: 'SET_DENSITY', payload: density }),
            setHeadingWidths,
            handleCancelExport,
            renderRowModel: { rowVirtualizer },
        },
        api: apiRef.current,
    };
}
