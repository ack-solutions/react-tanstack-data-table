import KeyboardArrowDownOutlined from '@mui/icons-material/KeyboardArrowDownOutlined';
import KeyboardArrowUpOutlined from '@mui/icons-material/KeyboardArrowUpOutlined';
import { Checkbox, IconButton } from '@mui/material';
import { createElement, type ComponentType } from 'react';

import { DEFAULT_SELECTION_COLUMN_ID, DEFAULT_EXPAND_COLUMN_ID, DEFAULT_ACTIONS_COLUMN_ID } from '../types/column.types';
import type { DataTableColumn } from '../types/column.types';
import type { DataTableRowAction } from '../types/data-table.types';
import { ActionsCell } from '../components/grid/actions-cell';
import { checkboxInputProps } from './mui-compat';

export interface SelectionColumnConfig {
    multiSelect?: boolean;
    /** Localized accessible names for the row / header checkboxes. */
    selectRowLabel?: string;
    selectAllLabel?: string;
    selectGroupLabel?: string;
}

export interface ExpandingColumnConfig {
    /** Icon for a collapsed row (defaults to KeyboardArrowDownOutlined). */
    expandIcon?: ComponentType<any>;
    /** Icon for an expanded row (defaults to KeyboardArrowUpOutlined). */
    collapseIcon?: ComponentType<any>;
    /** Localized aria-labels. */
    expandLabel?: string;
    collapseLabel?: string;
}

export interface ActionsColumnConfig {
    getRowActions: (row: any) => DataTableRowAction<any>[];
    display?: 'icons' | 'menu' | 'auto';
    moreIcon?: ComponentType<any>;
}

/** Auto-generated, right-pinned row-actions column (rendered by {@link ActionsCell}). */
export const createActionsColumn = <T extends Record<string, any>>(
    config: Partial<DataTableColumn<T>> & ActionsColumnConfig,
): DataTableColumn<T, any> => {
    const { getRowActions, display, moreIcon, ...columnConfig } = config;
    return {
        id: DEFAULT_ACTIONS_COLUMN_ID,
        header: '',
        size: 88,
        minSize: 64,
        maxSize: 200,
        align: 'center',
        filterable: false,
        enableResizing: false,
        enableSorting: false,
        enableHiding: false,
        enablePinning: true,
        hideInExport: true,
        disableRowClick: true,
        // Group rows carry no record of their own (their data is borrowed from a child row), so
        // they get no row actions — the app's getRowActions never sees a group.
        cell: ({ row }) => ((row as any).getIsGrouped?.() ? null : createElement(ActionsCell as any, { row, getRowActions, display, moreIcon })),
        ...columnConfig,
    };
};

/**
 * MUI's `indeterminate` is only drawn. The `<input>` itself has to say it too, or a screen
 * reader hears a half-ticked box as "not checked" (`aria-checked` isn't allowed on a native
 * checkbox, nor on MUI's wrapper, which has no role).
 */
const mixedRef = (mixed: boolean) => (el: HTMLInputElement | null) => {
    if (el) el.indeterminate = mixed;
};

