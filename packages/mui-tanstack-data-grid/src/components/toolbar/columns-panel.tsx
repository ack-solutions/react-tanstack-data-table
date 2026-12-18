/**
 * ColumnsPanel — the toolbar "Columns" popover: per-column show/hide (eye
 * toggle), pin left/right, and drag-to-reorder, plus Show all / Reset / Done.
 * Changes apply live through the engine API. The built-in selection/expander
 * columns (ids starting with "_") are excluded.
 */
import AlignHorizontalLeftOutlined from '@mui/icons-material/AlignHorizontalLeftOutlined';
import AlignHorizontalRightOutlined from '@mui/icons-material/AlignHorizontalRightOutlined';
import DragIndicatorOutlined from '@mui/icons-material/DragIndicatorOutlined';
import { Box, Button, Divider, IconButton, Popover, Tooltip, Typography } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useState, type ReactElement } from 'react';

import { EyeFeatherIcon, EyeOffFeatherIcon } from '../icons';
import { DEFAULT_ACTIONS_COLUMN_ID } from '../../types/column.types';
import type { UseDataTableResult } from '../../core/use-data-table';
import type { DataTableApi } from '../../types/api.types';
import type { DataTableLocaleText } from '../../types/locale.types';

const columnLabel = (col: any): string => {
    const header = col.columnDef?.header;
    return typeof header === 'string' && header ? header : col.id;
};

export interface ColumnsPanelProps<T extends Record<string, any>> {
    engine: UseDataTableResult<T>;
    anchorEl: HTMLElement | null;
    open: boolean;
    onClose: () => void;
    enableColumnVisibility?: boolean;
    enableColumnPinning?: boolean;
    enableColumnReordering?: boolean;
}

export interface ColumnsPanelContentProps {
    table: any;
    api: DataTableApi<any>;
    locale: DataTableLocaleText;
    /** The grid's column order (display order of the list). */
    columnOrder: string[];
    enableColumnVisibility?: boolean;
    enableColumnPinning?: boolean;
    enableColumnReordering?: boolean;
    /** Shows a Done button (the toolbar closes its popover with it). */
    onDone?: () => void;
}

