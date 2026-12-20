/**
 * `apiRef` — state + data: read the table state; read, add, change and remove rows; refresh / reload.
 * Moved out of useDataTable unchanged; it reads the engine through `ctx`.
 */
import type { DataRefreshApiInput, DataRefreshApiOptions, ScrollToRowAlign } from '../../types/api.types';
import type { TableState } from '../../types/state.types';
import type { DataTableApi } from '../../types/api.types';
import type { EngineApiContext } from './context';

export function installDataApi<T extends Record<string, any>>(api: DataTableApi<T>, ctx: EngineApiContext<T>): void {
    const { dataRef, getRowId, localeTextRef, resetAllAndReload, scrollToRowRef, serverDataRef, setServerData, setServerTotal, tableRef, triggerRefresh, uiRef } = ctx;
    api.state = {
        getTableState: () => tableRef.current.getState() as Partial<TableState>,
        getCurrentFilters: () => tableRef.current.getState().columnFilter,
        getCurrentSorting: () => tableRef.current.getState().sorting ?? [],
        getCurrentPagination: () => tableRef.current.getState().pagination ?? { pageIndex: 0, pageSize: 10 },
        getCurrentSelection: () => uiRef.current.selectionState,
        getGlobalFilter: () => tableRef.current.getState().globalFilter,
        getLocaleText: () => localeTextRef.current,
    };

    const getBaseData = () => {
        const sData = serverDataRef.current;
        return sData !== null ? sData : dataRef.current;
    };
    const getRowIndexById = (arr: T[], rowId: string) =>
        arr.findIndex((row, i) => getRowId(row, i) === rowId);

    api.data = {
        refresh: (options?: DataRefreshApiInput) => void triggerRefresh(options, 'refresh'),
        reload: (options: DataRefreshApiOptions = {}) => void triggerRefresh({ ...options, reason: options.reason ?? 'reload' }, 'reload'),
        resetAll: () => resetAllAndReload(),
        getAllData: () => [...getBaseData()],
        // By id across ALL loaded rows (it used to search only the current page).
        getRowData: (rowId: string) => tableRef.current.getCoreRowModel().rowsById[rowId]?.original as T | undefined,
        getRowByIndex: (index: number) => tableRef.current.getRowModel().rows[index]?.original as T | undefined,
        scrollToRow: (rowId: string, options?: { align?: ScrollToRowAlign }) => scrollToRowRef.current(rowId, options?.align),
        getDataCount: () => getBaseData().length,
        getFilteredDataCount: () => tableRef.current.getFilteredRowModel().rows.length,
        updateRow: (rowId, updates) => {
            const base = getBaseData();
            const idx = getRowIndexById(base, rowId);
            if (idx === -1) return;
            const next = [...base];
            next[idx] = { ...next[idx], ...updates } as T;
            setServerData(next);
            setServerTotal(next.length);
        },
        updateRowByIndex: (index, updates) => {
            const base = getBaseData();
            if (index < 0 || index >= base.length) return;
            const next = [...base];
            next[index] = { ...next[index], ...updates } as T;
            setServerData(next);
            setServerTotal(next.length);
        },
        insertRow: (newRow, index) => {
            const base = getBaseData();
            const next = index == null ? [...base, newRow] : [...base.slice(0, index), newRow, ...base.slice(index)];
            setServerData(next);
            setServerTotal(next.length);
        },
        deleteRow: (rowId) => {
            const base = getBaseData();
            const idx = getRowIndexById(base, rowId);
            if (idx === -1) return;
            const next = base.filter((_, i) => i !== idx);
            setServerData(next);
            setServerTotal(next.length);
        },
        deleteRowByIndex: (index) => {
            const base = getBaseData();
            if (index < 0 || index >= base.length) return;
            const next = base.filter((_, i) => i !== index);
            setServerData(next);
            setServerTotal(next.length);
        },
        deleteSelectedRows: () => {
            const state = tableRef.current.getSelectionState?.();
            if (!state || state.type !== 'include' || !state.ids.length) return;
            const base = getBaseData();
            const ids = new Set(state.ids);
            const next = base.filter((row, i) => !ids.has(getRowId(row, i)));
            setServerData(next);
            setServerTotal(next.length);
            tableRef.current.deselectAll?.();
        },
        replaceAllData: (newData) => {
            setServerData(newData);
            setServerTotal(newData.length);
        },
        updateMultipleRows: (updates) => {
            const base = getBaseData();
            const next = [...base];
            for (const { rowId, data: u } of updates) {
                const idx = getRowIndexById(next, rowId);
                if (idx !== -1) next[idx] = { ...next[idx], ...u } as T;
            }
            setServerData(next);
            setServerTotal(next.length);
        },
        insertMultipleRows: (newRows, startIndex) => {
            const base = getBaseData();
            const idx = startIndex ?? base.length;
            const next = [...base.slice(0, idx), ...newRows, ...base.slice(idx)];
            setServerData(next);
            setServerTotal(next.length);
        },
        deleteMultipleRows: (rowIds) => {
            const ids = new Set(rowIds);
            const base = getBaseData();
            const next = base.filter((row, i) => !ids.has(getRowId(row, i)));
            setServerData(next);
            setServerTotal(next.length);
        },
        updateField: (rowId, fieldName, value) => api.data.updateRow(rowId, { [fieldName]: value } as Partial<T>),
        updateFieldByIndex: (index, fieldName, value) => api.data.updateRowByIndex(index, { [fieldName]: value } as Partial<T>),
        findRows: (predicate) => getBaseData().filter(predicate),
        findRowIndex: (predicate) => getBaseData().findIndex(predicate),
    };
}
