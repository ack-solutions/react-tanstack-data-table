/**
 * `fitHeadings`: the width each heading needs to show its whole title next to its own controls
 * (sort arrow, ⋮ menu, the first-cell arrow's space). Measured on the drawn header, before
 * paint, so fonts, density, theme and slots are all counted. SSR safe: nothing runs at render.
 */
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;
const px = (value: string) => parseFloat(value) || 0;

/** Width of a flex row: its padding, its in-flow children and the gaps between them. */
function rowWidth(el: HTMLElement, childWidth: (child: HTMLElement) => number): number {
    const style = getComputedStyle(el);
    const children = ([...el.children] as HTMLElement[]).filter((c) => getComputedStyle(c).position !== 'absolute');
    return px(style.paddingLeft) + px(style.paddingRight)
        + children.reduce((sum, c) => sum + childWidth(c), 0)
        + Math.max(0, children.length - 1) * px(style.columnGap);
}

function headingWidth(cell: HTMLElement): number {
    return Math.ceil(rowWidth(cell, (child) => {
        if (!child.hasAttribute('data-header-main')) return child.getBoundingClientRect().width;
        // `scrollWidth` is the title's full width even while it is cut off; it is rounded, hence + 1.
        return rowWidth(child, (c) => (c.hasAttribute('data-cell-content') ? c.scrollWidth + 1 : c.getBoundingClientRect().width));
    }));
}

export function useHeadingWidths(
    containerRef: RefObject<HTMLElement | null>,
    columnIds: string[],
    /** Anything else that changes how wide a heading is drawn. */
    deps: readonly unknown[],
    onChange: (widths: Record<string, number>) => void,
): void {
    const last = useRef<Record<string, number>>({});
    const idsKey = columnIds.join('\n');
    useIsomorphicLayoutEffect(() => {
        const measure = () => {
            const wanted = new Set(columnIds);
            const next: Record<string, number> = {};
            if (wanted.size) {
                containerRef.current?.querySelectorAll<HTMLElement>('[role="columnheader"][data-r="0"]').forEach((cell) => {
                    const id = cell.getAttribute('data-col-id');
                    if (id && wanted.has(id)) next[id] = headingWidth(cell);
                });
            }
            const keys = Object.keys(next);
            if (keys.length === Object.keys(last.current).length && keys.every((k) => next[k] === last.current[k])) return;
            last.current = next;
            onChange(next);
        };
        measure();
        // A web font that arrives later changes the titles' width.
        const fonts = columnIds.length ? document.fonts : undefined;
        fonts?.addEventListener?.('loadingdone', measure);
        return () => fonts?.removeEventListener?.('loadingdone', measure);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [idsKey, containerRef, onChange, ...deps]);
}
