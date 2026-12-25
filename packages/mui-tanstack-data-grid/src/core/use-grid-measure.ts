/**
 * Measurements of the grid's own box, shared by the engine:
 *  - `useGridWidth`: one ResizeObserver on the scroller, for `minGridWidth` columns, the width
 *    props (`toolbarVariant="auto"`, `listViewBelowWidth`, `footerCompactBelowWidth`) and
 *    `onGridWidthChange`.
 *  - `useFillHeight`: the height from the grid's top to the bottom of the window (`fillHeight`).
 * Both measure before paint (layout effect) and are SSR safe (nothing runs at render).
 */
import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';

import type { DataTableFillHeight } from '../types/data-table.types';
import { gridRootOf, scrollingAncestor } from '../utils/grid-scroll';

export const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** The scroller's width in px while `enabled` (else `null`). */
export function useGridWidth(containerRef: RefObject<HTMLElement | null>, enabled: boolean): number | null {
    const [width, setWidth] = useState<number | null>(null);
    useIsomorphicLayoutEffect(() => {
        const el = containerRef.current;
        if (!enabled || !el) return undefined;
        const measure = () => setWidth(el.clientWidth);
        measure();
        if (typeof ResizeObserver === 'undefined') return undefined;
        const ro = new ResizeObserver(measure);
        ro.observe(el);
        return () => ro.disconnect();
    }, [enabled, containerRef]);
    return enabled ? width : null;
}

/**
 * `fillHeight`: `'off'` (not asked), `'inactive'` (inside a box that scrolls by itself: the grid
 * keeps its own height), or the height in px (at least `minHeight`). Before the first measure it
 * answers `minHeight`, so the first render already has a bounded scroll box.
 */
export function useFillHeight(containerRef: RefObject<HTMLElement | null>, option: boolean | DataTableFillHeight | undefined): number | 'off' | 'inactive' {
    const enabled = !!option;
    const minHeight = (typeof option === 'object' ? option.minHeight : undefined) ?? 360;
    const bottomOffset = (typeof option === 'object' ? option.bottomOffset : undefined) ?? 0;
    const [state, setState] = useState<number | 'inactive' | null>(null);
    useIsomorphicLayoutEffect(() => {
        const scroller = containerRef.current;
        if (!enabled || !scroller) return undefined;
        const root = gridRootOf(scroller);
        const doc = root.ownerDocument;
        const win = doc.defaultView;
        if (!win) return undefined;
        let frame = 0;
        const measure = () => {
            frame = 0;
            // A box that scrolls by itself (overflow auto/scroll, whether it overflows yet or not).
            if (scrollingAncestor(root, false)) { setState('inactive'); return; }
            const top = root.getBoundingClientRect().top + (win.scrollY || 0);
            setState(Math.max(minHeight, Math.floor(win.innerHeight - top - bottomOffset)));
        };
        const schedule = () => { if (!frame) frame = win.requestAnimationFrame ? win.requestAnimationFrame(measure) : (measure(), 0); };
        measure();
        win.addEventListener('resize', schedule);
        // A page entrance moves the grid without changing any size.
        doc.addEventListener('animationend', schedule, true);
        doc.addEventListener('transitionend', schedule, true);
        // Anything above the grid that changes height moves it: its earlier siblings and those
        // of every ancestor, plus the body.
        let ro: ResizeObserver | null = null;
        if (typeof ResizeObserver !== 'undefined') {
            ro = new ResizeObserver(schedule);
            for (let node: HTMLElement | null = root; node && node !== doc.body; node = node.parentElement) {
                for (let sib = node.previousElementSibling; sib; sib = sib.previousElementSibling) ro.observe(sib);
            }
            ro.observe(doc.body);
        }
        return () => {
            if (frame && win.cancelAnimationFrame) win.cancelAnimationFrame(frame);
            win.removeEventListener('resize', schedule);
            doc.removeEventListener('animationend', schedule, true);
            doc.removeEventListener('transitionend', schedule, true);
            ro?.disconnect();
        };
    }, [enabled, minHeight, bottomOffset, containerRef]);
    if (!enabled) return 'off';
    return state ?? minHeight;
}
