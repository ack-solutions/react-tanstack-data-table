/**
 * Per-cell helpers shared by the grid's header, body and summary rows: alignment, text
 * wrapping, the pinned-column inline style + theme attributes, and the memoised row.
 */
import type { Column } from '@tanstack/react-table';
import { memo, type CSSProperties, type ReactNode } from 'react';

import { DEFAULT_ACTIONS_COLUMN_ID, DEFAULT_EXPAND_COLUMN_ID, DEFAULT_SELECTION_COLUMN_ID } from '../../types/column.types';

export function getAlign(column: Column<any, unknown>): 'left' | 'center' | 'right' {
    return (column.columnDef as any).align ?? 'left';
}

// Map physical align to a LOGICAL text-align so wrapped text flips under RTL
// (start/end resolve by direction). Identity under LTR (start=left, end=right).
export function logicalTextAlign(align: 'left' | 'center' | 'right'): 'start' | 'center' | 'end' {
    return align === 'center' ? 'center' : align === 'right' ? 'end' : 'start';
}

// Cells/headers wrap (instead of ellipsis-truncating) when the column opts in.
export function textWrapSx(wrapText: boolean): CSSProperties {
    return wrapText
        ? { whiteSpace: 'normal', wordBreak: 'break-word' }
        : { whiteSpace: 'nowrap', textOverflow: 'ellipsis' };
}

// Only what pinning NEEDS to work stays inline: sticky + the per-column offset. The
// visuals (background, edge shadow) are CSS on the root keyed off the attributes below,
// so a theme can restyle them (see GridRoot). Logical insets auto-flip under RTL.
export function getPinnedStyle(column: Column<any, unknown>): CSSProperties {
    const pinned = column.getIsPinned();
    if (!pinned) return {};
    return {
        position: 'sticky',
        insetInlineStart: pinned === 'left' ? column.getStart('left') : undefined,
        insetInlineEnd: pinned === 'right' ? column.getAfter('right') : undefined,
        zIndex: 'var(--dt-z-pinned)' as unknown as number,
    };
}

export const COLUMN_KIND: Record<string, 'selection' | 'expand' | 'actions'> = {
    [DEFAULT_SELECTION_COLUMN_ID]: 'selection',
    [DEFAULT_EXPAND_COLUMN_ID]: 'expand',
    [DEFAULT_ACTIONS_COLUMN_ID]: 'actions',
};

// Theme hooks on every header/body/summary cell: `data-pinned="left|right"`, and
// `data-pinned-edge="start|end"` on the last left-pinned / first right-pinned column
// (the one that draws the edge shadow), plus `data-col-kind` on the built-in columns.
export function cellAttrs(column: Column<any, unknown>): Record<string, string | undefined> {
    const pinned = column.getIsPinned();
    return {
        'data-pinned': pinned || undefined,
        'data-pinned-edge':
            pinned === 'left' && column.getIsLastColumn('left')
                ? 'start'
                : pinned === 'right' && column.getIsFirstColumn('right')
                    ? 'end'
                    : undefined,
        'data-col-kind': COLUMN_KIND[column.id],
    };
}

/**
 * One rendered row, memoised: re-runs `render` only when an entry of `deps` changes (by
 * identity). `render` itself is not compared — when the row does re-render it uses the
 * latest one. GridView builds `deps` from everything the row's output depends on.
 */
export const MemoRow = memo(
    function MemoRow({ render }: { render: () => ReactNode; deps: readonly unknown[] }) {
        return <>{render()}</>;
    },
    (prev, next) => prev.deps.length === next.deps.length && prev.deps.every((d, i) => Object.is(d, next.deps[i])),
);
