/**
 * The single saved layout behind the toolbar's Layout control (`layoutSave`, `savedLayout`,
 * `onLayoutSave`). It is NOT a second persistence system: it only holds the BASELINE (the
 * layout last saved) and the save status. It reuses the saved-views engine for everything
 * else — `buildViewSnapshot` to capture, `api.layout.restoreLayout` to apply, `stableStringify`
 * to compare — and the existing persistence writer for browser storage (in manual mode the
 * writer writes this baseline instead of the live layout).
 *
 * Saving rules (see the state docs):
 *  - the baseline changes only when a save SUCCEEDS; a failed save keeps the grid dirty;
 *  - one save in flight at a time; changes made meanwhile go out as one trailing save
 *    (auto mode), so the server sees its writes in order; responses after unmount are ignored;
 *  - a new `savedLayout` (compared by value) is applied when the user hasn't changed the
 *    layout since the last baseline, otherwise it only moves the baseline (nothing is lost).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { DataTableLayout, LayoutSaveStatus } from '../types/api.types';
import { LAYOUT_KEYS, stableStringify } from '../utils';

export interface LayoutSaveController {
    mode: 'auto' | 'manual';
    /** The layout last saved (or the original one when nothing is saved yet). */
    baseline: DataTableLayout;
    status: LayoutSaveStatus;
    error: unknown;
    dirty: boolean;
    /** The layout keys that differ from the baseline, in `LAYOUT_KEYS` order. */
    changedKeys: (keyof DataTableLayout)[];
    /** The layout equals the original one (Restore original would change nothing). */
    atOriginal: boolean;
    save: () => void;
    discard: () => void;
    restoreOriginal: () => void;
}

export interface LayoutSaveOptions {
    mode: 'auto' | 'manual';
    /** The live layout (normalised, memoised). */
    current: DataTableLayout;
    /** The original layout (`initialState`), normalised. */
    original: DataTableLayout;
    /** The layout from browser storage on mount (manual mode's first baseline), or null. */
    persisted: DataTableLayout | null;
    /** The `savedLayout` prop: `undefined` = not used / not loaded, `null` = nothing saved. */
    savedLayout: Partial<DataTableLayout> | null | undefined;
    normalize: (layout: Partial<DataTableLayout>) => DataTableLayout;
    onLayoutSave?: (layout: DataTableLayout) => void | Promise<void>;
    onLayoutDirtyChange?: (dirty: boolean) => void;
    /** Browser storage is the saver (no `onLayoutSave`, a `stateKey`). */
    usesStorage: boolean;
    debounceMs: number;
    /** Save is not allowed now (pivot mode). */
    saveBlocked: boolean;
    apply: (layout: DataTableLayout) => void;
}

