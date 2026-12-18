/**
 * Custom Selection feature for TanStack Table v9.
 *
 * Advanced selection (page vs all, include/exclude semantics). Replaces TanStack's own
 * row-selection feature, which the grid doesn't register. State lives in the
 * `selectionState` atom; the logic is unchanged from 1.x.
 */
import { functionalUpdate, makeStateUpdater } from '@tanstack/react-table';
import type { Row, RowData, TableFeature, TableFeatures, Updater } from '@tanstack/react-table';

import type { SelectionState, SelectMode } from '../types/selection.types';

export type IsRowSelectableFunction<T extends Record<string, any> = any> = (params: { row: T; id: string }) => boolean;

export interface SelectionOptions {
    enableAdvanceSelection?: boolean;
    selectMode?: SelectMode;
    isRowSelectable?: IsRowSelectableFunction;
    onSelectionStateChange?: (updater: Updater<SelectionState>) => void;
}

export interface SelectionTableState {
    selectionState: SelectionState;
}

declare module '@tanstack/react-table' {
    interface Plugins {
        gridSelectionFeature: TableFeature;
    }
    interface TableState_FeatureMap {
        gridSelectionFeature: SelectionTableState;
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    interface TableOptions_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
        gridSelectionFeature: SelectionOptions;
    }
    interface Table_FeatureMap<in out TFeatures extends TableFeatures, in out TData extends RowData> {
        gridSelectionFeature: SelectionInstance<TFeatures, TData>;
    }
}

export interface SelectionInstance<TFeatures extends TableFeatures, TData extends RowData> {
    setSelectionState: (updater: Updater<SelectionState>) => void;
    /**
     * The header checkbox: no argument toggles; `true` / `false` select / deselect. Same
     * signature as TanStack's own, so the two declarations merge (a narrower one broke
     * type-checking for apps with `skipLibCheck: false`).
     */
    toggleAllRowsSelected: (value?: boolean) => void;
    toggleRowSelected: (rowId: string) => void;
    selectRow: (rowId: string) => void;
    deselectRow: (rowId: string) => void;
    selectAll: () => void;
    /** Every row the grid's filters leave, on every page, as `{ ids: [], type: 'exclude' }`, in either mode. */
    selectAllMatching: () => void;
    deselectAll: () => void;
    getIsAllRowsSelected: () => boolean;
    getIsSomeRowsSelected: () => boolean;
    /** Page mode: whether any row on the current page is selected (drives the header checkbox). */
    getIsSomePageRowsSelected: () => boolean;
    getIsRowSelected: (rowId: string) => boolean;
    getSelectionState: () => SelectionState;
    getSelectedCount: () => number;
    getSelectedRows: () => Row<TFeatures, TData>[];
    getSelectedRowIds: () => string[];
    canSelectRow: (rowId: string) => boolean;
    /** Select several rows at once (one state update). Respects `isRowSelectable`. */
    selectRows: (rowIds: string[]) => void;
    /** Deselect several rows at once (one state update). */
    deselectRows: (rowIds: string[]) => void;
}

