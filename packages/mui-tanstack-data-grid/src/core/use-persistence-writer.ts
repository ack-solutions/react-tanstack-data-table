/**
 * Persistence writer: saves the whitelisted layout state, and the built-in saved-views list,
 * to storage under `dt:<stateKey>` whenever they change (debounced). Reading happens once in
 * useDataTable when it seeds its state. Moved out of useDataTable unchanged.
 */
import type { TableOf } from '../types/tanstack.types';
import { useEffect, useMemo, useRef } from 'react';

import type { DataTableDensity } from '../theme/tokens';
import type { DataTableProps } from '../types/data-table.types';
import type { TableState } from '../types/state.types';
import type { SavedViewsFile } from '../types/views.types';
import { DEFAULT_PERSIST_KEYS, writePersistedState, writePersistedViews, type resolveStorage } from '../utils';
import type { Ref } from './api/context';
import type { EngineUIState } from './engine-state';

export interface PersistenceWriterOptions<T extends Record<string, any>> {
    stateKey: string | undefined;
    persistStorage: ReturnType<typeof resolveStorage>;
    persist: DataTableProps<T>['persist'];
    table: TableOf<T>;
    ui: EngineUIState;
    uiRef: Ref<EngineUIState>;
    controlledDensity: DataTableDensity | undefined;
    viewsControlled: boolean;
    viewsFile: SavedViewsFile;
}

export function usePersistenceWriter<T extends Record<string, any>>(options: PersistenceWriterOptions<T>): void {
    const { stateKey, persistStorage, persist, table, ui, uiRef, controlledDensity, viewsControlled, viewsFile } = options;
// Persistence: write the whitelisted state to storage on change (debounced).
const persistInclude = useMemo(() => persist?.include ?? DEFAULT_PERSIST_KEYS, [persist]);
// Only react to expansion changes when expansion is actually persisted, so a tree
// grid that didn't opt in doesn't re-write storage on every expand/collapse.
const persistsExpanded = persistInclude.includes('expanded');
const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
useEffect(() => {
    if (!stateKey || !persistStorage) return;
    const live = table.getState();
    const snapshot: Partial<TableState> = {
        sorting: live.sorting,
        pagination: live.pagination,
        globalFilter: live.globalFilter,
        columnFilter: live.columnFilter,
        columnVisibility: live.columnVisibility,
        columnSizing: live.columnSizing,
        columnOrder: live.columnOrder,
        columnPinning: live.columnPinning,
        rowPinning: live.rowPinning,
        grouping: live.grouping,
        pivot: uiRef.current.pivot,
        density: controlledDensity ?? uiRef.current.density,
        // ExpandedState is `true | Record` — persist faithfully (true = expand-all).
        expanded: live.expanded,
    };
    if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    persistTimerRef.current = setTimeout(() => {
        writePersistedState(persistStorage, stateKey, snapshot, persistInclude);
    }, persist?.debounceMs ?? 300);
    return () => { if (persistTimerRef.current) clearTimeout(persistTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
}, [stateKey, persistStorage, persistInclude, table, ui.sorting, ui.pagination, ui.globalFilter, ui.columnFilter, ui.columnVisibility, ui.columnSizing, ui.columnOrder, ui.columnPinning, ui.rowPinning, ui.grouping, ui.pivot, ui.density, persistsExpanded ? ui.expanded : 0]);

// Persist the built-in (uncontrolled) saved-views list under dt:<stateKey>:views.
const viewsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
useEffect(() => {
    if (viewsControlled || !stateKey || !persistStorage) return;
    if (viewsTimerRef.current) clearTimeout(viewsTimerRef.current);
    viewsTimerRef.current = setTimeout(() => {
        writePersistedViews(persistStorage, stateKey, viewsFile);
    }, persist?.debounceMs ?? 300);
    return () => { if (viewsTimerRef.current) clearTimeout(viewsTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
}, [viewsControlled, stateKey, persistStorage, viewsFile]);
}
