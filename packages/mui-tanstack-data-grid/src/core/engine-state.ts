/**
 * The engine's UI state: its shape, defaults, and reducer. Everything a user can change
 * through the grid (sorting, pages, filters, selection, column layout, density) lives here.
 */
import type { ColumnPinningState } from '../types/tanstack.types';
import type { ColumnOrderState, RowPinningState, SortingState } from '@tanstack/react-table';

import type { DataTableDensity } from '../theme/tokens';
import type { ColumnFilterState } from '../types/filter.types';
import type { SelectionState } from '../types/selection.types';
import type { PivotModel } from '../types/state.types';

export const DEFAULT_INITIAL_STATE = {
    sorting: [] as SortingState,
    pagination: { pageIndex: 0, pageSize: 10 },
    selectionState: { ids: [], type: 'include' } as SelectionState,
    globalFilter: '',
    expanded: {} as Record<string, boolean>,
    columnOrder: [] as ColumnOrderState,
    columnPinning: { left: [], right: [] } as ColumnPinningState,
    rowPinning: { top: [], bottom: [] } as RowPinningState,
    grouping: [] as string[],
    pivot: null as PivotModel | null,
    columnVisibility: {} as Record<string, boolean>,
    columnSizing: {} as Record<string, number>,
    columnFilter: {
        filters: [],
        logic: 'AND',
        pendingFilters: [],
        pendingLogic: 'AND',
    } as ColumnFilterState,
};

export interface EngineUIState {
    sorting: SortingState;
    pagination: { pageIndex: number; pageSize: number };
    globalFilter: string;
    selectionState: SelectionState;
    columnFilter: ColumnFilterState;
    expanded: boolean | Record<string, boolean>;
    density: DataTableDensity;
    columnOrder: ColumnOrderState;
    columnPinning: ColumnPinningState;
    rowPinning: RowPinningState;
    grouping: string[];
    pivot: PivotModel | null;
    columnVisibility: Record<string, boolean>;
    columnSizing: Record<string, number>;
}

export type EngineAction =
    | { type: 'SET_SORTING_RESET_PAGE'; payload: SortingState }
    | { type: 'SET_PAGINATION'; payload: { pageIndex: number; pageSize: number } }
    | { type: 'SET_GLOBAL_FILTER_RESET_PAGE'; payload: string }
    | { type: 'SET_SELECTION'; payload: SelectionState }
    | { type: 'SET_COLUMN_FILTER'; payload: ColumnFilterState }
    | { type: 'SET_COLUMN_FILTER_RESET_PAGE'; payload: ColumnFilterState }
    | { type: 'SET_EXPANDED'; payload: Record<string, boolean> }
    | { type: 'SET_DENSITY'; payload: DataTableDensity }
    | { type: 'SET_COLUMN_ORDER'; payload: ColumnOrderState }
    | { type: 'SET_COLUMN_PINNING'; payload: ColumnPinningState }
    | { type: 'SET_ROW_PINNING'; payload: RowPinningState }
    | { type: 'SET_GROUPING'; payload: string[] }
    | { type: 'SET_PIVOT'; payload: PivotModel | null }
    | { type: 'SET_COLUMN_VISIBILITY'; payload: Record<string, boolean> }
    | { type: 'SET_COLUMN_SIZING'; payload: Record<string, number> }
    | { type: 'RESET_ALL'; payload: Partial<EngineUIState> }
    | { type: 'RESTORE_LAYOUT'; payload: Partial<EngineUIState> };

export function uiReducer(state: EngineUIState, action: EngineAction): EngineUIState {
    switch (action.type) {
        case 'SET_SORTING_RESET_PAGE':
            return { ...state, sorting: action.payload, pagination: { pageIndex: 0, pageSize: state.pagination.pageSize } };
        case 'SET_PAGINATION':
            return { ...state, pagination: action.payload };
        case 'SET_GLOBAL_FILTER_RESET_PAGE':
            return { ...state, globalFilter: action.payload, pagination: { pageIndex: 0, pageSize: state.pagination.pageSize } };
        case 'SET_SELECTION':
            return { ...state, selectionState: action.payload };
        case 'SET_COLUMN_FILTER':
            return { ...state, columnFilter: action.payload };
        case 'SET_COLUMN_FILTER_RESET_PAGE':
            return { ...state, columnFilter: action.payload, pagination: { pageIndex: 0, pageSize: state.pagination.pageSize } };
        case 'SET_EXPANDED':
            return { ...state, expanded: action.payload };
        case 'SET_DENSITY':
            return { ...state, density: action.payload };
        case 'SET_PIVOT':
            return { ...state, pivot: action.payload, pagination: { pageIndex: 0, pageSize: state.pagination.pageSize } };
        case 'SET_COLUMN_ORDER':
            return { ...state, columnOrder: action.payload };
        case 'SET_COLUMN_PINNING':
            return { ...state, columnPinning: action.payload };
        case 'SET_ROW_PINNING':
            return { ...state, rowPinning: action.payload };
        case 'SET_GROUPING':
            // A new grouping changes what the pages contain: back to page 1.
            return { ...state, grouping: action.payload, pagination: { pageIndex: 0, pageSize: state.pagination.pageSize } };
        case 'SET_COLUMN_VISIBILITY':
            return { ...state, columnVisibility: action.payload };
        case 'SET_COLUMN_SIZING':
            return { ...state, columnSizing: action.payload };
        case 'RESTORE_LAYOUT':
        case 'RESET_ALL':
            return { ...state, ...action.payload };
        default:
            return state;
    }
}
