/**
 * Column-filter control — the toolbar Filter button + a popover with the rule builder
 * (`FilterPanelContent`, shared with the standalone `<GridFilterPanel>`). The badge shows the
 * active filter count. Opening it with no rules adds a first, blank one; the header ⋮
 * "Filter" item opens it pre-targeting a column.
 */
import { Box, Popover } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useEffect, useRef, useState, type ReactElement } from 'react';

import { ToolbarButton } from './toolbar-button';
import type { ColumnFilterRule } from '../../types/filter.types';
import type { ToolbarVariant } from '../../types/data-table.types';
import type { DataTableSlots } from '../../types/slots.types';
import type { UseDataTableResult } from '../../core/use-data-table';
import { FilterFeatherIcon } from '../icons';
import { FilterPanelContent, useFilterRules } from '../filters/filter-panel-content';
import { useLocaleText } from '../../locale/locale-context';

export interface ColumnFilterControlProps<T extends Record<string, any>> {
    engine: UseDataTableResult<T>;
    title?: string;
    slots?: Partial<DataTableSlots>;
    variant?: ToolbarVariant;
}

export function ColumnFilterControl<T extends Record<string, any>>({ engine, title, slots, variant = 'icon' }: ColumnFilterControlProps<T>): ReactElement {
    const locale = useLocaleText();
    // `dir`: the popup is portaled to <body>, outside the grid root's own dir attribute.
    const direction = useTheme().direction;
    const menuHoriz = direction === 'rtl' ? 'left' : 'right';
    const table = engine.table as any;
    const FilterIcon = slots?.filterIcon ?? FilterFeatherIcon;
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const open = !!anchor;
    const didAutoAdd = useRef(false);
    // Anchor for programmatic opens (the header ⋮ "Filter" item). ToolbarButton isn't a
    // forwardRef component, so wrap it in a ref'd span to get a real anchor element.
    const triggerRef = useRef<HTMLSpanElement | null>(null);

    const { filters, activeCount, filterableColumns, operatorsFor, addFilter } = useFilterRules(table, locale);

    useEffect(() => {
        if (!open) {
            didAutoAdd.current = false;
            return;
        }
        if (didAutoAdd.current) return;
        didAutoAdd.current = true;
        if (filterableColumns.length && filters.length === 0 && activeCount === 0) {
            const first = filterableColumns[0];
            addFilter(first.id, operatorsFor(first.id)[0]?.value);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    // Open on request from the header ⋮ "Filter" item, pre-targeting its column. Declared
    // AFTER the open-effect and sets didAutoAdd so it wins (no blank auto-row over the seed).
    // The lastNonce ref (seeded to the mount-time nonce) makes this fire only on a NEW request,
    // so a still-set request doesn't spuriously re-open on remount.
    const filterRequest = engine.signals.filterPanelRequest;
    const lastFilterNonce = useRef(filterRequest?.nonce);
    useEffect(() => {
        if (!filterRequest || filterRequest.nonce === lastFilterNonce.current) return;
        lastFilterNonce.current = filterRequest.nonce;
        const columnId = filterRequest.columnId;
        const cur = table.getColumnFilterState?.() ?? { filters: [], pendingFilters: [] };
        const pend: ColumnFilterRule[] = cur.pendingFilters || [];
        if (!pend.some((f) => f.columnId === columnId)) {
            // Pre-fill from an existing APPLIED rule for this column if any, else a fresh rule.
            const applied = (cur.filters || []).find((f: ColumnFilterRule) => f.columnId === columnId);
            if (applied) table.addPendingColumnFilter?.(applied.columnId, applied.operator, applied.value);
            else addFilter(columnId, operatorsFor(columnId)[0]?.value);
        }
        didAutoAdd.current = true;
        setAnchor(triggerRef.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filterRequest?.nonce]);

    const close = () => setAnchor(null);

    return (
        <>
            <Box component="span" ref={triggerRef} data-filter-button="" sx={{ display: 'inline-flex' }}>
                <ToolbarButton variant={variant} icon={FilterIcon} label={locale.filterButton} badge={activeCount} onClick={(e: any) => setAnchor(e.currentTarget)} />
            </Box>
            <Popover
                dir={direction}
                open={open}
                anchorEl={anchor}
                onClose={close}
                anchorOrigin={{ vertical: 'bottom', horizontal: menuHoriz }}
                transformOrigin={{ vertical: 'top', horizontal: menuHoriz }}
                slotProps={{ paper: { elevation: 3, sx: { mt: 0.75, borderRadius: 2 } } }}
            >
                <FilterPanelContent
                    table={table}
                    locale={locale}
                    heading={title}
                    addFilterIcon={slots?.addFilterIcon}
                    clearIcon={slots?.clearIcon}
                    onDone={() => { didAutoAdd.current = true; close(); }}
                    sx={{ p: 2, minWidth: 'min(440px, calc(100vw - 32px))', maxWidth: 'min(640px, calc(100vw - 32px))', boxSizing: 'border-box' }}
                />
            </Popover>
        </>
    );
}
