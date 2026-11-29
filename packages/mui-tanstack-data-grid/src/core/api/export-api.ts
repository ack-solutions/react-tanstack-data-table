/**
 * `apiRef` — CSV / Excel export, in every export mode.
 * Moved out of useDataTable unchanged; it reads the engine through `ctx`.
 */
import type { DataTableExportApiOptions } from '../../types/api.types';
import type { DataFetchMeta } from '../../types/state.types';
import type { FetchPage } from '../../utils/export/fetch';
import { runExport } from '../../utils';
import { curateExportFilters } from '../hook-utils';
import type { DataTableApi } from '../../types/api.types';
import type { EngineApiContext } from './context';

export function installExportApi<T extends Record<string, any>>(api: DataTableApi<T>, ctx: EngineApiContext<T>): void {
    const { dataMode, exportChunkSize, exportControllerRef, exportExcelWriter, exportFetchConcurrency, exportFilename, exportInterPageDelayMs, exportMaxClientRows, exportMode, exportPollIntervalMs, exportProgressEvery, exportRenameDownload, exportSanitizeCSV, exportSink, exportStrictTotalCheck, exportTruncateXlsx, handleCancelExport, handleExportProgressInternal, handleExportStateChangeInternal, onExportCompleteRef, onExportErrorRef, onExportPollRef, onExportStreamRef, onFetchDataRef, onServerExportRef, runExportWithPolicy, tableRef } = ctx;
    // Page rows for export via the grid's own data fetch (without disturbing the visible page).
    // Only used when `onFetchData` is set — otherwise `runExport` uses one-shot `onServerExport`
    // returning `{ data, total }` (see modes.ts `serverOneShot`).
    const fetchPageForExport: FetchPage = async (pageIndex, pageSize, _signal, context) => {
        const handler = onFetchDataRef.current;
        if (!handler) throw new Error('Server-data export needs onFetchData (paged) or onServerExport ({ data, total }).');
        const base = curateExportFilters(tableRef.current.getState());
        const meta: DataFetchMeta = { reason: 'export', ...(context ? { export: context } : {}) };
        const result = await handler({ ...base, pagination: { pageIndex, pageSize } } as any, meta);
        return { data: result?.data ?? [], total: result?.total };
    };

    // Build the request OPTIONS from current grid state; runExport resolves the descriptor.
    const buildExportRequestOptions = (format: 'csv' | 'excel', options: DataTableExportApiOptions) => {
        const state = tableRef.current.getState() as any;
        return {
            format,
            filename: options.filename ?? exportFilename,
            onlyVisibleColumns: options.onlyVisibleColumns ?? true,
            onlySelectedRows: options.onlySelectedRows,
            columns: options.columns,
            scope: options.scope,
            includeHeaders: options.includeHeaders,
            sanitizeCSV: options.sanitizeCSV ?? exportSanitizeCSV,
            delimiter: options.delimiter,
            filters: curateExportFilters(state),
            sorting: state.sorting,
            selection: tableRef.current.getSelectionState?.(),
        };
    };

    const runUnifiedExport = async (format: 'csv' | 'excel', options: DataTableExportApiOptions) => {
        const fn = options.filename ?? exportFilename;
        const mode = options.mode ?? exportMode;
        await runExportWithPolicy({
            format,
            filename: fn,
            mode: mode === 'client' ? 'client' : 'server',
            execute: async (controller) => {
                await runExport(tableRef.current, {
                    mode,
                    dataMode,
                    request: buildExportRequestOptions(format, options),
                    sink: exportSink,
                    chunkSize: options.chunkSize ?? exportChunkSize,
                    interPageDelayMs: exportInterPageDelayMs,
                    fetchConcurrency: exportFetchConcurrency,
                    maxClientRows: exportMaxClientRows,
                    truncateXlsx: exportTruncateXlsx,
                    excelWriter: exportExcelWriter,
                    strictTotalCheck: options.strictTotalCheck ?? exportStrictTotalCheck,
                    pollIntervalMs: exportPollIntervalMs,
                    renameDownload: exportRenameDownload,
                    progressEvery: exportProgressEvery,
                    signal: controller.signal,
                    // Only wire paged fetch when onFetchData exists — an always-present pager
                    // shadowed the one-shot `onServerExport` → `{ data, total }` path.
                    fetchPage: onFetchDataRef.current ? fetchPageForExport : undefined,
                    onExportStream: onExportStreamRef.current,
                    onServerExport: onServerExportRef.current,
                    onExportPoll: onExportPollRef.current,
                    onProgress: handleExportProgressInternal,
                    onStateChange: (s) => handleExportStateChangeInternal({ ...s, mode, format, filename: fn }),
                    onComplete: onExportCompleteRef.current,
                    onError: onExportErrorRef.current,
                });
            },
        });
    };

    api.export = {
        exportCSV: (options: DataTableExportApiOptions = {}) => runUnifiedExport('csv', options),
        exportExcel: (options: DataTableExportApiOptions = {}) => runUnifiedExport('excel', options),
        isExporting: () => exportControllerRef.current != null,
        cancelExport: () => handleCancelExport(),
    };
}
