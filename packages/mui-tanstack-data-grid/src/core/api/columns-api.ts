/**
 * `apiRef` — column visibility, order, pinning, sizing, and row pinning.
 * Moved out of useDataTable unchanged; it reads the engine through `ctx`.
 */
import type { RowPinningState } from '@tanstack/react-table';
import type { DataTableApi } from '../../types/api.types';
import type { EngineApiContext } from './context';

export function installColumnsApi<T extends Record<string, any>>(api: DataTableApi<T>, ctx: EngineApiContext<T>): void {
    const { dispatch, initialColumnPinning, initialRowPinning, initialStateConfig, onColumnOrderChangeRef, onColumnPinningChangeRef, onColumnSizingChangeRef, onColumnVisibilityChangeRef, onRowPinningChangeRef, roomHiddenRef, rowPinningActiveRef, setColumnsPanelSignal, tableContainerRef, tableRef, uiRef } = ctx;
    api.columnVisibility = {
        showColumn: (id) => dispatch({ type: 'SET_COLUMN_VISIBILITY', payload: { ...uiRef.current.columnVisibility, [id]: true } }),
        hideColumn: (id) => dispatch({ type: 'SET_COLUMN_VISIBILITY', payload: { ...uiRef.current.columnVisibility, [id]: false } }),
        toggleColumn: (id) => {
            // Read actual visibility (absent in the map = visible) so the first
            // toggle on a default-visible column correctly hides it. A column stepped
            // aside for room is the person's own choice underneath, so that is toggled.
            const isVisible = roomHiddenRef.current.includes(id)
                ? uiRef.current.columnVisibility[id] !== false
                : tableRef.current.getColumn(id)?.getIsVisible() ?? true;
            dispatch({ type: 'SET_COLUMN_VISIBILITY', payload: { ...uiRef.current.columnVisibility, [id]: !isVisible } });
        },
        showAllColumns: () => dispatch({ type: 'SET_COLUMN_VISIBILITY', payload: {} }),
        hideAllColumns: () => {
            const all = tableRef.current.getAllLeafColumns().reduce((acc, col) => ({ ...acc, [col.id]: false }), {} as Record<string, boolean>);
            dispatch({ type: 'SET_COLUMN_VISIBILITY', payload: all });
        },
        // Resets fire the change callbacks like every other change, so an app mirroring the
        // state never keeps a stale value (#25).
        resetColumnVisibility: () => {
            const next = initialStateConfig.columnVisibility || {};
            dispatch({ type: 'SET_COLUMN_VISIBILITY', payload: next });
            onColumnVisibilityChangeRef.current?.(next);
        },
        isHiddenForRoom: (id) => roomHiddenRef.current.includes(id),
        // Signal the toolbar to open its "Columns" management panel (no-op if not mounted).
        openPanel: () => setColumnsPanelSignal((n) => n + 1),
    };

    api.columnOrdering = {
        setColumnOrder: (next) => {
            dispatch({ type: 'SET_COLUMN_ORDER', payload: next });
            onColumnOrderChangeRef.current?.(next);
        },
        moveColumn: (columnId, toIndex) => {
            const order = uiRef.current.columnOrder.length ? uiRef.current.columnOrder : tableRef.current.getAllLeafColumns().map((c: any) => c.id);
            const from = order.indexOf(columnId);
            if (from === -1 || toIndex < 0 || toIndex >= order.length) return;
            const next = [...order];
            next.splice(from, 1);
            next.splice(toIndex, 0, columnId);
            dispatch({ type: 'SET_COLUMN_ORDER', payload: next });
            onColumnOrderChangeRef.current?.(next);
        },
        resetColumnOrder: () => {
            const next = initialStateConfig.columnOrder || [];
            dispatch({ type: 'SET_COLUMN_ORDER', payload: next });
            onColumnOrderChangeRef.current?.(next);
        },
    };

    // Rank a column id by its position in the current visual column order, so
    // pinned columns within a side always render in column order (e.g. the
    // last column stays rightmost when pinned right).
    const columnRank = () => {
        const order = uiRef.current.columnOrder.length
            ? uiRef.current.columnOrder
            : tableRef.current.getAllLeafColumns().map((c: any) => c.id);
        return (id: string) => {
            const i = order.indexOf(id);
            return i < 0 ? Number.MAX_SAFE_INTEGER : i;
        };
    };

    api.columnPinning = {
        pinColumnLeft: (columnId) => {
            const cur = uiRef.current.columnPinning;
            const rank = columnRank();
            const left = [...cur.left!.filter((id) => id !== columnId), columnId].sort((a, b) => rank(a) - rank(b));
            const right = cur.right!.filter((id) => id !== columnId);
            dispatch({ type: 'SET_COLUMN_PINNING', payload: { left, right } });
            onColumnPinningChangeRef.current?.({ left, right });
        },
        pinColumnRight: (columnId) => {
            const cur = uiRef.current.columnPinning;
            const rank = columnRank();
            const left = cur.left!.filter((id) => id !== columnId);
            const right = [...cur.right!.filter((id) => id !== columnId), columnId].sort((a, b) => rank(a) - rank(b));
            dispatch({ type: 'SET_COLUMN_PINNING', payload: { left, right } });
            onColumnPinningChangeRef.current?.({ left, right });
        },
        unpinColumn: (columnId) => {
            const cur = uiRef.current.columnPinning;
            const left = cur.left!.filter((id) => id !== columnId);
            const right = cur.right!.filter((id) => id !== columnId);
            dispatch({ type: 'SET_COLUMN_PINNING', payload: { left, right } });
            onColumnPinningChangeRef.current?.({ left, right });
        },
        setPinning: (next) => {
            dispatch({ type: 'SET_COLUMN_PINNING', payload: next });
            onColumnPinningChangeRef.current?.(next);
        },
        resetColumnPinning: () => {
            dispatch({ type: 'SET_COLUMN_PINNING', payload: initialColumnPinning });
            onColumnPinningChangeRef.current?.(initialColumnPinning);
        },
    };

    // Row pinning — plain controlled array edits (mirrors columnPinning), so a row
    // can only ever be in one band. No-ops unless rowPinningActive (client mode), so
    // a server-mode grid neither writes dead state nor fires a spurious callback.
    const applyRowPinning = (next: RowPinningState) => {
        if (!rowPinningActiveRef.current) return;
        dispatch({ type: 'SET_ROW_PINNING', payload: next });
        onRowPinningChangeRef.current?.(next);
    };
    api.rowPinning = {
        pinRowTop: (rowId) => {
            const cur = uiRef.current.rowPinning;
            applyRowPinning({
                top: [...(cur.top ?? []).filter((id) => id !== rowId), rowId],
                bottom: (cur.bottom ?? []).filter((id) => id !== rowId),
            });
        },
        pinRowBottom: (rowId) => {
            const cur = uiRef.current.rowPinning;
            applyRowPinning({
                top: (cur.top ?? []).filter((id) => id !== rowId),
                bottom: [...(cur.bottom ?? []).filter((id) => id !== rowId), rowId],
            });
        },
        unpinRow: (rowId) => {
            const cur = uiRef.current.rowPinning;
            applyRowPinning({
                top: (cur.top ?? []).filter((id) => id !== rowId),
                bottom: (cur.bottom ?? []).filter((id) => id !== rowId),
            });
        },
        setRowPinning: (next) => applyRowPinning(next),
        resetRowPinning: () => applyRowPinning(initialRowPinning),
        getPinnedRowIds: () => uiRef.current.rowPinning,
    };

    // Auto-fit: measure the widest rendered content for a column and return a
    // clamped pixel width. Measures only rows currently in the DOM (the virtual
    // window / current page); browser-only (no-op under SSR).
    const measureColumnWidth = (columnId: string): number | null => {
        const container = tableContainerRef.current;
        if (!container || typeof document === 'undefined') return null;
        const sel = typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(columnId) : columnId.replace(/"/g, '\\"');
        const cells = container.querySelectorAll(`[data-col-id="${sel}"]`);
        if (!cells.length) return null;
        const sandbox = document.createElement('div');
        sandbox.style.cssText = 'position:absolute;left:-99999px;top:0;visibility:hidden;pointer-events:none;white-space:nowrap;';
        container.appendChild(sandbox);
        let content = 0;
        let padX = 0;
        cells.forEach((cell) => {
            const cs = getComputedStyle(cell as HTMLElement);
            const cellPad = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
            padX = Math.max(padX, cellPad);
            const node = (cell.querySelector('[data-cell-content]') as HTMLElement) || (cell as HTMLElement);
            // Copy the node's resolved font onto the clone — the header is bold 13px,
            // which the relocated clone would otherwise lose (it'd inherit the root 14px/400).
            const ncs = getComputedStyle(node);
            const clone = node.cloneNode(true) as HTMLElement;
            clone.style.width = 'auto';
            clone.style.maxWidth = 'none';
            clone.style.whiteSpace = 'nowrap';
            clone.style.display = 'inline-block';
            clone.style.fontFamily = ncs.fontFamily;
            clone.style.fontSize = ncs.fontSize;
            clone.style.fontWeight = ncs.fontWeight;
            clone.style.fontStyle = ncs.fontStyle;
            clone.style.letterSpacing = ncs.letterSpacing;
            sandbox.appendChild(clone);
            let w = clone.getBoundingClientRect().width;
            sandbox.removeChild(clone);
            // Percentage/100%-width content (e.g. a progress bar) collapses to ~0 once
            // detached — fall back to the cell's current rendered content width.
            if (w <= 0) w = Math.max(0, (cell as HTMLElement).getBoundingClientRect().width - cellPad);
            content = Math.max(content, w);
        });
        container.removeChild(sandbox);
        if (content <= 0) return null;
        const col: any = tableRef.current.getColumn?.(columnId);
        const min = col?.columnDef?.minSize ?? 40;
        const max = col?.columnDef?.maxSize ?? Number.MAX_SAFE_INTEGER;
        // Headroom for the sort icon + resize handle that share the header cell.
        return Math.min(max, Math.max(min, Math.ceil(content + padX + 28)));
    };

    const commitSizing = (next: Record<string, number>) => {
        dispatch({ type: 'SET_COLUMN_SIZING', payload: next });
        onColumnSizingChangeRef.current?.(next);
    };

    api.columnResizing = {
        resizeColumn: (columnId, width) => {
            commitSizing({ ...uiRef.current.columnSizing, [columnId]: width });
        },
        autoSizeColumn: (columnId) => {
            if (columnId.startsWith('_')) return; // special columns (selection/expand)
            const col: any = tableRef.current.getColumn?.(columnId);
            if (col?.getCanResize && !col.getCanResize()) return;
            const width = measureColumnWidth(columnId);
            if (width == null) return;
            commitSizing({ ...uiRef.current.columnSizing, [columnId]: width });
        },
        autoSizeAllColumns: () => {
            const next = { ...uiRef.current.columnSizing };
            let changed = false;
            for (const col of tableRef.current.getVisibleLeafColumns()) {
                if (col.id.startsWith('_')) continue; // skip underscore-prefixed special columns
                if (col.getCanResize && !col.getCanResize()) continue;
                const width = measureColumnWidth(col.id);
                if (width != null) {
                    next[col.id] = width;
                    changed = true;
                }
            }
            if (changed) commitSizing(next);
        },
        resetColumnSizing: () => {
            const next = initialStateConfig.columnSizing || {};
            dispatch({ type: 'SET_COLUMN_SIZING', payload: next });
            onColumnSizingChangeRef.current?.(next);
        },
    };
}
