/**
 * The TanStack Table v9 features the grid registers — one module-level object, because
 * `useTable` captures its features when the table is created. Every feature and row model
 * is always registered; the grid switches them on and off through options (`manualPagination`,
 * `enableGrouping`, …), as it did with v8's conditional row-model options.
 *
 * TanStack's own row-selection feature is NOT registered: the grid's `gridSelectionFeature`
 * (page vs all, include / exclude) replaces it.
 */
import {
    aggregationFns,
    columnFacetingFeature,
    columnFilteringFeature,
    columnGroupingFeature,
    columnOrderingFeature,
    columnPinningFeature,
    columnResizingFeature,
    columnSizingFeature,
    columnVisibilityFeature,
    createExpandedRowModel,
    createFacetedRowModel,
    createFacetedUniqueValues,
    createGroupedRowModel,
    createPaginatedRowModel,
    createSortedRowModel,
    filterFns,
    globalFilteringFeature,
    rowAggregationFeature,
    rowExpandingFeature,
    rowPaginationFeature,
    rowPinningFeature,
    rowSortingFeature,
    sortFns,
    tableFeatures,
} from '@tanstack/react-table';
import type { Cell, CellData, Column, Header, Row, RowData, Table } from '@tanstack/react-table';

import { ColumnFilterFeature, createCombinedFilteredRowModel, createGroupEmptyLastSortedRowModel, gridCompatFeature, SelectionFeature } from '../features';

export const gridFeatures = tableFeatures({
    columnFacetingFeature,
    columnFilteringFeature,
    globalFilteringFeature,
    columnGroupingFeature,
    rowAggregationFeature,
    columnOrderingFeature,
    columnPinningFeature,
    columnSizingFeature,
    columnResizingFeature,
    columnVisibilityFeature,
    rowExpandingFeature,
    rowPaginationFeature,
    rowPinningFeature,
    rowSortingFeature,
    gridSelectionFeature: SelectionFeature,
    gridColumnFilterFeature: ColumnFilterFeature,
    gridCompatFeature,
    filteredRowModel: createCombinedFilteredRowModel(),
    sortedRowModel: createGroupEmptyLastSortedRowModel() as ReturnType<typeof createSortedRowModel>,
    groupedRowModel: createGroupedRowModel(),
    expandedRowModel: createExpandedRowModel(),
    paginatedRowModel: createPaginatedRowModel(),
    facetedRowModel: createFacetedRowModel(),
    facetedUniqueValues: createFacetedUniqueValues(),
    sortFns,
    filterFns,
    aggregationFns,
});

/** The grid's feature set (the `TFeatures` type argument TanStack v9 types take first). */
export type GridFeatures = typeof gridFeatures;
/** The grid's TanStack table. */
export type TableOf<TData extends RowData = any> = Table<GridFeatures, TData>;
/** A row of the grid's table. */
export type RowOf<TData extends RowData = any> = Row<GridFeatures, TData>;
/** A column of the grid's table. */
export type ColumnOf<TData extends RowData = any, TValue extends CellData = unknown> = Column<GridFeatures, TData, TValue>;
/** A header of the grid's table. */
export type HeaderOf<TData extends RowData = any, TValue extends CellData = unknown> = Header<GridFeatures, TData, TValue>;
/** A cell of the grid's table. */
export type CellOf<TData extends RowData = any, TValue extends CellData = unknown> = Cell<GridFeatures, TData, TValue>;
