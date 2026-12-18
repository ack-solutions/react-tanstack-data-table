/**
 * `apiRef` — selection + clipboard + aggregation.
 * Moved out of useDataTable unchanged; it reads the engine through `ctx`.
 */
import { computeColumnTotals, rowsToDelimitedText, writeToClipboard } from '../../utils';
import type { DataTableApi } from '../../types/api.types';
import type { EngineApiContext } from './context';

export function installSelectionApi<T extends Record<string, any>>(api: DataTableApi<T>, ctx: EngineApiContext<T>): void {
    const { onClipboardCopyRef, tableRef } = ctx;
    api.aggregation = {
        getTotals: () => {
            const totals = computeColumnTotals(tableRef.current);
            const out: Record<string, any> = {};
            for (const id of Object.keys(totals)) out[id] = totals[id].value;
            return out;
        },
    };

    api.clipboard = {
        // Copies the currently selected rows. In server pagination/`selectMode="all"`,
        // selection is page-scoped (only loaded rows are serialized) — see docs. A throwing
        // custom export transform degrades to "nothing copied" (0) rather than rejecting.
        copySelectedRows: async (options) => {
            try {
                const rows = tableRef.current.getSelectedRows();
                if (!rows.length) return 0;
                const text = rowsToDelimitedText(tableRef.current, rows, options);
                const ok = await writeToClipboard(text);
                if (ok) onClipboardCopyRef.current?.(rows.length);
                return ok ? rows.length : 0;
            } catch {
                return 0;
            }
        },
    };

    api.selection = {
        selectRow: (rowId) => tableRef.current.selectRow?.(rowId),
        deselectRow: (rowId) => tableRef.current.deselectRow?.(rowId),
        toggleRowSelection: (rowId) => tableRef.current.toggleRowSelected?.(rowId),
        selectAll: () => tableRef.current.selectAll?.(),
        selectAllMatching: () => tableRef.current.selectAllMatching?.(),
        deselectAll: () => tableRef.current.deselectAll?.(),
        toggleSelectAll: () => tableRef.current.toggleAllRowsSelected?.(),
        getSelectionState: () => tableRef.current.getSelectionState?.() || ({ ids: [], type: 'include' } as const),
        getSelectedRows: () => tableRef.current.getSelectedRows(),
        getSelectedCount: () => tableRef.current.getSelectedCount(),
        isRowSelected: (rowId) => tableRef.current.getIsRowSelected(rowId) || false,
    };
}