export const SelectionFeature: TableFeature = {
    getInitialState: (state: any) => ({
        selectionState: { ids: [], type: 'include', selectMode: 'page' },
        ...state,
    }),

    getDefaultTableOptions: (table: any) => ({
        enableAdvanceSelection: true,
        selectMode: 'page',
        onSelectionStateChange: makeStateUpdater('selectionState' as any, table),
    }) as any,

    // Internals use `any`: the table's type depends on the features registered with it.
    constructTableAPIs: (table: any): void => {
        type AnyRow = Row<any, any>;
        // Row grouping: group rows are never selected themselves — a group stands for its rows.
        const isGrouping = () => (table.atoms.grouping?.get()?.length ?? 0) > 0;
        const leafRows = (rows: AnyRow[]): AnyRow[] => {
            const out: AnyRow[] = [];
            for (const row of rows) {
                if ((row as any).getIsGrouped?.()) out.push(...row.getLeafRows().filter((r: AnyRow) => !(r as any).getIsGrouped?.()));
                else out.push(row);
            }
            return out;
        };

        const getRowsForSelection = () => {
            if (table.options.manualPagination) {
                return table.getRowModel().rows;
            }
            // Grouped: every underlying row (the filtered rows before grouping), including those
            // inside collapsed groups.
            if (isGrouping()) return table.getFilteredRowModel().rows;
            return table.getPrePaginatedRowModel?.().rows || table.getRowModel().rows;
        };

        // Total rows for `selectMode="all"`: the underlying rows when grouped (group rows excluded).
        const totalRowCount = () => (isGrouping() && !table.options.manualPagination ? getRowsForSelection().length : table.getRowCount());

        // The rows "on this page": a visible group counts as all of its rows.
        const getPageRows = () => leafRows(table.getPaginatedRowModel?.()?.rows || table.getRowModel().rows);
        const getSelectablePageIds = () => getPageRows().filter((row) => table.canSelectRow(row.id)).map((row) => row.id);

        // `ids` is checked once per row per render, so look it up in a Set (rebuilt only when
        // the ids array changes) instead of `Array.includes` — O(1) per row, not O(selected).
        let idCache: { ids: string[] | null; set: Set<string> } = { ids: null, set: new Set() };
        const getIdSet = (state: SelectionState): Set<string> => {
            if (idCache.ids !== state.ids) idCache = { ids: state.ids, set: new Set(state.ids) };
            return idCache.set;
        };

        // Add / remove a batch of ids without touching the rest of the selection.
        const selectIds = (ids: string[]) =>
            table.setSelectionState((old: SelectionState) => {
                if (old.type === 'exclude') {
                    const remove = new Set(ids);
                    return { ...old, ids: old.ids.filter((id) => !remove.has(id)) };
                }
                const have = new Set(old.ids);
                const add = ids.filter((id) => !have.has(id));
                return add.length ? { ...old, ids: [...old.ids, ...add] } : old;
            });
        const deselectIds = (ids: string[]) =>
            table.setSelectionState((old: SelectionState) => {
                if (old.type === 'exclude') {
                    const have = new Set(old.ids);
                    const add = ids.filter((id) => !have.has(id));
                    return add.length ? { ...old, ids: [...old.ids, ...add] } : old;
                }
                const remove = new Set(ids);
                return { ...old, ids: old.ids.filter((id) => !remove.has(id)) };
            });

        table.setSelectionState = (updater: Updater<SelectionState>) => {
            if (!table.options.enableAdvanceSelection) return;
            const safeUpdater: Updater<SelectionState> = (old) => functionalUpdate(updater, old);
            return table.options.onSelectionStateChange?.(safeUpdater);
        };

        table.selectRow = (rowId: string) => {
            if (!table.options.enableAdvanceSelection) return;
            if (!table.canSelectRow(rowId)) return;
            table.setSelectionState((old: SelectionState) => {
                if (old.type === 'exclude') {
                    return { ...old, ids: old.ids.filter((id) => id !== rowId) };
                }
                const newIds = old.ids.includes(rowId) ? old.ids : [...old.ids, rowId];
                return { ...old, ids: newIds };
            });
        };

        table.deselectRow = (rowId: string) => {
            if (!table.options.enableAdvanceSelection) return;
            table.setSelectionState((old: SelectionState) => {
                if (old.type === 'exclude') {
                    const newIds = old.ids.includes(rowId) ? old.ids : [...old.ids, rowId];
                    return { ...old, ids: newIds };
                }
                return { ...old, ids: old.ids.filter((id) => id !== rowId) };
            });
        };

        table.toggleRowSelected = (rowId: string) => {
            if (!table.options.enableAdvanceSelection) return;
            if (table.getIsRowSelected(rowId)) table.deselectRow(rowId);
            else table.selectRow(rowId);
        };

        table.selectAll = () => {
            if (!table.options.enableAdvanceSelection) return;
            const selectMode = table.options.selectMode || 'page';
            if (selectMode === 'all') {
                table.setSelectionState((old: SelectionState) => ({ ...old, ids: [], type: 'exclude' }));
            } else {
                // Page mode: ADD this page's selectable rows. Rows picked on other pages stay
                // selected (this used to replace the whole selection with the current page).
                selectIds(getSelectablePageIds());
            }
        };

        // Clears every selected row on every page (the bulk bar's "Clear").
        table.deselectAll = () => {
            if (!table.options.enableAdvanceSelection) return;
            table.setSelectionState((old: SelectionState) => ({ ...old, ids: [], type: 'include' }));
        };

        // The header checkbox. In page mode it only adds/removes the current page's rows.
        table.toggleAllRowsSelected = (value?: boolean) => {
            if (!table.options.enableAdvanceSelection) return;
            const selectMode = table.options.selectMode || 'page';
            // An explicit `value` selects (true) or deselects (false); none toggles.
            const all = value === undefined ? table.getIsAllRowsSelected() : !value;
            if (selectMode === 'all') {
                if (all) table.deselectAll();
                else table.selectAll();
                return;
            }
            if (all) deselectIds(getSelectablePageIds());
            else table.selectAll();
        };

        table.getIsRowSelected = (rowId: string) => {
            const state = table.getSelectionState();
            const has = getIdSet(state).has(rowId);
            return state.type === 'exclude' ? !has : has;
        };

        table.getIsAllRowsSelected = () => {
            const state = table.getSelectionState();
            const selectMode = table.options.selectMode || 'page';
            if (selectMode === 'all') {
                const totalCount = totalRowCount();
                if (totalCount === 0) return false;
                return state.type === 'exclude' ? state.ids.length === 0 : state.ids.length === totalCount;
            }
            const selectableRows = getPageRows().filter((row) => table.canSelectRow(row.id));
            if (selectableRows.length === 0) return false;
            return selectableRows.every((row) => table.getIsRowSelected(row.id));
        };

        table.getIsSomeRowsSelected = () => {
            const state = table.getSelectionState();
            const selectMode = table.options.selectMode || 'page';
            if (selectMode === 'all' && state.type === 'exclude') {
                const totalCount = totalRowCount();
                return totalCount > 0 && state.ids.length < totalCount;
            }
            return state.ids.length > 0;
        };

        table.selectRows = (rowIds: string[]) => {
            if (!table.options.enableAdvanceSelection) return;
            selectIds(rowIds.filter((id) => table.canSelectRow(id)));
        };
        table.deselectRows = (rowIds: string[]) => {
            if (!table.options.enableAdvanceSelection) return;
            deselectIds(rowIds);
        };

        table.getIsSomePageRowsSelected = () => getPageRows().some((row) => table.getIsRowSelected(row.id));

        table.getSelectionState = (): SelectionState =>
            table.atoms.selectionState?.get() || { ids: [], type: 'include', selectMode: 'page' };

        // Every record but some: set by select-all in "all" mode, or by selectAllMatching() in page mode.
        table.selectAllMatching = () => {
            if (!table.options.enableAdvanceSelection) return;
            table.setSelectionState((old: SelectionState) => ({ ...old, ids: [], type: 'exclude' }));
        };

        table.getSelectedCount = () => {
            const state = table.getSelectionState();
            if (state.type === 'exclude') {
                const totalCount = totalRowCount();
                return Math.max(0, totalCount - state.ids.length);
            }
            return state.ids.length;
        };

        table.getSelectedRowIds = () => {
            const state = table.getSelectionState();
            if (state.type === 'exclude') return table.getSelectedRows().map((row: AnyRow) => row.id);
            return state.ids;
        };

        table.getSelectedRows = () => {
            const state = table.getSelectionState();
            const ids = getIdSet(state);
            const allRows = getRowsForSelection();
            return state.type === 'exclude'
                ? allRows.filter((row: AnyRow) => !ids.has(row.id))
                : allRows.filter((row: AnyRow) => ids.has(row.id));
        };

        table.canSelectRow = (rowId: string) => {
            if (!table.options.isRowSelectable) return true;
            // Look the row up across ALL loaded rows (by id, O(1)). This used to search only the
            // current page, so `api.selection.selectRow(id)` refused rows on other pages.
            const row = table.getCoreRowModel().rowsById[rowId] ?? table.getRowModel().rowsById?.[rowId];
            if (!row) return false;
            return table.options.isRowSelectable({ row: row.original, id: rowId });
        };
    },
};
