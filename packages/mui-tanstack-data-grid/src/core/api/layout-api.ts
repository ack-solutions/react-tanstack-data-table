/**
 * `apiRef` — layout + views: reset / save / restore the layout, and saved named views.
 * Moved out of useDataTable unchanged; it reads the engine through `ctx`.
 */
import { scrollGridToTop } from '../../utils/grid-scroll';
import type { ResetLayoutAction } from '../../types/api.types';
import { DEFAULT_RESET_ACTIONS } from '../../types/api.types';
import type { SavedView, ViewBody } from '../../types/views.types';
import type { ColumnFilterState } from '../../types/filter.types';
import { buildViewSnapshot, sameViewBody } from '../../utils';
import { DEFAULT_INITIAL_STATE } from '../engine-state';
import type { DataTableApi } from '../../types/api.types';
import type { EngineApiContext } from './context';

export function installLayoutApi<T extends Record<string, any>>(api: DataTableApi<T>, ctx: EngineApiContext<T>): void {
    const { activeViewIdRef, controlledDensity, dispatch, layoutControllerRef, enablePagination, initialDensity, initialRowPinning, initialStateConfig, onActiveViewChangeRef, onColumnOrderChangeRef, onColumnPinningChangeRef, onColumnSizingChangeRef, onColumnVisibilityChangeRef, onRowPinningChangeRef, onRowGroupingChangeRef, onSortingChangeRef, onViewsChangeRef, resetAllAndReload, savedViewsRef, setViewsFile, tableContainerRef, tableRef, uiRef, viewsControlledRef } = ctx;
    // Density is captured only when the engine owns it (omit when controlled — the
    // engine can't restore a controlled density prop, so a view must not claim to).
    // The table state plus the pivot, which lives in the grid's own state (TanStack has no pivot)
    // and the person's own hidden columns (the table's also hold those with no room).
    const currentLayoutState = () => ({ ...tableRef.current.getState(), columnVisibility: uiRef.current.columnVisibility, pivot: uiRef.current.pivot });
    const snapshotDensity = () => (controlledDensity !== undefined ? undefined : uiRef.current.density);
    api.layout = {
        saveLayout: () => buildViewSnapshot(currentLayoutState(), snapshotDensity()),
        restoreLayout: (layout) => {
            if (layout.columnVisibility) {
                dispatch({ type: 'SET_COLUMN_VISIBILITY', payload: layout.columnVisibility });
                onColumnVisibilityChangeRef.current?.(layout.columnVisibility);
            }
            if (layout.columnOrder) {
                dispatch({ type: 'SET_COLUMN_ORDER', payload: layout.columnOrder });
                onColumnOrderChangeRef.current?.(layout.columnOrder);
            }
            if (layout.columnSizing) {
                dispatch({ type: 'SET_COLUMN_SIZING', payload: layout.columnSizing });
                onColumnSizingChangeRef.current?.(layout.columnSizing);
            }
            if (layout.columnPinning) {
                dispatch({ type: 'SET_COLUMN_PINNING', payload: layout.columnPinning });
                onColumnPinningChangeRef.current?.(layout.columnPinning);
            }
            if (layout.rowPinning) {
                dispatch({ type: 'SET_ROW_PINNING', payload: layout.rowPinning });
                onRowPinningChangeRef.current?.(layout.rowPinning);
            }
            if (layout.pivot !== undefined) dispatch({ type: 'SET_PIVOT', payload: layout.pivot });
            if (layout.grouping) {
                dispatch({ type: 'SET_GROUPING', payload: layout.grouping });
                onRowGroupingChangeRef.current?.(layout.grouping);
            }
            if (layout.globalFilter !== undefined) dispatch({ type: 'SET_GLOBAL_FILTER_RESET_PAGE', payload: layout.globalFilter });
            if (layout.columnFilter) dispatch({ type: 'SET_COLUMN_FILTER', payload: layout.columnFilter });
            if (layout.sorting) {
                const cleaned = layout.sorting.filter((s: any) => s?.id);
                onSortingChangeRef.current?.(cleaned);
                dispatch({ type: 'SET_SORTING_RESET_PAGE', payload: cleaned });
            }
            // Inert when density is controlled (a controlled prop wins at render).
            if (layout.density) dispatch({ type: 'SET_DENSITY', payload: layout.density });
            // Pagination LAST: the *_RESET_PAGE dispatches above force pageIndex→0, so
            // restoring the saved page must come after them or it gets clobbered.
            if (layout.pagination && enablePagination) dispatch({ type: 'SET_PAGINATION', payload: layout.pagination });
        },
        // Layout-only reset of a configurable subset — never reloads data. Backs the
        // toolbar "Reset layout" button. `api.*` namespaces are all populated on this
        // same `api` object before any handler fires, so referencing them here is safe.
        reset: (actions?: ResetLayoutAction[]) => {
            const acts = actions && actions.length ? actions : DEFAULT_RESET_ACTIONS;
            if (acts.includes('columnOrder')) api.columnOrdering.resetColumnOrder();
            if (acts.includes('columnPinning')) api.columnPinning.resetColumnPinning();
            if (acts.includes('columnSizing')) api.columnResizing.resetColumnSizing();
            if (acts.includes('columnVisibility')) api.columnVisibility.resetColumnVisibility();
            if (acts.includes('rowPinning')) api.rowPinning.resetRowPinning();
            if (acts.includes('grouping')) api.grouping.setGrouping(initialStateConfig.grouping ?? []);
            if (acts.includes('filters')) api.filtering.clearAllFilters();
            if (acts.includes('sorting')) api.sorting.resetSorting();
            if (acts.includes('pagination')) api.pagination.resetPagination?.();
        },
        resetLayout: () => {
            // The column parts through their own resets, so their change callbacks fire too.
            api.columnVisibility.resetColumnVisibility();
            api.columnOrdering.resetColumnOrder();
            api.columnResizing.resetColumnSizing();
            api.columnPinning.resetColumnPinning();
            dispatch({ type: 'SET_ROW_PINNING', payload: initialRowPinning });
            dispatch({ type: 'SET_GROUPING', payload: initialStateConfig.grouping ?? [] });
            dispatch({ type: 'SET_PIVOT', payload: initialStateConfig.pivot ?? null });
            dispatch({ type: 'SET_GLOBAL_FILTER_RESET_PAGE', payload: '' });
            dispatch({ type: 'SET_COLUMN_FILTER', payload: (initialStateConfig.columnFilter || DEFAULT_INITIAL_STATE.columnFilter) as ColumnFilterState });
            dispatch({ type: 'SET_SORTING_RESET_PAGE', payload: initialStateConfig.sorting || [] });
            dispatch({ type: 'SET_PAGINATION', payload: initialStateConfig.pagination || { pageIndex: 0, pageSize: 10 } });
            dispatch({ type: 'SET_DENSITY', payload: initialDensity });
        },
        resetAll: () => {
            api.layout.resetLayout();
            resetAllAndReload();
        },
        // The Layout control's one saved layout (state + rules in core/use-layout-save.ts).
        save: () => layoutControllerRef.current?.save(),
        discard: () => layoutControllerRef.current?.discard(),
        restoreOriginal: () => layoutControllerRef.current?.restoreOriginal(),
        isDirty: () => !!layoutControllerRef.current?.dirty,
        getSavedLayout: () => layoutControllerRef.current!.baseline,
        getSaveStatus: () => layoutControllerRef.current?.status ?? 'idle',
        scrollToTop: () => scrollGridToTop(tableContainerRef.current),
        getGridWidth: () => tableContainerRef.current?.clientWidth ?? null,
    };

    // Saved/named views — thin wrapper over api.layout (capture/restore the full
    // layout). Commits to the controlled callbacks or the built-in viewsFile state.
    // Passing the SAME views ref when only the active id changes avoids a spurious
    // onViewsChange in controlled mode.
    const newViewId = () => `view-${Math.random().toString(36).slice(2, 10)}`;
    const commitViewsState = (nextViews: SavedView[], nextActiveId: string | null) => {
        const viewsChanged = nextViews !== savedViewsRef.current;
        const activeChanged = nextActiveId !== activeViewIdRef.current;
        if (viewsControlledRef.current) {
            if (viewsChanged) onViewsChangeRef.current?.(nextViews);
            if (activeChanged) onActiveViewChangeRef.current?.(nextActiveId);
        } else {
            setViewsFile({ version: 1, views: nextViews, activeViewId: nextActiveId });
        }
    };
    api.views = {
        listViews: () => savedViewsRef.current,
        getActiveViewId: () => activeViewIdRef.current,
        getActiveView: () => savedViewsRef.current.find((v) => v.id === activeViewIdRef.current) ?? null,
        saveView: (name) => {
            const view: SavedView = { id: newViewId(), name, state: api.layout.saveLayout() as ViewBody, createdAt: Date.now() };
            commitViewsState([...savedViewsRef.current, view], view.id);
            return view;
        },
        updateView: (id) => {
            const body = api.layout.saveLayout() as ViewBody;
            commitViewsState(
                savedViewsRef.current.map((v) => (v.id === id ? { ...v, state: body, updatedAt: Date.now() } : v)),
                activeViewIdRef.current,
            );
        },
        applyView: (id) => {
            const view = savedViewsRef.current.find((v) => v.id === id);
            if (!view) return;
            // A view saved without grouping means "not grouped": clear any current grouping.
            api.layout.restoreLayout({ grouping: [], pivot: null, ...view.state });
            commitViewsState(savedViewsRef.current, id); // only the active id changes
        },
        renameView: (id, name) => {
            commitViewsState(savedViewsRef.current.map((v) => (v.id === id ? { ...v, name } : v)), activeViewIdRef.current);
        },
        deleteView: (id) => {
            const wasActive = activeViewIdRef.current === id;
            commitViewsState(savedViewsRef.current.filter((v) => v.id !== id), wasActive ? null : activeViewIdRef.current);
            if (wasActive) api.layout.resetLayout(); // deleting the active view → back to Default
        },
        resetView: () => {
            api.layout.resetLayout();
            commitViewsState(savedViewsRef.current, null);
        },
        isDirty: () => {
            const active = savedViewsRef.current.find((v) => v.id === activeViewIdRef.current);
            if (!active) return false; // no active saved view → nothing to be dirty against
            return !sameViewBody(buildViewSnapshot(currentLayoutState(), snapshotDensity()), active.state);
        },
    };
}
