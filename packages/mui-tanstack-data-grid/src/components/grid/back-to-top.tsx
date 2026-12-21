/**
 * `backToTop`: a footer button shown once the rows are scrolled past the threshold (default one
 * screen), in whichever box scrolls them (the grid's own, a pane or the window). Click: back to the
 * first row (smooth unless the user prefers reduced motion), with focus moved onto the grid so
 * keyboard users are not left on a button that goes away.
 */
import { Button } from '@mui/material';
import { useEffect, useState, type ComponentType, type ReactNode, type RefObject } from 'react';

import type { DataTableBackToTop } from '../../types/data-table.types';
import { gridScrollPosition, scrollGridToTop } from '../../utils/grid-scroll';
import { ChevronUpFeatherIcon } from '../icons';

/** Whether the rows are scrolled past the threshold (re-checked on any scroll and on resize). */
export function useBackToTopVisible(scrollerRef: RefObject<HTMLElement | null>, option: boolean | DataTableBackToTop | undefined): boolean {
    const enabled = !!option;
    const threshold = typeof option === 'object' ? option.threshold : undefined;
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        const scroller = scrollerRef.current;
        if (!enabled || !scroller) { setVisible(false); return undefined; }
        const doc = scroller.ownerDocument;
        const win = doc.defaultView;
        let frame = 0;
        const check = () => {
            frame = 0;
            const { distance, viewport } = gridScrollPosition(scroller);
            setVisible(distance > (threshold ?? viewport) && distance > 0);
        };
        const schedule = () => { if (!frame) frame = win?.requestAnimationFrame ? win.requestAnimationFrame(check) : (check(), 0); };
        check();
        // Capture: scroll events don't bubble, and the box that scrolls may be the grid's own,
        // a pane around it or the page.
        doc.addEventListener('scroll', schedule, { capture: true, passive: true });
        win?.addEventListener('resize', schedule);
        return () => {
            if (frame && win?.cancelAnimationFrame) win.cancelAnimationFrame(frame);
            doc.removeEventListener('scroll', schedule, { capture: true } as EventListenerOptions);
            win?.removeEventListener('resize', schedule);
        };
    }, [enabled, threshold, scrollerRef]);
    return enabled && visible;
}

/** Scroll to the first row, then put focus on the grid's first cell (or the grid itself). */
export function backToTop(scroller: HTMLElement | null): void {
    if (!scroller) return;
    const firstCell = () => scroller.querySelector<HTMLElement>('[data-r="1"][data-c="0"]');
    // Focus at once (the button is about to go): the first row, else the header (virtual rows
    // aren't drawn yet), else the grid. Once at the top, the first row if only the grid had it.
    const target = firstCell() ?? scroller.querySelector<HTMLElement>('[data-r="0"][data-c="0"]');
    if (target) target.focus({ preventScroll: true });
    else {
        if (!scroller.hasAttribute('tabindex')) scroller.setAttribute('tabindex', '-1');
        scroller.focus({ preventScroll: true });
    }
    scrollGridToTop(scroller, () => {
        if (scroller.ownerDocument.activeElement === scroller) firstCell()?.focus({ preventScroll: true });
    });
}

export interface GridBackToTopProps {
    onClick: () => void;
    label: string;
    Icon?: ComponentType<any>;
    Slot?: ComponentType<any>;
    slotProps?: Record<string, any>;
}

export function GridBackToTop({ onClick, label, Icon = ChevronUpFeatherIcon, Slot, slotProps }: GridBackToTopProps): ReactNode {
    if (Slot) return <Slot onClick={onClick} label={label} Icon={Icon} {...slotProps} />;
    return (
        <Button
            size="small"
            color="inherit"
            startIcon={<Icon fontSize="small" />}
            onClick={onClick}
            data-back-to-top=""
            {...slotProps}
            sx={[{ flexShrink: 0, marginInlineStart: 'auto', marginInlineEnd: 'var(--dt-cell-padding-x)', textTransform: 'none', color: 'text.secondary', whiteSpace: 'nowrap' }, ...(Array.isArray(slotProps?.sx) ? slotProps!.sx : slotProps?.sx ? [slotProps.sx] : [])]}
        >
            {label}
        </Button>
    );
}
