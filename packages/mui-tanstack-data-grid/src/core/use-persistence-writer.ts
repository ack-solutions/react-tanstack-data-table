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
    /** The grid's default density: a density equal to it is not stored (#24). */
    defaultDensity?: DataTableDensity;
    viewsControlled: boolean;
    viewsFile: SavedViewsFile;
    /**
     * Manual layout saving: the SAVED layout, written in place of the live layout keys (so an
     * unsaved change never reaches storage). Undefined = write the live layout (auto).
     */
    layoutOverride?: Partial<TableState>;
    /** Told whether each state write succeeded (the Layout control's status). */
    onStateWrite?: (ok: boolean) => void;
}

export function usePersistenceWriter<T extends Record<string, any>>(options: PersistenceWriterOptions<T>): void {
    const { stateKey, persistStorage, persist, table, ui, uiRef, controlledDensity, defaultDensity, viewsControlled, viewsFile, layoutOverride, onStateWrite } = options;
    const onStateWriteRef = useRef(onStateWrite);
    onStateWriteRef.current = onStateWrite;
// Persistence: write the whitelisted state to storage on change (debounced).
const persistInclude = useMemo(() => persist?.include ?? DEFAULT_PERSIST_KEYS, [persist]);
// Only react to expansion changes when expansion is actually persisted, so a tree
// grid that didn't opt in doesn't re-write storage on every expand/collapse.
const persistsExpanded = persistInclude.includes('expanded');
const persistTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
// The write waiting for its debounce. Kept apart from the timer so a write scheduled less
// than `debounceMs` before unmount (or before the page is closed) is flushed, not dropped.
// A newer change replaces it, so an older pending write can never overwrite a reset.
const pendingWritesRef = useRef<{ state?: () => void; views?: () => void }>({});
useEffect(() => {
    const flush = () => {
        const pending = pendingWritesRef.current;
        pendingWritesRef.current = {};
        pending.state?.();
        pending.views?.();
    };
    if (typeof window !== 'undefined') window.addEventListener('pagehide', flush);
    return () => {
        if (typeof window !== 'undefined') window.removeEventListener('pagehide', flush);
        flush();
    };
}, []);
useEffect(() => {
    if (!stateKey || !persistStorage) return;
    const live = table.getState();
    const snapshot: Partial<TableState> = {
        sorting: live.sorting,
        pagination: live.pagination,
        globalFilter: live.globalFilter,
        columnFilter: live.columnFilter,
        // The person's own choice: the table's value also hides columns with no room (`minGridWidth`).
        columnVisibility: ui.columnVisibility,
        columnSizing: live.columnSizing,
        columnOrder: live.columnOrder,
        columnPinning: live.columnPinning,
        rowPinning: live.rowPinning,
        grouping: live.grouping,
        pivot: uiRef.current.pivot,
        density: controlledDensity ?? uiRef.current.density,
        // ExpandedState is `true | Record` — persist faithfully (true = expand-all).
        expanded: live.expanded,
        ...layoutOverride,
    };
    // Manual layout mode: the saved layout decides the density too (none = the default one).
    const density = layoutOverride ? layoutOverride.density : snapshot.density;
    if (density === undefined || density === defaultDensity) delete snapshot.density;
    else snapshot.density = density;
    if (persistTimerRef.current) clearTimeout(persistTimerRef.current);
    const write = () => {
        if (pendingWritesRef.current.state === write) pendingWritesRef.current.state = undefined;
        const ok = writePersistedState(persistStorage, stateKey, snapshot, persistInclude);
        onStateWriteRef.current?.(ok);
    };
    pendingWritesRef.current.state = write;
    persistTimerRef.current = setTimeout(write, persist?.debounceMs ?? 300);
    return () => { if (persistTimerRef.current) clearTimeout(persistTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
}, [stateKey, persistStorage, persistInclude, table, ui.sorting, ui.pagination, ui.globalFilter, ui.columnFilter, ui.columnVisibility, ui.columnSizing, ui.columnOrder, ui.columnPinning, ui.rowPinning, ui.grouping, ui.pivot, ui.density, persistsExpanded ? ui.expanded : 0, layoutOverride]);

// Persist the built-in (uncontrolled) saved-views list under dt:<stateKey>:views.
const viewsTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
useEffect(() => {
    if (viewsControlled || !stateKey || !persistStorage) return;
    if (viewsTimerRef.current) clearTimeout(viewsTimerRef.current);
    const write = () => {
        if (pendingWritesRef.current.views === write) pendingWritesRef.current.views = undefined;
        writePersistedViews(persistStorage, stateKey, viewsFile);
    };
    pendingWritesRef.current.views = write;
    viewsTimerRef.current = setTimeout(write, persist?.debounceMs ?? 300);
    return () => { if (viewsTimerRef.current) clearTimeout(viewsTimerRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
}, [viewsControlled, stateKey, persistStorage, viewsFile]);
}
