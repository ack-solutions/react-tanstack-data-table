/**
 * What the `apiRef` namespaces (./*-api.ts) read from the engine. `useDataTable` builds one
 * of these inside the effect that installs the API, from the same values the namespaces used
 * to close over, so behaviour is unchanged. Refs hold "latest" values; plain fields are the
 * values of the render that (re)built the API.
 */
import type { LayoutSaveController } from '../use-layout-save';
import type { ColumnPinningState, TableOf } from '../../types/tanstack.types';
import type { ColumnOrderState, PaginationState, RowPinningState, SortingState } from '@tanstack/react-table';
import type { Dispatch, SetStateAction } from 'react';

import type { ScrollToRowAlign } from '../../types/api.types';
import type { DataTableDensity } from '../../theme/tokens';
import type { ExcelWriter, ExportJobRef, ExportJobStatus, ExportMode, ExportProgressPayload, ExportRequest, ExportSink, ExportStateChange, ServerExportResult } from '../../types/export.types';
import type { ColumnFilterState } from '../../types/filter.types';
import type { DataTableLocaleText } from '../../types/locale.types';
import type { SelectionState } from '../../types/selection.types';
import type { DataFetchMeta, DataRefreshOptions, PivotModel, TableFilters } from '../../types/state.types';
import type { SavedView, SavedViewsFile } from '../../types/views.types';
import type { EngineAction, EngineUIState } from '../engine-state';

/** A mutable ref (`{ current }`), independent of React's RefObject typings across versions. */
export interface Ref<V> {
    current: V;
}

type Callback<F> = Ref<F | undefined>;

/** `initialState` merged over the defaults (and any persisted snapshot). */
export interface EngineInitialState {
    sorting: SortingState;
    pagination: { pageIndex: number; pageSize: number };
    globalFilter: string;
    columnFilter: ColumnFilterState;
    columnVisibility: Record<string, boolean>;
    columnSizing: Record<string, number>;
    columnOrder: ColumnOrderState;
    columnPinning: ColumnPinningState;
    rowPinning: RowPinningState;
    grouping: string[];
    pivot: PivotModel | null;
    selectionState: SelectionState;
    expanded: boolean | Record<string, boolean>;
    density?: DataTableDensity;
}

export interface EngineApiContext<T extends Record<string, any>> {
    // ── engine state ───────────────────────────────────────────────────────────────────
    tableRef: Ref<TableOf<T>>;
    uiRef: Ref<EngineUIState>;
    dispatch: (action: EngineAction) => void;
    tableContainerRef: Ref<HTMLDivElement | null>;
    /** Brings a row of the rows shown into view (set every render). */
    scrollToRowRef: Ref<(rowId: string, align?: ScrollToRowAlign) => boolean>;
    /** The columns stepped aside for lack of room (`minGridWidth`), never saved. */
    roomHiddenRef: Ref<string[]>;
    dataRef: Ref<T[]>;
    serverDataRef: Ref<T[] | null>;
    setServerData: Dispatch<SetStateAction<T[] | null>>;
    setServerTotal: Dispatch<SetStateAction<number>>;
    getRowId: (row: T, index: number, parent?: { id: string }) => string;
    dataMode: 'client' | 'server';
    enablePagination: boolean;
    nextFetchDelayRef: Ref<number>;
    rowPinningActiveRef: Ref<boolean>;

    // ── initial values (for resets) ────────────────────────────────────────────────────
    initialStateConfig: EngineInitialState;
    initialColumnPinning: ColumnPinningState;
    initialRowPinning: RowPinningState;
    initialDensity: DataTableDensity;
    controlledDensity: DataTableDensity | undefined;
    /** The Layout control (one saved layout); set every render. */
    layoutControllerRef: Ref<LayoutSaveController | null>;

