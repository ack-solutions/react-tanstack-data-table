/**
 * `<GridFilterChips apiRef={apiRef} />` — the active-filter chips strip as a standalone
 * component you can place anywhere (above the grid, in a page header). It reads and edits the
 * grid's own filter state through `apiRef`, so it stays in sync with the toolbar's Filter
 * button and the built-in strip. Pass `externalFilters` to show the app's own filters too.
 * Renders nothing until the grid mounts, and nothing while there is no filter to show.
 */
import type { SxProps, Theme } from '@mui/material/styles';
import type { ComponentType, CSSProperties, ReactElement, RefObject } from 'react';

import type { DataTableApi } from '../../types/api.types';
import type { DataTableExternalFilter } from '../../types/data-table.types';
import { FilterChips } from '../toolbar/filter-chips';
import { useGridApi } from './use-grid-api';

export interface GridFilterChipsProps<T extends Record<string, any> = Record<string, any>> {
    /** The `apiRef` you passed to `<DataTable>`. */
    apiRef: RefObject<DataTableApi<T> | null>;
    /** The app's own filters, shown as outlined chips after the grid's. */
    externalFilters?: DataTableExternalFilter[];
    /** Icon for a chip's remove button. */
    clearIcon?: ComponentType<any>;
    className?: string;
    style?: CSSProperties;
    sx?: SxProps<Theme>;
}

const NONE: DataTableExternalFilter[] = [];

export function GridFilterChips<T extends Record<string, any> = Record<string, any>>(props: GridFilterChipsProps<T>): ReactElement | null {
    const { apiRef, externalFilters = NONE, clearIcon, className, style, sx } = props;
    const api = useGridApi(apiRef);
    if (!api) return null;
    const table: any = api.table.getTable();
    const enabled = !!table.options.enableAdvanceColumnFilter;
    const filters = enabled ? (table.getActiveColumnFilters?.() ?? []) : [];
    const logic = enabled ? (table.getColumnFilterState?.()?.logic ?? 'AND') : 'AND';
    return <FilterChips filters={filters} logic={logic} externalFilters={externalFilters} api={api} ClearIcon={clearIcon} className={className} style={style} sx={sx} />;
}
