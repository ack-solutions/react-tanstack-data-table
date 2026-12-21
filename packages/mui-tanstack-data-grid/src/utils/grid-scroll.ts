/**
 * Where a grid's rows scroll: its own scroll box (fixed / fill / capped height) or, when it grows
 * with its rows, the nearest ancestor that scrolls (a tab, a side pane) or the window. Used by
 * `backToTop`, `api.layout.scrollToTop()` and `fillHeight`. Browser only (callers run it in
 * effects or handlers, never during render).
 */

const SCROLLING = /(auto|scroll|overlay)/;

/** The grid's root (the scroller sits inside it; the root carries `data-density`). */
export function gridRootOf(scroller: HTMLElement): HTMLElement {
    return (scroller.closest('[data-density]') as HTMLElement | null) ?? scroller.parentElement ?? scroller;
}

/** The nearest ancestor of `el` that scrolls vertically (body and html excluded), or `null`. */
export function scrollingAncestor(el: HTMLElement, needOverflow = true): HTMLElement | null {
    const doc = el.ownerDocument;
    for (let node = el.parentElement; node && node !== doc.body && node !== doc.documentElement; node = node.parentElement) {
        const style = doc.defaultView?.getComputedStyle(node);
        if (style && SCROLLING.test(style.overflowY) && (!needOverflow || node.scrollHeight > node.clientHeight + 1)) return node;
    }
    return null;
}

/** True when the grid's own box scrolls its rows. */
export function hasOwnScroll(scroller: HTMLElement): boolean {
    return scroller.scrollHeight > scroller.clientHeight + 1;
}

export interface GridScrollPosition {
    /** How far the rows are scrolled down (px). */
    distance: number;
    /** The height of the box that scrolls them (px). */
    viewport: number;
}

/** How far the grid's rows are scrolled, in whichever box scrolls them. */
export function gridScrollPosition(scroller: HTMLElement): GridScrollPosition {
    if (hasOwnScroll(scroller)) return { distance: scroller.scrollTop, viewport: scroller.clientHeight };
    const root = gridRootOf(scroller);
    const pane = scrollingAncestor(root);
    const top = pane ? pane.getBoundingClientRect().top : 0;
    const viewport = pane ? pane.clientHeight : (root.ownerDocument.defaultView?.innerHeight ?? 0);
    return { distance: Math.max(0, top - root.getBoundingClientRect().top), viewport };
}

const reducedMotion = (win: Window | null) => !!win?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Scrolls with a short ease-out of its own: each frame sets the position outright, so a virtualizer
 * correcting the scroll as rows are measured (which stops a native smooth scroll a few px in) or the
 * browser's scroll anchoring can't derail it. The user's wheel, touch or key stops it.
 */
function animateScroll(win: Window, get: () => number, set: (y: number) => void, to: number, done?: () => void): void {
    const from = get();
    const raf = win.requestAnimationFrame?.bind(win);
    if (!raf || Math.abs(from - to) < 1) { set(to); done?.(); return; }
    const duration = Math.min(600, 250 + Math.abs(from - to) / 20);
    // One clock for start and steps (a frame's own timestamp may run on another one).
    const clock = () => win.performance?.now() ?? Date.now();
    const start = clock();
    let stopped = false;
    const stop = () => { stopped = true; };
    const events = ['wheel', 'touchstart', 'keydown', 'mousedown'] as const;
    events.forEach((e) => win.addEventListener(e, stop, { capture: true, passive: true }));
    const finish = () => {
        events.forEach((e) => win.removeEventListener(e, stop, { capture: true } as EventListenerOptions));
        done?.();
    };
    // At most one step per ~16 ms: test DOMs (happy-dom, jsdom) fire frames back to back, which
    // would turn the animation into a busy loop there.
    let last = -Infinity;
    const next = () => raf(() => {
        const now = clock();
        if (now - last < 12) { win.setTimeout(next, 16 - (now - last)); return; }
        last = now;
        step(now);
    });
    const step = (now: number) => {
        if (stopped) { finish(); return; }
        const t = Math.min(1, Math.max(0, now - start) / duration);
        set(from + (to - from) * (1 - Math.pow(1 - t, 3)));
        if (t < 1) next();
        else finish();
    };
    next();
}

/**
 * Scrolls the grid back to its first row: its own box, and the page / pane when it has scrolled the
 * grid away. Smooth unless the user prefers reduced motion; `done` runs once it is there.
 */
export function scrollGridToTop(scroller: HTMLElement | null, done?: () => void): void {
    if (!scroller) { done?.(); return; }
    const win = scroller.ownerDocument.defaultView;
    if (!win) { done?.(); return; }
    const instant = reducedMotion(win);
    const root = gridRootOf(scroller);
    const pane = scrollingAncestor(root);
    const delta = root.getBoundingClientRect().top - (pane ? pane.getBoundingClientRect().top : 0);
    let pending = 0;
    const one = () => { pending -= 1; if (pending === 0) done?.(); };
    const go = (get: () => number, set: (y: number) => void, to: number) => {
        pending += 1;
        if (instant) { set(to); one(); } else animateScroll(win, get, set, to, one);
    };
    if (scroller.scrollTop > 0) go(() => scroller.scrollTop, (y) => { scroller.scrollTop = y; }, 0);
    if (delta < 0) {
        if (pane) go(() => pane.scrollTop, (y) => { pane.scrollTop = y; }, pane.scrollTop + delta);
        else go(() => win.scrollY, (y) => win.scrollTo(win.scrollX, y), win.scrollY + delta);
    }
    if (pending === 0) done?.();
}