/** Auto-generated checkbox selection column, driven by the SelectionFeature. */
export const createSelectionColumn = <T extends Record<string, any>>(
    config: Partial<DataTableColumn<T>> & SelectionColumnConfig,
): DataTableColumn<T, any> => {
    const { multiSelect, selectRowLabel = 'Select row', selectAllLabel = 'Select all rows', selectGroupLabel = 'Select group', ...columnConfig } = config;
    return {
    id: DEFAULT_SELECTION_COLUMN_ID,
    maxSize: 60,
    minSize: 60,
    align: 'center',
    filterable: false,
    enableResizing: false,
    enableSorting: false,
    enableHiding: false,
    enablePinning: true,
    hideInExport: true,
    // A near-miss beside the checkbox must not fire the row click (e.g. open the row).
    disableRowClick: true,
    header: ({ table }) => {
        if (!multiSelect) return null;
        const allSelected = table.getIsAllRowsSelected?.() || false;
        // Page mode: the header reflects THIS page (it only toggles this page's rows), so a
        // selection made on another page doesn't show it half-checked here.
        const someSelected =
            (table.options?.selectMode || 'page') === 'all'
                ? table.getIsSomeRowsSelected?.() || false
                : table.getIsSomePageRowsSelected?.() || false;
        return createElement(Checkbox, {
            checked: allSelected,
            indeterminate: someSelected && !allSelected,
            onChange: () => table.toggleAllRowsSelected?.(),
            // Header parity with the row checkbox — keep the click off any header handler.
            onClick: (e: any) => e.stopPropagation(),
            size: 'small',
            sx: { p: 0 },
            tabIndex: -1, // roving tabindex lives on the cell; Enter activates this
            ...checkboxInputProps({ 'aria-label': selectAllLabel, ref: mixedRef(someSelected && !allSelected) }),
        });
    },
    cell: ({ row, table }) => {
        // A group row's checkbox selects / deselects every row in the group.
        if ((row as any).getIsGrouped?.()) {
            const ids = row.getLeafRows().filter((r: any) => !r.getIsGrouped?.() && (table.canSelectRow?.(r.id) ?? true)).map((r) => r.id);
            const selected = ids.filter((id) => table.getIsRowSelected?.(id)).length;
            const all = ids.length > 0 && selected === ids.length;
            return createElement(Checkbox, {
                checked: all,
                indeterminate: selected > 0 && !all,
                disabled: ids.length === 0,
                onChange: () => (all ? table.deselectRows?.(ids) : table.selectRows?.(ids)),
                onClick: (e: any) => e.stopPropagation(),
                size: 'small',
                sx: { p: 0 },
                tabIndex: -1,
                ...checkboxInputProps({ 'aria-label': selectGroupLabel, ref: mixedRef(selected > 0 && !all) }),
            });
        }
        const rowId = row.id;
        const checked = table.getIsRowSelected?.(rowId) || false;
        const canSelect = table.canSelectRow?.(rowId) ?? true;
        return createElement(Checkbox, {
            checked,
            disabled: !canSelect,
            onChange: () => {
                if (canSelect) table.toggleRowSelected?.(rowId);
            },
            // Ticking the box must not also fire the row's `onRowClick` (e.g. navigate) —
            // mirror the actions cell. onChange still toggles selection.
            onClick: (e: any) => e.stopPropagation(),
            size: 'small',
            sx: { p: 0, opacity: canSelect ? 1 : 0.5 },
            tabIndex: -1,
            ...checkboxInputProps({ 'aria-label': selectRowLabel }),
        });
    },
    ...columnConfig,
    };
};

export interface ExpandToggleOptions {
    expandIcon?: ComponentType<any>;
    collapseIcon?: ComponentType<any>;
    expandLabel?: string;
    collapseLabel?: string;
}

/**
 * The expand/collapse arrow for one row, or `null` when the row can't expand. Shared by
 * the expander column and `expandPlacement="first-cell"`, so both behave identically.
 */
export const renderExpandToggle = (row: any, options: ExpandToggleOptions = {}) => {
    // Tree rows expose getCanExpand() = has children; detail-panel rows default true.
    if (row.getCanExpand && !row.getCanExpand()) return null;
    const { expandLabel = 'Expand row', collapseLabel = 'Collapse row' } = options;
    const ExpandIcon = options.expandIcon ?? KeyboardArrowDownOutlined;
    const CollapseIcon = options.collapseIcon ?? KeyboardArrowUpOutlined;
    const expanded = row.getIsExpanded();
    const toggleExpanded = row.getToggleExpandedHandler();
    return createElement(
        IconButton,
        {
            // Expanding a row must not also fire the row's `onRowClick`.
            onClick: (e: any) => { e.stopPropagation(); toggleExpanded(); },
            size: 'small',
            sx: { p: 0 },
            tabIndex: -1,
            'aria-label': expanded ? collapseLabel : expandLabel,
            'aria-expanded': expanded,
        },
        expanded ? createElement(CollapseIcon) : createElement(ExpandIcon),
    );
};

/** Auto-generated expand/collapse column for row detail panels. */
export const createExpandingColumn = <T extends Record<string, any>>(
    config: Partial<DataTableColumn<T>> & ExpandingColumnConfig,
): DataTableColumn<T> => {
    const { expandIcon, collapseIcon, expandLabel, collapseLabel, ...columnConfig } = config;
    return {
        id: DEFAULT_EXPAND_COLUMN_ID,
        maxSize: 60,
        minSize: 60,
        align: 'center',
        filterable: false,
        enableResizing: false,
        enableSorting: false,
        enableHiding: false,
        enablePinning: false,
        hideInExport: true,
        disableRowClick: true,
        header: '',
        // Group rows have their own toggle in the group label.
        cell: ({ row }) => ((row as any).getIsGrouped?.() ? null : renderExpandToggle(row, { expandIcon, collapseIcon, expandLabel, collapseLabel })),
        ...columnConfig,
    };
};