export function useLayoutSave(options: LayoutSaveOptions): {
    controller: LayoutSaveController;
    /** For the persistence writer: called with the result of each storage write. */
    onStorageWrite: (ok: boolean) => void;
} {
    const { mode, current, original, persisted, savedLayout, normalize, onLayoutSave, onLayoutDirtyChange, usesStorage, debounceMs, saveBlocked, apply } = options;
    const key = (l: DataTableLayout) => stableStringify(l);

    const [baseline, setBaselineState] = useState<DataTableLayout>(() => (mode === 'manual' ? persisted ?? original : current));
    const [status, setStatus] = useState<LayoutSaveStatus>('idle');
    const [error, setError] = useState<unknown>(null);

    // Refs: the async save paths read the latest values without re-creating callbacks.
    const baselineRef = useRef(baseline);
    const setBaseline = (next: DataTableLayout) => {
        baselineRef.current = next;
        setBaselineState(next);
    };
    const currentRef = useRef(current);
    currentRef.current = current;
    const live = useRef({ onLayoutSave, apply, mode, normalize, original, usesStorage });
    live.current = { onLayoutSave, apply, mode, normalize, original, usesStorage };
    const mountedRef = useRef(true);
    useEffect(() => {
        mountedRef.current = true;
        return () => { mountedRef.current = false; };
    }, []);

    // ── Saving ────────────────────────────────────────────────────────────────────────
    const seqRef = useRef(0);
    const inFlightRef = useRef(false);
    const trailingRef = useRef(false);
    // A storage save waits for the writer's result before it counts (see onStorageWrite).
    const storageSaveRef = useRef<{ previous: DataTableLayout } | null>(null);

    const send = useCallback((layout: DataTableLayout) => {
        const { onLayoutSave: saver, usesStorage: storage } = live.current;
        if (!saver) {
            if (!storage) return;
            // Browser storage: move the baseline now (the writer writes it within debounceMs)
            // and keep the status at "saving" until the writer reports the result.
            storageSaveRef.current = { previous: baselineRef.current };
            setBaseline(layout);
            setStatus('saving');
            return;
        }
        if (inFlightRef.current) {
            trailingRef.current = true;
            return;
        }
        const id = ++seqRef.current;
        inFlightRef.current = true;
        setStatus('saving');
        let result: void | Promise<void>;
        try {
            result = saver(layout);
        } catch (e) {
            result = Promise.reject(e);
        }
        Promise.resolve(result).then(
            () => {
                if (!mountedRef.current || id !== seqRef.current) return; // unmounted / stale
                setBaseline(layout);
                setStatus('saved');
                setError(null);
            },
            (e) => {
                if (!mountedRef.current || id !== seqRef.current) return;
                setStatus('error'); // the baseline stays: still unsaved
                setError(e ?? new Error('Saving the layout failed'));
            },
        ).finally(() => {
            inFlightRef.current = false;
            if (!mountedRef.current || !trailingRef.current) return;
            trailingRef.current = false;
            // Auto mode: what changed while the save was out goes as one more save.
            if (live.current.mode === 'auto' && key(currentRef.current) !== key(baselineRef.current)) send(currentRef.current);
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const onStorageWrite = useCallback((ok: boolean) => {
        // Only when storage is the saver: with a backend, storage just mirrors (query state).
        if (!mountedRef.current || !live.current.usesStorage) return;
        const pending = storageSaveRef.current;
        storageSaveRef.current = null;
        if (ok) {
            if (pending || live.current.mode === 'auto') {
                setStatus(pending ? 'saved' : 'idle');
                setError(null);
            }
            return;
        }
        // A failed write never counts as saved: put the baseline back.
        if (pending) setBaseline(pending.previous);
        setStatus('error');
        setError(new Error('The browser storage refused the layout'));
    }, []);

    // Auto mode keeps the baseline in step: browser storage writes every change (the writer);
    // a backend gets one debounced save per pause.
    const currentKey = key(current);
    useEffect(() => {
        if (mode !== 'auto') return;
        if (currentKey === key(baselineRef.current)) return;
        if (!onLayoutSave) {
            setBaseline(current);
            return;
        }
        if (saveBlocked) return;
        const t = setTimeout(() => send(currentRef.current), debounceMs);
        return () => clearTimeout(t);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, currentKey, !!onLayoutSave, saveBlocked, debounceMs]);

    // ── An asynchronously loaded / controlled `savedLayout` ───────────────────────────
    const savedKey = savedLayout === undefined ? undefined : savedLayout === null ? 'null' : stableStringify(savedLayout);
    useEffect(() => {
        if (savedKey === undefined) return;
        const next = savedLayout === null ? live.current.original : live.current.normalize(savedLayout!);
        if (key(next) === key(baselineRef.current) && key(currentRef.current) === key(next)) return; // e.g. the echo of our own save
        const userChanged = key(currentRef.current) !== key(baselineRef.current);
        setBaseline(next);
        if (!userChanged) live.current.apply(next);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [savedKey]);

    // ── Derived state + actions ───────────────────────────────────────────────────────
    const baselineKey = key(baseline);
    const dirty = currentKey !== baselineKey;
    const changedKeys = useMemo(
        () => (dirty ? LAYOUT_KEYS.filter((k) => stableStringify(current[k]) !== stableStringify(baseline[k])) : []),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [dirty, currentKey, baselineKey],
    );
    const atOriginal = currentKey === key(original);

    const lastDirty = useRef(dirty);
    useEffect(() => {
        if (lastDirty.current === dirty) return;
        lastDirty.current = dirty;
        onLayoutDirtyChange?.(dirty);
    }, [dirty, onLayoutDirtyChange]);

    const controller: LayoutSaveController = {
        mode,
        baseline,
        status,
        error,
        dirty,
        changedKeys,
        atOriginal,
        save: () => {
            if (saveBlocked || inFlightRef.current) return;
            send(currentRef.current);
        },
        discard: () => live.current.apply(baselineRef.current),
        // Back to `initialState`, hidden columns included. Auto mode saves that as usual; in
        // manual mode it stays unsaved until Save, so one click can't destroy a saved layout.
        restoreOriginal: () => live.current.apply(live.current.original),
    };
    return { controller, onStorageWrite };
}
