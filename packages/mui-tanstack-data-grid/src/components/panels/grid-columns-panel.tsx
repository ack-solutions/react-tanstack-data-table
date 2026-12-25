/**
 * `<GridColumnsPanel apiRef={apiRef} />` — the toolbar's Columns panel (show / hide, drag to
 * reorder, pin) as a standalone component you can place anywhere, e.g. a sidebar. It reads
 * and writes the grid through `apiRef`, so it stays in sync with the toolbar and the grid.
 */
import type { SxProps, Theme } from '@mui/material/styles';
import type { ReactElement, RefObject } from 'react';

import type { DataTableApi } from '../../types/api.types';
import { GridColumnsPanelRoot } from '../grid/styled';
import { joinClassNames } from '../grid/slot-utils';
import { dataTableClasses } from '../../theme/classes';
import { ColumnsPanelContent } from '../toolbar/columns-panel';
import { useGridApi } from './use-grid-api';

export interface GridColumnsPanelProps<T extends Record<string, any> = Record<string, any>> {
    /** The `apiRef` you passed to `<DataTable>`. */
    apiRef: RefObject<DataTableApi<T> | null>;
    /** `false` hides the show / hide toggles. Off anyway when the grid has column hiding off. */
    enableColumnVisibility?: boolean;
    /** `false` hides the pin buttons. Off anyway when the grid has column pinning off. */
    enableColumnPinning?: boolean;
    /** `false` turns off drag-to-reorder. Off anyway when the grid has column reordering off. */
    enableColumnReordering?: boolean;
    /** Shows a Done button that calls this (e.g. to close the drawer the panel sits in). */
    onDone?: () => void;
    className?: string;
    sx?: SxProps<Theme>;
}

export function GridColumnsPanel<T extends Record<string, any> = Record<string, any>>(props: GridColumnsPanelProps<T>): ReactElement | null {
    const { apiRef, onDone, className, sx } = props;
    const api = useGridApi(apiRef);
    if (!api) return null;
    const table = api.table.getTable();
    // The grid only controls a piece of state when that feature is on, so the controlled
    // state keys tell which features the grid has.
    const controlled = table.options.state ?? {};
    const has = (key: string, prop: boolean | undefined) => key in controlled && prop !== false;
    return (
        <GridColumnsPanelRoot className={joinClassNames(dataTableClasses.columnsPanel, className)} sx={sx}>
            <ColumnsPanelContent
                table={table}
                api={api}
                locale={api.state.getLocaleText()}
                columnOrder={table.getState().columnOrder ?? []}
                enableColumnVisibility={has('columnVisibility', props.enableColumnVisibility)}
                enableColumnPinning={has('columnPinning', props.enableColumnPinning)}
                enableColumnReordering={has('columnOrder', props.enableColumnReordering)}
                onDone={onDone}
            />
        </GridColumnsPanelRoot>
    );
}
