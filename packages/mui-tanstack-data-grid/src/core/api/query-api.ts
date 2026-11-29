/**
 * `apiRef` — sorting + pagination + filtering.
 * Moved out of useDataTable unchanged; it reads the engine through `ctx`.
 */
import type { PaginationState, SortingState } from '@tanstack/react-table';
import type { ColumnFilterState } from '../../types/filter.types';
import { DEFAULT_INITIAL_STATE } from '../engine-state';
import type { DataTableApi } from '../../types/api.types';
import type { EngineApiContext } from './context';

export function installQueryApi<T extends Record<string, any>>(api: DataTableApi<T>, ctx: EngineApiContext<T>): void {
    const { dispatch, handleColumnFilterChangeHandler, initialStateConfig, nextFetchDelayRef, onGlobalFilterChangeRef, onPaginationChangeRef, onSortingChangeRef, panelNonceRef, setFilterPanelRequest, tableRef, uiRef } = ctx;
    api.sorting = {
        setSorting: (next) => {
            const cleaned = (next || []).filter((s: any) => s?.id);
            onSortingChangeRef.current?.(cleaned);
            nextFetchDelayRef.current = 0;
            dispatch({ type: 'SET_SORTING_RESET_PAGE', payload: cleaned });
        },
        sortColumn: (columnId, direction) => {
            const next: SortingState = direction === false ? [] : [{ id: columnId, desc: direction === 'desc' }];
            onSortingChangeRef.current?.(next);
            nextFetchDelayRef.current = 0;
            dispatch({ type: 'SET_SORTING_RESET_PAGE', payload: next });
        },
        clearSorting: () => {
            onSortingChangeRef.current?.([]);
            nextFetchDelayRef.current = 0;
            dispatch({ type: 'SET_SORTING_RESET_PAGE', payload: [] });
        },
        resetSorting: () => {
            const next = (initialStateConfig.sorting || []) as SortingState;
            onSortingChangeRef.current?.(next);
            nextFetchDelayRef.current = 0;
            dispatch({ type: 'SET_SORTING_RESET_PAGE', payload: next });
        },
    };

    api.pagination = {
        goToPage: (pageIndex) => {
            const prev = uiRef.current.pagination;
            if (!Number.isFinite(pageIndex)) return;
            // Clamp to 0…last page. While the total is still unknown (0) only the lower bound
            // applies; the range effect corrects the page once the data arrives.
            const total = tableRef.current.getRowCount();
            const lastPage = Math.max(0, Math.ceil(total / prev.pageSize) - 1);
            const target = Math.max(0, Math.floor(total > 0 ? Math.min(pageIndex, lastPage) : pageIndex));
            const next = { ...prev, pageIndex: target };
            onPaginationChangeRef.current?.(next as PaginationState);
            nextFetchDelayRef.current = 0;
            dispatch({ type: 'SET_PAGINATION', payload: next });
        },
        // Read the row count live: the api object is rebuilt only on some deps, so a captured
        // total went stale after filtering and these jumped to the wrong page.
        nextPage: () => {
            const prev = uiRef.current.pagination;
            api.pagination.goToPage(Math.min(prev.pageIndex + 1, Math.max(0, Math.ceil(tableRef.current.getRowCount() / prev.pageSize) - 1)));
        },
        previousPage: () => {
            const prev = uiRef.current.pagination;
            api.pagination.goToPage(Math.max(0, prev.pageIndex - 1));
        },
        setPageSize: (pageSize) => {
            const next = { pageIndex: 0, pageSize };
            onPaginationChangeRef.current?.(next as PaginationState);
            nextFetchDelayRef.current = 0;
            dispatch({ type: 'SET_PAGINATION', payload: next });
        },
        goToFirstPage: () => api.pagination.goToPage(0),
        goToLastPage: () => {
            const prev = uiRef.current.pagination;
            api.pagination.goToPage(Math.max(0, Math.ceil(tableRef.current.getRowCount() / prev.pageSize) - 1));
        },
        resetPagination: () => {
            const next = (initialStateConfig.pagination || { pageIndex: 0, pageSize: 10 }) as any;
            onPaginationChangeRef.current?.(next);
            nextFetchDelayRef.current = 0;
            dispatch({ type: 'SET_PAGINATION', payload: next });
        },
    };

    api.filtering = {
        setGlobalFilter: (filter) => {
            onGlobalFilterChangeRef.current?.(filter);
            nextFetchDelayRef.current = 400;
            dispatch({ type: 'SET_GLOBAL_FILTER_RESET_PAGE', payload: filter });
        },
        clearGlobalFilter: () => {
            onGlobalFilterChangeRef.current?.('');
            nextFetchDelayRef.current = 400;
            dispatch({ type: 'SET_GLOBAL_FILTER_RESET_PAGE', payload: '' });
        },
        setColumnFilters: (filters, isApply = false) => handleColumnFilterChangeHandler(filters, isApply),
        addColumnFilter: (columnId, operator, value) => tableRef.current.addColumnFilter?.(columnId, operator, value),
        removeColumnFilter: (filterId) => tableRef.current.removeColumnFilter?.(filterId),
        clearAllFilters: () => tableRef.current.resetColumnFilter?.(),
        resetFilters: () => {
            const reset = (initialStateConfig.columnFilter ?? DEFAULT_INITIAL_STATE.columnFilter) as ColumnFilterState;
            handleColumnFilterChangeHandler(reset, true);
        },
        // Signal the toolbar filter control to open, pre-targeting this column (bumped nonce
        // so re-opening the same column re-fires). No-op UI-wise if the control isn't mounted.
        openColumnFilter: (columnId) => setFilterPanelRequest({ columnId, nonce: ++panelNonceRef.current }),
        // Remove just this column's rules (applied + pending) and apply, so the page resets,
        // server mode refetches, and the user's onColumnFilterChange(next, true) fires.
        clearColumnFilter: (columnId) => {
            const cur = (tableRef.current.getColumnFilterState?.() ?? DEFAULT_INITIAL_STATE.columnFilter) as ColumnFilterState;
            // Default the arrays — a partial/legacy persisted columnFilter may omit them.
            handleColumnFilterChangeHandler({
                ...cur,
                filters: (cur.filters ?? []).filter((f) => f.columnId !== columnId),
                pendingFilters: (cur.pendingFilters ?? []).filter((f) => f.columnId !== columnId),
            }, true);
        },
    };
}
