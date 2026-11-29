/**
 * `apiRef` — row grouping (set / add / remove grouped columns, expand or collapse every group)
 * and pivoting (set / read the pivot model). Changes go through the same path as the column menu (callback + reducer).
 */
import type { DataTableApi } from '../../types/api.types';
import type { EngineApiContext } from './context';

export function installGroupingApi<T extends Record<string, any>>(api: DataTableApi<T>, ctx: EngineApiContext<T>): void {
    const { tableRef, uiRef, dispatch, onRowGroupingChangeRef, onPivotModelChangeRef } = ctx;

    api.pivot = {
        setPivotModel: (model) => {
            onPivotModelChangeRef.current?.(model);
            dispatch({ type: 'SET_PIVOT', payload: model });
        },
        getPivotModel: () => uiRef.current.pivot,
    };

    const commit = (next: string[]) => {
        const unique = next.filter((id, i) => id && next.indexOf(id) === i);
        onRowGroupingChangeRef.current?.(unique);
        dispatch({ type: 'SET_GROUPING', payload: unique });
    };

    api.grouping = {
        setGrouping: (columnIds) => commit(columnIds),
        groupByColumn: (columnId) => {
            const cur = uiRef.current.grouping;
            if (!cur.includes(columnId)) commit([...cur, columnId]);
        },
        ungroupColumn: (columnId) => commit(uiRef.current.grouping.filter((id) => id !== columnId)),
        clearGrouping: () => commit([]),
        getGrouping: () => [...uiRef.current.grouping],
        expandAllGroups: (expanded) => {
            const groupIds = tableRef.current
                .getGroupedRowModel()
                .flatRows.filter((r) => r.getIsGrouped())
                .map((r) => r.id);
            const cur = uiRef.current.expanded;
            // Keep any expanded detail panels; only the group rows change.
            const next: Record<string, boolean> = cur === true || cur === false ? {} : { ...cur };
            for (const id of groupIds) {
                if (expanded) next[id] = true;
                else delete next[id];
            }
            dispatch({ type: 'SET_EXPANDED', payload: next });
        },
    };
}
