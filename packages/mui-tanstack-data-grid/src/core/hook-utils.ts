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

/**
 * Structural equality for the plain objects / arrays an app writes inline in JSX
 * (`slotProps={{ cell: { sx: { … } } }}`). Functions, components, React elements and class
 * instances compare by identity, so a new callback still counts as a change.
 */
export function plainEqual(a: unknown, b: unknown, depth = 6): boolean {
    if (Object.is(a, b)) return true;
    if (depth <= 0 || !a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    if (Array.isArray(a)) {
        if (!Array.isArray(b) || a.length !== b.length) return false;
        for (let i = 0; i < a.length; i++) if (!plainEqual(a[i], b[i], depth - 1)) return false;
        return true;
    }
    const protoA = Object.getPrototypeOf(a);
    // Only plain objects are compared by content (not elements, dates, maps, …).
    if ((protoA !== Object.prototype && protoA !== null) || protoA !== Object.getPrototypeOf(b) || '$$typeof' in a) return false;
    const keysA = Object.keys(a);
    if (keysA.length !== Object.keys(b).length) return false;
    for (const k of keysA) {
        if (!Object.prototype.hasOwnProperty.call(b, k)) return false;
        if (!plainEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], depth - 1)) return false;
    }
    return true;
}

/**
 * The previous value while the new one is structurally equal ({@link plainEqual}), else the
 * new one. Lets memo deps survive props written inline without hiding a real change.
 */
export function useStableValue<T>(value: T): T {
    const ref = useRef(value);
    if (!plainEqual(ref.current, value)) ref.current = value;
    return ref.current;
}

/** Curated filter payload for server export — matches v1's shape (not the full table state). */
export function curateExportFilters(s: any): Partial<TableFilters> {
    return { globalFilter: s.globalFilter, columnFilter: s.columnFilter, sorting: s.sorting, pagination: s.pagination };
}
