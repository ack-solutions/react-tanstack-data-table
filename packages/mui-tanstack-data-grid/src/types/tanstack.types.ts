/**
 * The TanStack Table types that surface in this package's public API, bound to the grid's
 * feature set. TanStack v9 types take a features type first (`Row<TFeatures, TData>`); these
 * keep the 1.x shapes (`ColumnDef<User>`, `Row<User>`), so apps import them from the grid and
 * never spell out the features.
 */
import type { CellData, ColumnDef as TanStackColumnDef, RowData } from '@tanstack/react-table';

import type { GridFeatures, RowOf, TableOf } from '../core/grid-features';

export type {
    SortingState,
    ColumnOrderState,
    ColumnVisibilityState,
    ColumnSizingState,
    PaginationState,
    ExpandedState,
    RowSelectionState,
    Updater,
} from '@tanstack/react-table';

/** 1.x name of `ColumnVisibilityState`. */
export type { ColumnVisibilityState as VisibilityState } from '@tanstack/react-table';

export type { GridFeatures, TableOf, RowOf, ColumnOf, HeaderOf, CellOf } from '../core/grid-features';

/** A column definition: TanStack's options plus the grid's (`type`, `align`, `valueGetter`, …). */
export type ColumnDef<TData extends RowData, TValue extends CellData = unknown> = TanStackColumnDef<GridFeatures, TData, TValue>;

/** A row of the grid. */
export type Row<TData extends RowData> = RowOf<TData>;

/** The grid's TanStack table instance (`apiRef.current.table.getTable()`). */
export type TanStackTable<TData extends RowData> = TableOf<TData>;

/**
 * Pinned column ids. The grid keeps 1.x's `left` / `right` (TanStack v9 says `start` / `end`
 * and the grid maps between them), so saved layouts and views carry over unchanged.
 */
export interface ColumnPinningState {
    left?: string[];
    right?: string[];
}
