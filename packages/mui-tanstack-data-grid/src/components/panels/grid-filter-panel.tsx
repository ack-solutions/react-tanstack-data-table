/**
 * `<GridFilterPanel apiRef={apiRef} />` — the toolbar's Filter panel (rule builder, AND / OR,
 * Apply) as a standalone component you can place anywhere, e.g. a sidebar. It edits the grid's
 * own filter state through `apiRef`, so it stays in sync with the toolbar's Filter button.
 * Renders nothing when the grid has `enableColumnFilter` off.
 */
import type { SxProps, Theme } from '@mui/material/styles';
import type { ComponentType, ReactElement, RefObject } from 'react';

import type { DataTableApi } from '../../types/api.types';
import { FilterPanelContent } from '../filters/filter-panel-content';
import { GridFilterPanelRoot } from '../grid/styled';
import { joinClassNames } from '../grid/slot-utils';
import { dataTableClasses } from '../../theme/classes';
import { useGridApi } from './use-grid-api';

export interface GridFilterPanelProps<T extends Record<string, any> = Record<string, any>> {
    /** The `apiRef` you passed to `<DataTable>`. */
    apiRef: RefObject<DataTableApi<T> | null>;
    /** The panel title. Default: `localeText.filterTitle`. */
    heading?: string;
    /** Called after Apply / Clear all (e.g. to close the drawer the panel sits in). */
    onDone?: () => void;
    /**
     * Only the rules, for a host with its own title and buttons: no heading, no Apply / Clear all, and no
     * frame or padding. The host applies them, e.g. with `api.filtering.setColumnFilters(state, true)`.
     */
    embedded?: boolean;
    addFilterIcon?: ComponentType<any>;
    removeFilterIcon?: ComponentType<any>;
    className?: string;
    sx?: SxProps<Theme>;
}

const EMBEDDED_ROOT = { p: 0, border: 'none', borderRadius: 0, backgroundColor: 'transparent' } as const;

export function GridFilterPanel<T extends Record<string, any> = Record<string, any>>(props: GridFilterPanelProps<T>): ReactElement | null {
    const { apiRef, heading, onDone, embedded = false, addFilterIcon, removeFilterIcon, className, sx } = props;
    const api = useGridApi(apiRef);
    if (!api) return null;
    const table: any = api.table.getTable();
    if (!table.options.enableAdvanceColumnFilter) return null;
    return (
        <GridFilterPanelRoot
            className={joinClassNames(dataTableClasses.filterPanel, className)}
            sx={[embedded ? EMBEDDED_ROOT : null, ...(Array.isArray(sx) ? sx : [sx])]}
            data-embedded={embedded ? '' : undefined}
        >
            <FilterPanelContent
                table={table}
                locale={api.state.getLocaleText()}
                heading={heading}
                addFilterIcon={addFilterIcon}
                clearIcon={removeFilterIcon}
                onDone={onDone}
                embedded={embedded}
            />
        </GridFilterPanelRoot>
    );
}
