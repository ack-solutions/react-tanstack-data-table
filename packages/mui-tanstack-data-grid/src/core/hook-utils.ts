/** Small hook helpers shared by the engine. */
import { useCallback, useEffect, useRef } from 'react';

import type { TableFilters } from '../types/state.types';

/** A ref that always holds the latest `value` (updated after render). */
export function useLatestRef<T>(value: T) {
    const ref = useRef(value);
    useEffect(() => {
        ref.current = value;
    }, [value]);
    return ref;
}

/** A stable function that always calls the latest `fn`. */
export function useEvent<T extends (...args: any[]) => any>(fn: T): T {
    const fnRef = useLatestRef(fn);
    return useCallback(((...args: any[]) => fnRef.current(...args)) as T, [fnRef]) as T;
}

/** Curated filter payload for server export — matches v1's shape (not the full table state). */
export function curateExportFilters(s: any): Partial<TableFilters> {
    return { globalFilter: s.globalFilter, columnFilter: s.columnFilter, sorting: s.sorting, pagination: s.pagination };
}
