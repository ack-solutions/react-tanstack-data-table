/**
 * The column-filter rule builder, shared by the toolbar's Filter popover and the standalone
 * `<GridFilterPanel>`: add / remove rules, per-type operators and value inputs, AND / OR, and
 * pending → Apply. Both read and write the grid's own filter state, so they stay in sync.
 */
import AddOutlined from '@mui/icons-material/AddOutlined';
import CloseOutlined from '@mui/icons-material/CloseOutlined';
import { Box, Button, Divider, FormControl, IconButton, InputLabel, MenuItem, Select, Stack, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { useMemo, type ComponentType, type KeyboardEvent, type ReactElement } from 'react';

import type { ColumnFilterRule } from '../../types/filter.types';
import type { DataTableLocaleText } from '../../types/locale.types';
import { getColumnType, isColumnFilterable } from '../../utils/column-helpers';
import { FilterValueInput } from './filter-value-input';
import { getOperators } from './operators';

export const NO_VALUE_OPS = ['isEmpty', 'isNotEmpty'];

/**
 * Enter pressed in a value box, which applies the filter. Not while an input method is composing,
 * and not in a box with its own list (a combobox), where Enter picks an option.
 */
export function isApplyKey(e: KeyboardEvent<HTMLElement>): boolean {
    const target = e.target as HTMLElement;
    return e.key === 'Enter' && !e.defaultPrevented && !e.nativeEvent.isComposing
        && target.tagName === 'INPUT' && target.getAttribute('role') !== 'combobox';
}

/** State + actions of the rule builder, read from the grid's table. */
export function useFilterRules(table: any, locale: DataTableLocaleText) {
    const filterState = table.getColumnFilterState?.() ?? { filters: [], logic: 'AND', pendingFilters: [], pendingLogic: 'AND' };
    const filters: ColumnFilterRule[] = filterState.pendingFilters || [];
    const filterLogic: 'AND' | 'OR' = filterState.pendingLogic || 'AND';
    const activeCount: number = table.getActiveColumnFilters?.()?.length || 0;

    const filterableColumns = useMemo(() => table.getAllLeafColumns().filter((c: any) => isColumnFilterable(c)), [table]);

    const operatorsFor = (columnId: string) => {
        const col = filterableColumns.find((c: any) => c.id === columnId);
        const type = getColumnType(col);
        const ops = getOperators(locale.operators);
        return (ops as any)[type] || ops.text;
    };

    const addFilter = (columnId?: string, operator?: string) => {
        let op = operator || '';
        if (columnId && !operator) op = operatorsFor(columnId)[0]?.value || 'contains';
        table.addPendingColumnFilter?.(columnId || '', op, '');
    };
    const updateFilter = (id: string, updates: Partial<ColumnFilterRule>) => table.updatePendingColumnFilter?.(id, updates);

    // Keep the value shape consistent with the operator: `between` carries a
    // `{ from, to }` object; scalar operators a primitive; no-value operators ''.
    const coerceValue = (op: string, prev: any) => {
        if (NO_VALUE_OPS.includes(op)) return '';
        const isObj = prev && typeof prev === 'object' && !Array.isArray(prev);
        if (op === 'between') return isObj ? prev : {};
        return isObj ? '' : prev; // leaving a range — its object is invalid for scalars
    };
    const hasRangeBound = (v: any) =>
        !!v && typeof v === 'object' && (String(v.from ?? '').trim() !== '' || String(v.to ?? '').trim() !== '');

    const handleColumnChange = (id: string, newColumnId: string, cur: ColumnFilterRule) => {
        const operators = operatorsFor(newColumnId);
        const valid = operators.some((o: any) => o.value === cur.operator);
        const newOp = valid ? cur.operator : operators[0]?.value || '';
        updateFilter(id, { columnId: newColumnId, operator: newOp, value: coerceValue(newOp, cur.value) });
    };
    const handleOperatorChange = (id: string, newOp: string, cur: ColumnFilterRule) => {
        updateFilter(id, { operator: newOp, value: coerceValue(newOp, cur.value) });
    };

    const pendingReady = filters.filter((f) => {
        if (!f.columnId || !f.operator) return false;
        if (NO_VALUE_OPS.includes(f.operator)) return true;
        if (f.operator === 'between') return hasRangeBound(f.value);
        return f.value != null && String(f.value).trim() !== '';
    }).length;
    const hasApplied = activeCount > 0;
    const canApply = pendingReady > 0 || (filters.length === 0 && hasApplied);

    return {
        filters, filterLogic, activeCount, filterableColumns, operatorsFor, addFilter, updateFilter,
        handleColumnChange, handleOperatorChange, hasApplied, canApply,
    };
}

export interface FilterPanelContentProps {
    table: any;
    locale: DataTableLocaleText;
    heading?: string;
    addFilterIcon?: ComponentType<any>;
    clearIcon?: ComponentType<any>;
    /** Called after Apply / Clear all (the toolbar closes its popover). */
    onDone?: () => void;
    /** Only the rules: no heading and no Apply / Clear all (`GridFilterPanel embedded`). */
    embedded?: boolean;
    sx?: SxProps<Theme>;
}

export function FilterPanelContent({ table, locale, heading, addFilterIcon, clearIcon, onDone, embedded = false, sx }: FilterPanelContentProps): ReactElement {
    const AddFilterIcon = addFilterIcon ?? AddOutlined;
    const ClearIcon = clearIcon ?? CloseOutlined;
    const rules = useFilterRules(table, locale);
    const { filters, filterLogic, filterableColumns, operatorsFor, addFilter, updateFilter, handleColumnChange, handleOperatorChange, hasApplied, canApply } = rules;

    const apply = () => {
        table.applyPendingColumnFilters?.();
        onDone?.();
    };
    const clearAll = () => {
        table.resetColumnFilter?.();
        onDone?.();
    };

    return (
        <Box sx={sx}>
            {embedded ? null : (
                <>
                    <Typography variant="subtitle2" sx={{ mb: 1 }}>{heading ?? locale.filterTitle}</Typography>
                    <Divider sx={{ mb: 2 }} />
                </>
            )}

            {filters.length > 1 ? (
                <Box sx={{ mb: 2 }}>
                    <FormControl size="small" sx={{ minWidth: 120 }}>
                        <InputLabel>{locale.filterLogic}</InputLabel>
                        <Select value={filterLogic} label={locale.filterLogic} onChange={(e) => table.setPendingFilterLogic?.(e.target.value)}>
                            <MenuItem value="AND">{locale.filterLogicAnd}</MenuItem>
                            <MenuItem value="OR">{locale.filterLogicOr}</MenuItem>
                        </Select>
                    </FormControl>
                </Box>
            ) : null}

            <Stack
                spacing={2}
                sx={{ mb: 2 }}
                // Embedded, the app has its own Apply (and often a form), so Enter is left to it.
                onKeyDown={embedded ? undefined : (e) => {
                    if (!isApplyKey(e)) return;
                    // Also keeps the key from pressing the button the focus returns to.
                    e.preventDefault();
                    if (canApply) apply();
                }}
            >
                {filters.map((filter) => {
                    const selectedColumn = filterableColumns.find((c: any) => c.id === filter.columnId);
                    const operators = filter.columnId ? operatorsFor(filter.columnId) : [];
                    const needsValue = !NO_VALUE_OPS.includes(filter.operator);
                    return (
                        // Wraps on a narrow screen (a phone) instead of overflowing the popover.
                        <Stack key={filter.id} direction="row" spacing={1} useFlexGap alignItems="center" sx={{ flexWrap: 'wrap' }}>
                            <FormControl size="small" sx={{ minWidth: 120 }}>
                                <InputLabel>{locale.filterColumn}</InputLabel>
                                <Select value={filter.columnId || ''} label={locale.filterColumn} onChange={(e) => handleColumnChange(filter.id, e.target.value as string, filter)}>
                                    {filterableColumns.map((c: any) => (
                                        <MenuItem key={c.id} value={c.id}>
                                            {typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id}
                                        </MenuItem>
                                    ))}
                                </Select>
                            </FormControl>

                            <FormControl size="small" sx={{ minWidth: 120 }}>
                                <InputLabel>{locale.filterOperator}</InputLabel>
                                <Select value={filter.operator || ''} label={locale.filterOperator} disabled={!filter.columnId} onChange={(e) => handleOperatorChange(filter.id, e.target.value as string, filter)}>
                                    {operators.map((o: any) => (
                                        <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                                    ))}
                                </Select>
                            </FormControl>

                            {needsValue && selectedColumn ? (
                                <FilterValueInput filter={filter} column={selectedColumn} onValueChange={(v) => updateFilter(filter.id, { value: v })} />
                            ) : null}

                            <IconButton size="small" color="error" aria-label={locale.filterRemove} onClick={() => table.removePendingColumnFilter?.(filter.id)}>
                                <ClearIcon fontSize="small" />
                            </IconButton>
                        </Stack>
                    );
                })}
            </Stack>

            <Button variant="outlined" size="small" startIcon={<AddFilterIcon />} onClick={() => addFilter()} disabled={!filterableColumns.length} sx={{ mb: 2 }}>
                {locale.filterAddFilter}
            </Button>

            {embedded ? null : (
            <Stack direction="row" spacing={1} justifyContent="flex-end">
                {hasApplied ? (
                    <Button variant="outlined" size="small" color="error" onClick={clearAll}>{locale.filterClearAll}</Button>
                ) : null}
                <Button variant="contained" size="small" onClick={apply} disabled={!canApply}>{locale.filterApply}</Button>
            </Stack>
            )}
        </Box>
    );
}
