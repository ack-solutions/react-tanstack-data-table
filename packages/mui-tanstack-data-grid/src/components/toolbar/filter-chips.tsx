/**
 * Active-filter chips: a strip under the toolbar that lists the APPLIED column-filter rules
 * (never the pending ones) and the app's own `externalFilters`. It is a second view of the
 * grid's filter state, with no filter logic of its own:
 *  - remove / edit / Clear all commit through `api.filtering.setColumnFilters(next, true)`,
 *    the same apply path as the Filter popover (page reset, `onColumnFilterChange(next, true)`,
 *    one server fetch);
 *  - the edit popover reuses `useFilterRules` (operators) and `FilterValueInput`;
 *  - external chips only call the app's `onEdit` / `onRemove`; the app owns that state.
 * Screen readers hear the result through the grid's existing announcer (filtered row count).
 */
import { Box, Button, ButtonBase, Divider, FormControl, InputLabel, MenuItem, Popover, Select, Stack, Tooltip, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import type { SxProps, Theme } from '@mui/material/styles';
import { useEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactElement, type ReactNode } from 'react';

import type { DataTableApi } from '../../types/api.types';
import type { ColumnFilterRule, ColumnFilterState } from '../../types/filter.types';
import type { DataTableExternalFilter } from '../../types/data-table.types';
import type { DataTableLocaleText } from '../../types/locale.types';
import { getColumnType, makeTypeCellFormatter } from '../../utils/column-helpers';
import { FilterValueInput } from '../filters/filter-value-input';
import { isApplyKey, NO_VALUE_OPS, useFilterRules } from '../filters/filter-panel-content';
import { GridFilterChipsRoot } from '../grid/styled';
import { joinClassNames } from '../grid/slot-utils';
import { dataTableClasses } from '../../theme/classes';
import { ClearFeatherIcon } from '../icons';

/** What a custom `slots.filterChips` receives (plus its `slotProps.filterChips`). */
export interface DataTableFilterChipsProps<T extends Record<string, any> = Record<string, any>> {
    /** The applied column-filter rules (empty when `enableColumnFilter` is off). */
    filters: ColumnFilterRule[];
    logic: 'AND' | 'OR';
    externalFilters: DataTableExternalFilter[];
    api: DataTableApi<T>;
    /**
     * The grid's TanStack table and locale. GridView passes them, because `api` is only filled in
     * after the grid's first render; a standalone strip reads them from `api` instead.
     */
    table?: any;
    locale?: DataTableLocaleText;
    /** Icon for a chip's remove button (`slots.clearIcon`). */
    ClearIcon?: ComponentType<{ fontSize?: 'small' | 'inherit' }>;
    sx?: SxProps<Theme>;
    className?: string;
    style?: CSSProperties;
}

const columnLabel = (column: any): string => (typeof column?.columnDef?.header === 'string' ? column.columnDef.header : column?.id ?? '');

/**
 * A date the way the column shows it (`valueFormatter`), or undefined when that can't be used: a
 * filter has no row, so a formatter that needs one is given up on. The day is passed as local
 * midnight, because `new Date('2026-12-25')` is the day before in the Americas.
 */
function formatLikeCell(def: any, value: any): unknown {
    if (typeof def?.valueFormatter !== 'function') return undefined;
    try {
        return def.valueFormatter({ value: /^\d{4}-\d{2}-\d{2}$/.test(String(value)) ? `${value}T00:00:00` : value, row: undefined });
    } catch {
        return undefined;
    }
}

/** "Status equals Paid": the column header, the operator's label, then the value formatted by type. */
export function filterChipLabel(rule: ColumnFilterRule, column: any, locale: DataTableLocaleText, operatorLabel: string): string {
    const head = `${columnLabel(column) || rule.columnId} ${operatorLabel}`;
    if (NO_VALUE_OPS.includes(rule.operator)) return head;
    const type = column ? getColumnType(column) : 'text';
    const format = makeTypeCellFormatter(column?.columnDef);
    const def = column?.columnDef;
    const one = (v: any): string => {
        if (v === null || v === undefined || v === '') return '…';
        const own = typeof def?.filterValueFormatter === 'function'
            ? def.filterValueFormatter(v, rule)
            : type === 'date' ? formatLikeCell(def, v) : undefined;
        if (typeof own === 'string' || typeof own === 'number') return String(own);
        if (type === 'boolean') return v === true || v === 'true' ? locale.booleanTrue : v === false || v === 'false' ? locale.booleanFalse : String(v);
        return String(format(v) ?? v);
    };
    const v = rule.value;
    if (rule.operator === 'between') return `${head} ${one(v?.from)} – ${one(v?.to)}`;
    if (Array.isArray(v)) return `${head} ${v.map(one).join(', ')}`;
    return `${head} ${one(v)}`;
}

function useLabel(table: any, locale: DataTableLocaleText) {
    const { operatorsFor } = useFilterRules(table, locale);
    return (rule: ColumnFilterRule) => {
        const column = table.getColumn?.(rule.columnId);
        const op = column ? operatorsFor(rule.columnId).find((o: any) => o.value === rule.operator) : undefined;
        return filterChipLabel(rule, column, locale, op?.label ?? rule.operator);
    };
}

/** One chip: two real buttons (edit, remove). Without a handler that part is plain text / absent. */
function Chip(props: {
    label: string;
    editName: string;
    removeName: string;
    outlined?: boolean;
    onEdit?: (anchor: HTMLElement) => void;
    onRemove?: () => void;
    ClearIcon: ComponentType<{ fontSize?: 'small' | 'inherit' }>;
    chipKey: string;
}): ReactElement {
    const { label, editName, removeName, outlined, onEdit, onRemove, ClearIcon, chipKey } = props;
    const text = (
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>
            {label}
        </Box>
    );
    return (
        <Box component="span" data-chip={chipKey} data-outlined={outlined || undefined} className="dt-filter-chip">
            <Tooltip title={label} enterDelay={600} disableInteractive>
                {onEdit ? (
                    <ButtonBase className="dt-filter-chip-label" aria-label={editName} onClick={(e) => onEdit(e.currentTarget)}>{text}</ButtonBase>
                ) : (
                    <Box component="span" className="dt-filter-chip-label">{text}</Box>
                )}
            </Tooltip>
            {onRemove ? (
                <ButtonBase className="dt-filter-chip-remove" aria-label={removeName} onClick={onRemove}>
                    <ClearIcon fontSize="inherit" />
                </ButtonBase>
            ) : null}
        </Box>
    );
}

/** The one-rule editor in the chip's popover: operator + value, Apply. Escape / click away cancels. */
function ChipEditor(props: { table: any; locale: DataTableLocaleText; rule: ColumnFilterRule; onApply: (next: ColumnFilterRule) => void }): ReactElement {
    const { table, locale, rule, onApply } = props;
    const { operatorsFor } = useFilterRules(table, locale);
    const [draft, setDraft] = useState<ColumnFilterRule>(rule);
    const column = table.getColumn?.(rule.columnId);
    const operators = operatorsFor(rule.columnId);
    const needsValue = !NO_VALUE_OPS.includes(draft.operator);
    return (
        <Stack spacing={1.5} sx={{ p: 2, width: 'min(360px, calc(100vw - 32px))', boxSizing: 'border-box' }} onKeyDown={(e) => { if (isApplyKey(e)) { e.preventDefault(); onApply(draft); } }}>
            <Typography variant="subtitle2">{columnLabel(column) || rule.columnId}</Typography>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap' }}>
                <FormControl size="small" sx={{ minWidth: 120 }}>
                    <InputLabel>{locale.filterOperator}</InputLabel>
                    <Select
                        value={draft.operator}
                        label={locale.filterOperator}
                        onChange={(e) => {
                            const op = e.target.value as string;
                            const value = NO_VALUE_OPS.includes(op) ? '' : op === 'between' ? (draft.value && typeof draft.value === 'object' && !Array.isArray(draft.value) ? draft.value : {}) : (draft.value && typeof draft.value === 'object' && !Array.isArray(draft.value) ? '' : draft.value);
                            setDraft({ ...draft, operator: op, value });
                        }}
                    >
                        {operators.map((o: any) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                    </Select>
                </FormControl>
                {needsValue && column ? <FilterValueInput filter={draft} column={column} onValueChange={(value) => setDraft({ ...draft, value })} /> : null}
            </Stack>
            <Stack direction="row" justifyContent="flex-end">
                <Button size="small" variant="contained" onClick={() => onApply(draft)}>{locale.filterApply}</Button>
            </Stack>
        </Stack>
    );
}

export function FilterChips<T extends Record<string, any>>(props: DataTableFilterChipsProps<T>): ReactElement | null {
    const { filters, logic, externalFilters, api, ClearIcon = ClearFeatherIcon, sx, className, style } = props;
    const table: any = props.table ?? api.table.getTable();
    const locale = props.locale ?? api.state.getLocaleText();
    const label = useLabel(table, locale);
    const direction = useTheme().direction;
    const rtl = direction === 'rtl';
    const [editing, setEditing] = useState<{ id: string; anchor: HTMLElement } | null>(null);
    const rootRef = useRef<HTMLDivElement | null>(null);
    // After a remove, where focus goes: the chip that took its place, else the previous one, else
    // (the strip is gone) the toolbar's Filter button, else the grid itself. Never <body>.
    // `keys` are the chips being removed: an app may take its own filter away later (after a
    // route change, a request), so the focus waits until they are gone.
    const afterRemove = useRef<{ keys: string[]; index: number } | null>(null);

    const commit = (next: ColumnFilterRule[]) => {
        const cur: ColumnFilterState = table.getColumnFilterState?.() ?? { filters: [], logic: 'AND', pendingFilters: [], pendingLogic: 'AND' };
        api.filtering.setColumnFilters({ ...cur, filters: next, pendingFilters: next, pendingLogic: cur.logic }, true);
    };
    const removable = filters.length + externalFilters.filter((f) => f.onRemove).length;
    const chipKeys = () => [...(rootRef.current?.querySelectorAll('[data-chip]') ?? [])].map((el) => el.getAttribute('data-chip')!);
    const remember = (key: string) => {
        afterRemove.current = { keys: [key], index: chipKeys().indexOf(key) };
    };

    useEffect(() => {
        const removed = afterRemove.current;
        if (!removed) return;
        const strip = rootRef.current;
        // The user has gone on to something else: leave the focus there.
        const active = document.activeElement;
        if (active && active !== document.body && !strip?.contains(active)) { afterRemove.current = null; return; }
        const left = chipKeys();
        if (removed.keys.some((key) => left.includes(key))) return;
        afterRemove.current = null;
        const chips = [...(strip?.querySelectorAll<HTMLElement>('[data-chip]') ?? [])];
        const button = chips[Math.min(removed.index, chips.length - 1)]?.querySelector<HTMLElement>('button')
            ?? strip?.querySelector<HTMLElement>('[data-clear-all]');
        if (button) { button.focus(); return; }
        // Through the table, not the DOM: this strip may be placed outside the grid.
        const box: HTMLElement | null | undefined = table.options.gridContainer?.current;
        const target = box?.closest('[data-density]')?.querySelector<HTMLElement>('[data-filter-button] button')
            ?? box?.querySelector<HTMLElement>('[data-r][data-c][tabindex="0"]');
        target?.focus();
    });

    const editingRule = editing ? filters.find((f) => f.id === editing.id) : undefined;
    const closeEditor = () => {
        const anchor = editing?.anchor;
        setEditing(null);
        anchor?.focus();
    };

    if (filters.length === 0 && externalFilters.length === 0) return null;

    const parts: ReactNode[] = [];
    filters.forEach((rule, i) => {
        if (i > 0) {
            parts.push(
                <Typography key={`logic-${rule.id}`} component="span" variant="caption" className="dt-filter-chips-logic">
                    {logic === 'OR' ? locale.filterLogicOr : locale.filterLogicAnd}
                </Typography>,
            );
        }
        const text = label(rule);
        parts.push(
            <Chip
                key={rule.id}
                chipKey={rule.id}
                label={text}
                editName={locale.filterChipEdit(text)}
                removeName={locale.filterChipRemove(text)}
                ClearIcon={ClearIcon}
                onEdit={(anchor) => setEditing({ id: rule.id, anchor })}
                onRemove={() => {
                    remember(rule.id);
                    commit(filters.filter((f) => f.id !== rule.id));
                }}
            />,
        );
    });
    if (filters.length && externalFilters.length) parts.push(<Divider key="divider" orientation="vertical" flexItem className="dt-filter-chips-divider" />);
    for (const ext of externalFilters) {
        const key = `external:${ext.id}`;
        parts.push(
            <Chip
                key={key}
                chipKey={key}
                outlined
                label={ext.label}
                editName={locale.filterChipEdit(ext.label)}
                removeName={locale.filterChipRemove(ext.label)}
                ClearIcon={ClearIcon}
                onEdit={ext.onEdit}
                onRemove={ext.onRemove ? () => { remember(key); ext.onRemove!(); } : undefined}
            />,
        );
    }

    return (
        <GridFilterChipsRoot ref={rootRef} role="group" aria-label={locale.filterChipsLabel} className={joinClassNames(dataTableClasses.filterChips, className)} style={style} sx={sx}>
            {parts}
            {removable > 0 ? (
                <Button
                    size="small"
                    variant="text"
                    data-clear-all=""
                    className="dt-filter-chips-clear"
                    onClick={() => {
                        // One handler, so React batches it into one render (one fetch in server
                        // mode). The grid's own rules first, then the app's external filters.
                        afterRemove.current = { keys: [...filters.map((f) => f.id), ...externalFilters.filter((f) => f.onRemove).map((f) => `external:${f.id}`)], index: 0 };
                        if (filters.length) commit([]);
                        for (const ext of externalFilters) ext.onRemove?.();
                    }}
                >
                    {locale.filterChipsClearAll}
                </Button>
            ) : null}
            <Popover
                dir={direction}
                open={!!editingRule}
                anchorEl={editing?.anchor}
                onClose={closeEditor}
                anchorOrigin={{ vertical: 'bottom', horizontal: rtl ? 'right' : 'left' }}
                transformOrigin={{ vertical: 'top', horizontal: rtl ? 'right' : 'left' }}
                slotProps={{ paper: { elevation: 3, sx: { mt: 0.75, borderRadius: 2 } } }}
            >
                {editingRule ? (
                    <ChipEditor
                        key={editingRule.id}
                        table={table}
                        locale={locale}
                        rule={editingRule}
                        onApply={(next) => {
                            const changed = next.operator !== editingRule.operator || JSON.stringify(next.value) !== JSON.stringify(editingRule.value);
                            if (changed) commit(filters.map((f) => (f.id === next.id ? next : f)));
                            closeEditor();
                        }}
                    />
                ) : null}
            </Popover>
        </GridFilterChipsRoot>
    );
}

/** Memo helper for GridView: the applied rules, only when the grid has column filtering. */
export function useAppliedFilters(table: any, enabled: boolean): { filters: ColumnFilterRule[]; logic: 'AND' | 'OR' } {
    const state: ColumnFilterState | undefined = enabled ? table.getColumnFilterState?.() : undefined;
    const filters = state?.filters;
    const logic = state?.logic ?? 'AND';
    return useMemo(
        () => ({ filters: enabled ? (table.getActiveColumnFilters?.() ?? []) : [], logic }),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [enabled, filters, logic],
    );
}