/** The Columns panel body — shared by the toolbar popover and `<GridColumnsPanel>`. */
export function ColumnsPanelContent(props: ColumnsPanelContentProps): ReactElement {
    const { table, api, locale, columnOrder, enableColumnVisibility, enableColumnPinning, enableColumnReordering, onDone } = props;

    const dataCols = table.getAllLeafColumns().filter((c: any) => !c.id.startsWith('_'));
    const [dragId, setDragId] = useState<string | null>(null);

    // Display order DERIVES from the engine each render (sorted by columnOrder),
    // so Reset / header-drag / any external change stays in sync — no stale local
    // copy. Reorder is committed to the engine on drop, which re-derives this.
    const orderState = columnOrder;
    const orderedCols: any[] = orderState && orderState.length
        ? [...dataCols].sort((a, b) => {
            const ia = orderState.indexOf(a.id);
            const ib = orderState.indexOf(b.id);
            return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
        })
        : dataCols;

    const commitOrder = (ids: string[]) => {
        if (!enableColumnReordering) return;
        // Keep special columns out of the reordered data ids, on the correct side:
        // _selection/_expanding lead, the right-pinned _actions trails.
        const specialIds = table.getAllLeafColumns().map((c: any) => c.id).filter((id: string) => id.startsWith('_'));
        const leftSpecials = specialIds.filter((id: string) => id !== DEFAULT_ACTIONS_COLUMN_ID);
        const rightSpecials = specialIds.filter((id: string) => id === DEFAULT_ACTIONS_COLUMN_ID);
        api.columnOrdering.setColumnOrder([...leftSpecials, ...ids, ...rightSpecials]);
    };

    const handleDrop = (overId: string) => {
        if (!dragId || dragId === overId) {
            setDragId(null);
            return;
        }
        const ids = orderedCols.map((c) => c.id);
        const from = ids.indexOf(dragId);
        const to = ids.indexOf(overId);
        setDragId(null);
        if (from < 0 || to < 0) return;
        const next = [...ids];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        commitOrder(next);
    };

    const handleReset = () => {
        if (enableColumnVisibility) api.columnVisibility.resetColumnVisibility();
        if (enableColumnReordering) api.columnOrdering.resetColumnOrder();
        if (enableColumnPinning) api.columnPinning.resetColumnPinning();
        // Widths are part of the layout too: back to the column definitions' own sizes.
        api.columnResizing.resetColumnSizing();
    };

    return (
        <>
            <Typography variant="subtitle2" sx={{ px: 2, py: 1.25 }}>
                {locale.columnsManageTitle}
            </Typography>
            <Divider />

            <Box sx={{ maxHeight: 360, overflowY: 'auto', px: 0.75, py: 0.5 }}>
                {orderedCols.map((col) => {
                    const visible = col.getIsVisible();
                    const pinned = (({ start: 'left', end: 'right' } as any)[col.getIsPinned() as any] ?? false);
                    const canHide = !!enableColumnVisibility && col.getCanHide();
                    // Stepped aside because the grid is too narrow for it (`minGridWidth`): it comes back by itself.
                    const forRoom = api.columnVisibility.isHiddenForRoom(col.id);
                    const canPin = !!enableColumnPinning && col.getCanPin();
                    return (
                        <Box
                            key={col.id}
                            draggable={!!enableColumnReordering}
                            onDragStart={() => setDragId(col.id)}
                            onDragOver={(e) => { if (dragId) e.preventDefault(); }}
                            onDrop={() => handleDrop(col.id)}
                            onDragEnd={() => setDragId(null)}
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 0.25,
                                height: 36,
                                px: 0.5,
                                borderRadius: 1,
                                opacity: dragId === col.id ? 0.4 : 1,
                                '&:hover': { bgcolor: 'action.hover' },
                            }}
                        >
                            {enableColumnReordering ? (
                                <Box component="span" sx={{ display: 'inline-flex', color: 'text.disabled', cursor: 'grab', '& svg': { fontSize: 18 } }}>
                                    <DragIndicatorOutlined fontSize="small" />
                                </Box>
                            ) : null}

                            {canHide ? (
                                <Tooltip title={forRoom ? locale.columnNeedsRoom : visible ? locale.hideColumn : locale.showColumn}>
                                    <IconButton size="small" data-needs-room={forRoom ? '' : undefined} onClick={() => { if (!forRoom) api.columnVisibility.toggleColumn(col.id); }} sx={{ color: visible ? 'text.secondary' : 'text.disabled', cursor: forRoom ? 'default' : undefined }}>
                                        {visible ? <EyeFeatherIcon fontSize="small" /> : <EyeOffFeatherIcon fontSize="small" />}
                                    </IconButton>
                                </Tooltip>
                            ) : (
                                <Box sx={{ width: 30 }} />
                            )}

                            <Typography
                                variant="body2"
                                sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: visible ? 'text.primary' : 'text.disabled' }}
                            >
                                {columnLabel(col)}
                            </Typography>
                            {forRoom ? (
                                <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                                    {locale.columnNeedsRoom}
                                </Typography>
                            ) : null}

                            {canPin ? (
                                <>
                                    <Tooltip title={pinned === 'left' ? locale.unpin : locale.pinLeft}>
                                        <IconButton size="small" color={pinned === 'left' ? 'primary' : 'default'} onClick={() => (pinned === 'left' ? api.columnPinning.unpinColumn(col.id) : api.columnPinning.pinColumnLeft(col.id))}>
                                            <AlignHorizontalLeftOutlined fontSize="small" />
                                        </IconButton>
                                    </Tooltip>
                                    <Tooltip title={pinned === 'right' ? locale.unpin : locale.pinRight}>
                                        <IconButton size="small" color={pinned === 'right' ? 'primary' : 'default'} onClick={() => (pinned === 'right' ? api.columnPinning.unpinColumn(col.id) : api.columnPinning.pinColumnRight(col.id))}>
                                            <AlignHorizontalRightOutlined fontSize="small" />
                                        </IconButton>
                                    </Tooltip>
                                </>
                            ) : null}
                        </Box>
                    );
                })}
            </Box>

            <Divider />
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.5, py: 1 }}>
                {enableColumnVisibility ? (
                    <Button size="small" onClick={() => api.columnVisibility.showAllColumns()}>
                        {locale.columnsShowAll}
                    </Button>
                ) : null}
                <Box sx={{ flex: 1 }} />
                <Button size="small" color="inherit" onClick={handleReset}>
                    {locale.columnsReset}
                </Button>
                {onDone ? (
                    <Button size="small" variant="contained" disableElevation onClick={onDone}>
                        {locale.columnsDone}
                    </Button>
                ) : null}
            </Box>
        </>
    );
}

/** The toolbar "Columns" popover. */
export function ColumnsPanel<T extends Record<string, any>>(props: ColumnsPanelProps<T>): ReactElement {
    const { engine, anchorEl, open, onClose, enableColumnVisibility, enableColumnPinning, enableColumnReordering } = props;
    // `dir`: the popup is portaled to <body>, outside the grid root's own dir attribute.
    const direction = useTheme().direction;
    const menuHoriz = direction === 'rtl' ? 'left' : 'right';
    return (
        <Popover
            dir={direction}
            open={open}
            anchorEl={anchorEl}
            onClose={onClose}
            anchorOrigin={{ vertical: 'bottom', horizontal: menuHoriz }}
            transformOrigin={{ vertical: 'top', horizontal: menuHoriz }}
            slotProps={{ paper: { elevation: 3, sx: { mt: 0.75, borderRadius: 2, width: 320 } } }}
        >
            <ColumnsPanelContent
                table={engine.table}
                api={engine.api}
                locale={engine.localeText}
                columnOrder={engine.state.columnOrder}
                enableColumnVisibility={enableColumnVisibility}
                enableColumnPinning={enableColumnPinning}
                enableColumnReordering={enableColumnReordering}
                onDone={onClose}
            />
        </Popover>
    );
}
