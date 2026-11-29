/**
 * <DataTable> — the public component.
 *
 * Merges theme `defaultProps`/`styleOverrides` via `useThemeProps` (so it themes
 * like any MUI component), runs the headless `useDataTable` engine, and renders
 * the div/CSS-Grid `GridView`. Pass `apiRef` to get the imperative handle.
 */
import { useThemeProps } from '@mui/material/styles';
import { useEffect, useLayoutEffect, type ReactNode } from 'react';

import { useDataTable } from '../core/use-data-table';
import type { DataTableProps } from '../types/data-table.types';
import { GridView } from './grid/grid-view';

/**
 * Map deprecated v1 prop names onto their current names (the new name wins when both are
 * set). These five were accepted by the types but silently ignored. The other aliases
 * (`tableSize`, `enableExpanding`, `onColumnFiltersChange`, …) are resolved in the engine.
 */
function resolveRenamedProps<T extends Record<string, any>>(p: DataTableProps<T>): DataTableProps<T> {
    if (
        p.bulkActions === undefined &&
        p.renderSubComponent === undefined &&
        p.enableHover === undefined &&
        p.enableStripes === undefined &&
        p.enableTableSizeControl === undefined
    ) {
        return p;
    }
    return {
        ...p,
        renderBulkActions: p.renderBulkActions ?? p.bulkActions,
        renderDetailPanel: p.renderDetailPanel ?? p.renderSubComponent,
        hover: p.hover ?? p.enableHover,
        striped: p.striped ?? p.enableStripes,
        enableDensitySelector: p.enableDensitySelector ?? p.enableTableSizeControl,
    };
}

// A layout effect runs before every passive effect in the commit, so `apiRef.current` is set
// by the time a component elsewhere (e.g. <GridColumnsPanel>) subscribes in its own effect.
// Plain useEffect on the server, where layout effects warn and never run.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

export function DataTable<T extends Record<string, any>>(inProps: DataTableProps<T>): ReactNode {
    const props = resolveRenamedProps(useThemeProps({ props: inProps, name: 'MuiTanstackDataGrid' }) as DataTableProps<T>);
    const engine = useDataTable<T>(props);

    useIsomorphicLayoutEffect(() => {
        if (props.apiRef) props.apiRef.current = engine.api;
    });

    return <GridView<T> engine={engine} {...props} />;
}