    // ── engine actions ─────────────────────────────────────────────────────────────────
    triggerRefresh: (options?: boolean | DataRefreshOptions, fallbackReason?: string) => Promise<void>;
    resetAllAndReload: () => void;
    handleColumnFilterChangeHandler: (updater: any, isApply?: boolean) => void;

    // ── toolbar panel signals ──────────────────────────────────────────────────────────
    panelNonceRef: Ref<number>;
    setFilterPanelRequest: Dispatch<SetStateAction<{ columnId: string; nonce: number } | null>>;
    setColumnsPanelSignal: Dispatch<SetStateAction<number>>;

    // ── saved views ────────────────────────────────────────────────────────────────────
    savedViewsRef: Ref<SavedView[]>;
    activeViewIdRef: Ref<string | null>;
    viewsControlledRef: Ref<boolean>;
    setViewsFile: Dispatch<SetStateAction<SavedViewsFile>>;

    // ── the app's callbacks (latest) ───────────────────────────────────────────────────
    onSortingChangeRef: Callback<(sorting: SortingState) => void>;
    onPaginationChangeRef: Callback<(pagination: PaginationState) => void>;
    onGlobalFilterChangeRef: Callback<(globalFilter: string) => void>;
    onColumnOrderChangeRef: Callback<(columnOrder: string[]) => void>;
    onColumnPinningChangeRef: Callback<(pinning: ColumnPinningState) => void>;
    onColumnSizingChangeRef: Callback<(sizing: Record<string, number>) => void>;
    onColumnVisibilityChangeRef: Callback<(visibility: Record<string, boolean>) => void>;
    onRowPinningChangeRef: Callback<(pinning: RowPinningState) => void>;
    onRowGroupingChangeRef: Callback<(grouping: string[]) => void>;
    onPivotModelChangeRef: Callback<(pivot: PivotModel | null) => void>;
    localeTextRef: Ref<DataTableLocaleText>;
    onActiveViewChangeRef: Callback<(id: string | null) => void>;
    onViewsChangeRef: Callback<(views: SavedView[]) => void>;
    onClipboardCopyRef: Callback<(rowCount: number) => void>;
    onFetchDataRef: Callback<(filters: Partial<TableFilters>, meta?: DataFetchMeta) => Promise<{ data: T[]; total: number }>>;

    // ── export ─────────────────────────────────────────────────────────────────────────
    exportMode: ExportMode;
    exportFilename: string;
    exportSink: ExportSink;
    exportChunkSize: number;
    exportInterPageDelayMs: number;
    exportFetchConcurrency: number;
    exportMaxClientRows: number | undefined;
    exportTruncateXlsx: boolean;
    exportExcelWriter: ExcelWriter | undefined;
    exportStrictTotalCheck: boolean;
    exportSanitizeCSV: boolean;
    exportPollIntervalMs: number;
    exportRenameDownload: boolean;
    exportProgressEvery: number;
    exportControllerRef: Ref<AbortController | null>;
    runExportWithPolicy: (options: {
        format: 'csv' | 'excel';
        filename: string;
        mode: 'client' | 'server';
        execute: (controller: AbortController) => Promise<void>;
    }) => Promise<void>;
    handleCancelExport: () => void;
    handleExportProgressInternal: (p: ExportProgressPayload) => void;
    handleExportStateChangeInternal: (s: ExportStateChange) => void;
    onExportStreamRef: Callback<(request: ExportRequest, signal?: AbortSignal) => AsyncIterable<T[]> | Promise<AsyncIterable<T[]>>>;
    onServerExportRef: Callback<(request: ExportRequest, signal?: AbortSignal) => Promise<ServerExportResult<T>>>;
    onExportPollRef: Callback<(job: ExportJobRef, signal?: AbortSignal) => Promise<ExportJobStatus>>;
    onExportCompleteRef: Callback<(result: { success: boolean; filename: string; totalRows: number }) => void>;
    onExportErrorRef: Callback<(error: { message: string; code: string }) => void>;
}
