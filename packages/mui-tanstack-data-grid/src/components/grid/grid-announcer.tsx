/**
 * GridAnnouncer — a visually-hidden aria-live region that speaks state changes
 * (sort, filter, page, selection) to screen-reader users.
 *
 * A single effect tracks the last-announced values and fires only on a real change
 * (silent on first render; StrictMode double-invoke is a no-op). When one user action
 * changes several signals at once — e.g. sorting/filtering also resets the page — the
 * meaningful change wins via priority (filter > sort > selection > page).
 *
 * With server data the rows on screen right after a filter change are still the old ones, so
 * the count waits for the answer and is the server's total. A load that ends with no rows is
 * announced too.
 */
import { Box } from '@mui/material';
import { useEffect, useRef, useState, type ReactElement } from 'react';

import type { UseDataTableResult } from '../../core/use-data-table';
import { srOnly } from './cell-helpers';

/** How long an answer has to stand before it is spoken (the total and the rows land together). */
const SETTLE_MS = 50;

export function GridAnnouncer<T extends Record<string, any>>({ engine, filterChipCount, busy, emptyText }: {
    engine: UseDataTableResult<T>;
    /** The number of chips in the filter chips strip; undefined when the strip is off. */
    filterChipCount?: number;
    /** Rows are being read (`loading`, or the grid's own `onFetchData`). */
    busy: boolean;
    /** What the grid says when there are no rows. */
    emptyText: string;
}): ReactElement {
    const locale = engine.localeText;
    const { table } = engine;
    const sorting = engine.state.sorting;
    const globalFilter = engine.state.globalFilter;
    const columnFilter = engine.state.columnFilter;
    const pageIndex = engine.state.pagination.pageIndex;
    const pageSize = engine.state.pagination.pageSize;
    const { tableTotalRow: total, selectedRowCount: selected, totalKnown, fetchError, isServerFiltering, isServerPagination } = engine.derived;
    const isServer = isServerFiltering || isServerPagination;

    const [message, setMessage] = useState('');

    const sortKey = sorting.map((s) => `${s.id}:${s.desc ? 'd' : 'a'}`).join(',');
    const filterKey = `${globalFilter ?? ''}|${JSON.stringify(columnFilter?.filters ?? [])}`;
    const pageKey = `${pageIndex}/${pageSize}`;
    const chips = filterChipCount ?? -1;
    const model = table.getCoreRowModel();
    const prev = useRef({ sort: sortKey, filter: filterKey, page: pageKey, sel: selected, chips, model });

    // A read whose result is still to be spoken: `answered` once it has been seen running.
    const waiting = useRef<{ kind: 'filter' | 'load'; answered: boolean; model: unknown; lead: string } | null>(null);

    const rowsMessage = (count: number) => (count > 0 ? locale.announceFilteredRows(count) : emptyText);

    useEffect(() => {
        const p = prev.current;
        const sortChanged = p.sort !== sortKey;
        const filterChanged = p.filter !== filterKey;
        const pageChanged = p.page !== pageKey;
        const selChanged = p.sel !== selected;
        // A chip added or removed (grid rules or the app's external filters) is announced first.
        const chipsChanged = chips >= 0 && p.chips >= 0 && p.chips !== chips;
        prev.current = { sort: sortKey, filter: filterKey, page: pageKey, sel: selected, chips, model };
        if (!sortChanged && !filterChanged && !pageChanged && !selChanged && !chipsChanged) return; // first render / no-op

        let msg = '';
        if (filterChanged || chipsChanged) {
            const chipsMsg = chipsChanged ? locale.announceFilterChips(chips) : '';
            if (filterChanged && isServer) {
                waiting.current = { kind: 'filter', answered: false, model: p.model, lead: chipsMsg };
                setMessage(chipsMsg); // the count follows with the answer; '' so an equal message is spoken again
                return;
            }
            // Post-filter count (pre-pagination), NOT the unfiltered grand total.
            const filtered = ((table as any).getPrePaginationRowModel?.() ?? table.getRowModel()).rows.length;
            msg = [chipsMsg, filterChanged ? rowsMessage(filtered) : ''].filter(Boolean).join('. ');
        } else if (sortChanged) {
            const s = sorting[0];
            if (!s) {
                msg = locale.announceSort('', 'none');
            } else {
                const col = table.getColumn?.(s.id);
                const header = col && typeof col.columnDef.header === 'string' ? (col.columnDef.header as string) : s.id;
                msg = locale.announceSort(header, s.desc ? 'descending' : 'ascending');
            }
        } else if (selChanged) {
            msg = locale.selectedRows(selected);
        } else if (pageChanged) {
            const pageCount = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
            msg = locale.announcePage(pageIndex + 1, pageCount);
        }
        if (msg) setMessage(msg);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sortKey, filterKey, pageKey, selected, chips]);

    // Runs after the effect above, so a filter change is already waiting here.
    useEffect(() => {
        if (busy) {
            waiting.current ??= { kind: 'load', answered: true, model, lead: '' };
            waiting.current.answered = true;
            return undefined;
        }
        const w = waiting.current;
        // Without a `loading` flag, new rows are the answer.
        if (!w || !(w.answered || w.model !== model)) return undefined;
        const timer = setTimeout(() => {
            waiting.current = null;
            if (fetchError != null) return; // the error has its own alert; there is no count to give
            const empty = model.rows.length === 0;
            if (w.kind === 'load' && !empty) return;
            const result = empty ? emptyText : totalKnown ? rowsMessage(total) : locale.announceResultsUpdated;
            setMessage([w.lead, result].filter(Boolean).join('. '));
        }, SETTLE_MS);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filterKey, busy, model, total, totalKnown, fetchError]);

    return <Box aria-live="polite" aria-atomic="true" sx={srOnly}>{message}</Box>;
}
