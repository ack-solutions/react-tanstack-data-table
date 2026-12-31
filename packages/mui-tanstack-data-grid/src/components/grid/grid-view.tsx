/**
 * GridView — the div/CSS-Grid presentation layer (no HTML <table>).
 *
 * Column widths are CSS variables (`--col-<css-safe-id>-size`) so resize updates
 * one variable instead of re-rendering every cell. Dotted column ids (nested
 * accessorKeys) are sanitized for the var name only — `column.id` is unchanged
 * for filters/sort. Pinned columns are sticky with offsets from the same
 * numbers; rows are virtualized when enabled. Theming and density come from the
 * `--dt-*` tokens applied to the root.
 */
import { Box, Button, Skeleton } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import type { ColumnOf, HeaderOf, RowOf } from '../../types/tanstack.types';
import { flexRender } from '@tanstack/react-table';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { flushSync } from 'react-dom';

import { SortAscFeatherIcon, SortDescFeatherIcon } from '../icons';
import type { DataTableProps } from '../../types/data-table.types';
import type { UseDataTableResult } from '../../core/use-data-table';
import { GridRoot, GridScroller, GridGrid, GridHeader, GridHeaderRow, GridHeaderCell, GridBody, GridRow, GridCell, GridCellContent, GridListItem, GridDetailPanel, GridFooter, GridFooterRow, GridOverlay, GridErrorOverlay, GridRefreshIndicator, GridLoadingOverlay, GridPinnedTopBand, GridPinnedBottomBand } from './styled';
import { resolveSlotProps, mergeSx, joinClassNames } from './slot-utils';
import { GridBackToTop, backToTop as goBackToTop, useBackToTopVisible } from './back-to-top';
import { useHeadingWidths } from './use-heading-widths';
import { useKeyboardNav, type FocusedCell } from './use-keyboard-nav';
import { EditCell } from './edit-cell';
import { ColumnMenu } from './column-menu';
import { GridAnnouncer } from './grid-announcer';
import { computeColumnTotals, formatAggregation } from '../../utils/aggregation';
import { renderExpandToggle } from '../../utils/special-columns';
import { cellAttrs, COLUMN_KIND, getAlign, getPinnedStyle, logicalTextAlign, MemoRow, textWrapSx } from './cell-helpers';
import { GridFooterSection } from './grid-footer-section';
import { setNestedValue, coerceEditValue } from '../../utils/table-helpers';
import { columnSizeCssVar, columnSizeCssVarName } from '../../utils/column-helpers';
import { LocaleTextProvider } from '../../locale/locale-context';
import { DataTableToolbar } from '../toolbar/data-table-toolbar';
import { BulkActionsToolbar } from '../toolbar/bulk-actions-toolbar';
import { FilterChips, useAppliedFilters } from '../toolbar/filter-chips';
import type { DataTableExternalFilter } from '../../types/data-table.types';

const NO_EXTERNAL_FILTERS: DataTableExternalFilter[] = [];
import { useStableValue } from '../../core/hook-utils';
import { dataTableClasses } from '../../theme/classes';
import { DEFAULT_VARIANTS, type DataTableVariants } from '../../theme/tokens';

export interface GridViewProps<T extends Record<string, any>> extends DataTableProps<T> {
    engine: UseDataTableResult<T>;
}

// Stable empty band so list view (which has no pinned bands) doesn't allocate per render.
const EMPTY_ROWS: never[] = [];

export function GridView<T extends Record<string, any>>(props: GridViewProps<T>): ReactNode {
    const {
        engine,
        enableColumnResizing = false,
        enablePagination = false,
        rowsPerPageOptions = [5, 10, 25, 50, 100],
        enableClipboardCopy = false,
        enableAggregation = false,
        serverTotals,
        enableSelectAllMatching = false,
        hover = true,
        striped = false,
        fitToScreen = true,
        backToTop,
        onRowClick,
        selectOnRowClick,
        enableRowSelection,
        getRowClassName,
        getCellClassName,
        loading: loadingProp,
        keepRowsWhileLoading = false,
        skeletonRows = 5,
        noRowsMessage,
        emptyMessage,
        enableGlobalFilter,
        enableColumnFilter,
        enableColumnVisibility,
        enableColumnMenu = true,
        columnMenuOverlay = false,
        fitHeadings = false,
        columnMenuFilter = 'auto',
        enableColumnPinning,
        enableExport,
        enableDensitySelector,
        enableReset,
        resetActions,
        enableRefresh,
        enableSavedViews,
        enableLayoutControl,
        extraFilter,
        footerFilter,
        enableColumnReordering,
        renderBulkActions,
        renderBulkSummary,
        renderDetailPanel,
        expandPlacement = 'column',
        pinnedShadow = 'scroll',
        variants: variantsProp,
        renderToolbar,
        listView,
        onListViewChange,
        enableListView,
        renderListItem,
        rowHeight,
        toolbarVariant,
        toolbarTextMinWidth = 950,
        listViewBelowWidth,
        footerCompactBelowWidth,
        footerCompact: footerCompactMode = 'range',
        toolbarOverflow: toolbarOverflowProp,
        searchDebounceMs,
        searchVariant,
        enableFilterChips = false,
        externalFilters,
        slots,
        slotProps,
        sx,
        processRowUpdate,
        onProcessRowUpdateError,
        editMode = 'cell',
        onRowEditStart,
        onRowEditStop,
    } = props;

    const anyToolbarControl = !!(enableGlobalFilter || enableColumnFilter || enableColumnVisibility || enableColumnPinning || enableColumnReordering || enableExport || enableDensitySelector || enableReset || enableRefresh || enableSavedViews || enableListView || extraFilter);
    // The Layout control: on by default when the grid can save a layout and the toolbar is
    // shown anyway (never with the Views control); `true` also shows the toolbar for it.
    const layoutControlShown = enableLayoutControl ?? (anyToolbarControl && !enableSavedViews && engine.derived.layout.enabled);
    const showToolbar = anyToolbarControl || !!enableLayoutControl;
    // `slots.toolbar` fully replaces the toolbar; otherwise the built-in one
    // (which itself honours `renderToolbar` for rearranging controls).
    const ToolbarComponent = (slots?.toolbar ?? DataTableToolbar) as typeof DataTableToolbar;

    const SortAscIcon = slots?.sortIconAsc ?? SortAscFeatherIcon;
    const SortDescIcon = slots?.sortIconDesc ?? SortDescFeatherIcon;

    // Structural slot swaps + their slotProps — resolved ONCE here (never inside
    // render loops; row/cell run per cell per render). See slot-utils.ts for the
    // canonical wiring order.
    const RootSlot = slots?.root ?? GridRoot;
    const ScrollerSlot = slots?.scroller ?? GridScroller;
    const GridTrackSlot = slots?.grid ?? GridGrid;
    const HeaderSlot = slots?.header ?? GridHeader;
    const HeaderRowSlot = slots?.headerRow ?? GridHeaderRow;
    const HeaderCellSlot = slots?.headerCell ?? GridHeaderCell;
    const BodySlot = slots?.body ?? GridBody;
    const RowSlot = slots?.row ?? GridRow;
    const CellSlot = slots?.cell ?? GridCell;
    const ListItemSlot = slots?.listItem ?? GridListItem;
    const DetailPanelSlot = slots?.detailPanel ?? GridDetailPanel;
    const FooterSlot = slots?.footer ?? GridFooter;
    const BulkToolbarSlot = slots?.bulkActionsToolbar ?? BulkActionsToolbar;
    const LoadingOverlaySlot = slots?.loadingOverlay; // default stays skeleton rows
    const NoRowsOverlaySlot = slots?.noRowsOverlay; // default stays the localized text
    const ErrorOverlaySlot = slots?.errorOverlay; // default: localized message + Retry
    const rootSlotProps = resolveSlotProps(slotProps, 'root');
    const filterChipsSlotProps = resolveSlotProps(slotProps, 'filterChips');
    const FilterChipsSlot = (slots?.filterChips ?? FilterChips) as typeof FilterChips;
    const scrollerSlotProps = resolveSlotProps(slotProps, 'scroller');
    const gridSlotProps = resolveSlotProps(slotProps, 'grid');
    const headerSlotProps = resolveSlotProps(slotProps, 'header');
    const headerRowSlotProps = resolveSlotProps(slotProps, 'headerRow');
    const headerCellSlotProps = resolveSlotProps(slotProps, 'headerCell');
    const bodySlotProps = resolveSlotProps(slotProps, 'body');
    const rowSlotProps = resolveSlotProps(slotProps, 'row');
    const cellSlotProps = resolveSlotProps(slotProps, 'cell');
    const listItemSlotProps = resolveSlotProps(slotProps, 'listItem');
    const detailPanelSlotProps = resolveSlotProps(slotProps, 'detailPanel');
    const footerSlotProps = resolveSlotProps(slotProps, 'footer');
    const bulkActionsToolbarSlotProps = resolveSlotProps(slotProps, 'bulkActionsToolbar');
    const loadingOverlaySlotProps = resolveSlotProps(slotProps, 'loadingOverlay');
    const noRowsOverlaySlotProps = resolveSlotProps(slotProps, 'noRowsOverlay');
    const errorOverlaySlotProps = resolveSlotProps(slotProps, 'errorOverlay');

    const { table, refs, derived, state, actions } = engine;
    const locale = engine.localeText;
    const isTree = derived.isTree;
    // First non-special column carries the tree depth indentation.
    const firstDataColId = table.getVisibleLeafColumns().find((c) => !c.id.startsWith('_'))?.id;
    // `expandPlacement="first-cell"`: the engine skips the expander column and the arrow is
    // drawn at the start of the first data cell instead.
    const expandInFirstCell =
        expandPlacement === 'first-cell' && (isTree || !!(props.enableRowExpansion ?? props.enableExpanding));
    // aria-rowindex is page-global so it matches aria-rowcount (the grand total). Trees
    // grow/shrink as nodes expand, so their count is reported as unknown (-1) and the
    // index stays page/flatten-local.
    const ariaRowStart = isTree ? 0 : enablePagination ? state.pagination.pageIndex * state.pagination.pageSize : 0;
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [dragOverId, setDragOverId] = useState<string | null>(null);
    // The grid's own width, measured by the engine while a width prop needs it. It is measured
    // before the first paint; until then (and on the server) nothing switches, so the server's
    // HTML and the first client render agree.
    const gridWidth = derived.gridWidth;
    const below = (limit: number | undefined) => limit != null && gridWidth != null && gridWidth < limit;
    const resolvedToolbarVariant = toolbarVariant === 'auto' ? (below(toolbarTextMinWidth) ? 'icon' : 'text') : toolbarVariant;
    const footerCompact = below(footerCompactBelowWidth) && footerCompactMode;
    const toolbarOverflow = toolbarOverflowProp?.belowWidth == null || below(toolbarOverflowProp.belowWidth) ? toolbarOverflowProp : undefined;
    // List view: controlled via `listView`/`onListViewChange`, else an internal (toolbar-toggled)
    // state, else `listViewBelowWidth`. Only renders as a list when `renderListItem` is provided.
    const [internalListView, setInternalListView] = useState<boolean | undefined>(listView);
    const listViewActive = !!renderListItem && (listView ?? internalListView ?? below(listViewBelowWidth));
    const setListViewMode = useCallback((next: boolean) => {
        onListViewChange?.(next);
        if (listView === undefined) setInternalListView(next);
    }, [listView, onListViewChange]);
    const density = derived.density;
    // Applied column-filter rules for the chips strip (memoised on the filter state).
    const appliedFilters = useAppliedFilters(table, !!(enableFilterChips && enableColumnFilter));

    const rows = derived.rows;
    // Pinned-row bands (center = `rows`). Empty unless row pinning is active (client mode).
    // List view has no sticky bands (they're column-oriented), so keep the indices
    // contiguous by treating every row as a center row there.
    const topRows = listViewActive ? EMPTY_ROWS : derived.topRows;
    const bottomRows = listViewActive ? EMPTY_ROWS : derived.bottomRows;
    // Monotonic display index across bands → contiguous data-r / aria-rowindex:
    // top rows 0..T-1, center T..T+C-1, bottom T+C..T+C+B-1.
    const topCount = topRows.length;
    const allRenderedRows = topRows.length || bottomRows.length ? [...topRows, ...rows, ...bottomRows] : rows;
    // `loading` is the app's; `tableLoading` also covers the grid's own `onFetchData` reads.
    const busy = !!loadingProp || derived.tableLoading;
    // `keepRowsWhileLoading`: the old rows stay (faded) while there are any, else skeletons.
    const refreshing = keepRowsWhileLoading && busy && allRenderedRows.length > 0;
    const loading = keepRowsWhileLoading ? busy && !refreshing : !!loadingProp;
    const loadFailed = !loading && rows.length === 0 && derived.fetchError != null;
    // A message instead of rows. It is centred in what is in sight, so the scroller becomes a
    // size container for it (only then: containment is not free for the page's layout).
    const overlayShown = loading ? !!LoadingOverlaySlot : rows.length === 0;
    const rowVirtualizer = actions.renderRowModel.rowVirtualizer;
    // 'rows': the virtualizer draws what is in sight; 'paint': every row drawn, painting skipped
    // out of sight (the page or a pane scrolls the grid); 'off'.
    const isVirtual = derived.virtualization === 'rows';
    const paintRows = derived.virtualization === 'paint';
    const backToTopVisible = useBackToTopVisible(refs.tableContainerRef, backToTop);
    // Where the page (or a pane) scrolls the grid, the footer would sit after the last row; with
    // `backToTop` it stays at the bottom of what is in sight instead, so the button is reachable.
    const stickyFooterToView = !!backToTop && !derived.scrollLayout.bounded;

    // Publish column widths as CSS variables (recomputed only when the sizing or the columns change).
    // Var names use a CSS-safe id (dots → `_`) so nested accessorKey columns
    // like `unit.user.firstName` don't break `var(--col-…)` parsing.
    const columnSizeVars = useMemo(() => {
        const vars: Record<string, string> = {};
        for (const header of table.getFlatHeaders()) {
            vars[columnSizeCssVarName(header.column.id)] = `${header.getSize()}px`;
        }
        return vars;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [table.options.columns, table.getState().columnSizingInfo, table.getState().columnSizing, table.getState().columnVisibility, table.getState().columnOrder]);

    const totalSize = table.getTotalSize();
    const columnSizing = table.getState().columnSizing;
    const theme = useTheme();
    // `variants` merges key by key: built-in defaults ← theme defaultProps.variants ← the prop
    // (useThemeProps lets a prop object replace the theme's whole object, so merge here).
    const themeVariants = (theme.components as any)?.MuiTanstackDataGrid?.defaultProps?.variants as DataTableVariants | undefined;
    const variants = { ...DEFAULT_VARIANTS, ...themeVariants, ...variantsProp };
    const isRtl = theme.direction === 'rtl';
    // `fitHeadings`: plain-text headings only (a component knows its own width; set its `minSize`).
    const fitted = listViewActive ? [] : table.getVisibleLeafColumns().filter((c) => {
        const def = c.columnDef as any;
        return (def.fitHeadings ?? fitHeadings) && typeof def.header === 'string' && !def.wrapText && !c.id.startsWith('_');
    });
    useHeadingWidths(refs.tableContainerRef, fitted.map((c) => c.id), [
        // Compared by value: the columns may be a new array on every render.
        fitted.map((c) => `${c.columnDef.header}:${c.getCanSort()}`).join('\n'),
        density, theme, enableColumnMenu, columnMenuOverlay, expandInFirstCell, slots?.columnMenuIcon, slots?.sortIconAsc,
    ], actions.setHeadingWidths);
    // Multi-level (grouped) headers: when there's more than one header row, columns
    // must hold their exact widths so a group header spans its leaves pixel-perfectly
    // (flex-grow would stretch a group cell by less than its leaves and misalign them).
    const headerRowCount = table.getHeaderGroups().length;
    const isGrouped = headerRowCount > 1;
    // Full-width default: untouched columns grow to fill spare width (never shrinking
    // below their size, so wide tables scroll instead of cramming). A pinned, non-fit,
    // or user-sized column (manually resized or auto-fitted) instead holds its exact
    // width — so an auto-fit visibly snaps even under fitToScreen.
    const flexFor = (column: ColumnOf<T, any>): string => {
        const holdWidth = isGrouped || !fitToScreen || column.getIsPinned() || columnSizing?.[column.id] != null;
        const sizeVar = columnSizeCssVar(column.id);
        return holdWidth ? `0 0 ${sizeVar}` : `1 0 ${sizeVar}`;
    };

    // Resize start. Under `fitToScreen` an untouched column is flex-grown *wider* than
    // its `getSize()`; the instant a resize writes `columnSizing` the grow flips off
    // (see `flexFor`) and the width snaps back to that base — a visible leftward jump on
    // the first drag. Fix: seed the column's *rendered* width first, so `getSize()` (and
    // thus the width the drag starts from) already matches what the user sees and the
    // flex→fixed flip is a no-op. `flushSync` commits the seed before the native handler
    // captures the start size. Only the resized column is frozen — its neighbours keep
    // their share of the spare width, so nothing else moves. The native handler still
    // owns the drag math, `onChange`/`onEnd` mode, touch, and RTL.
    const beginColumnResize = (e: any, header: HeaderOf<T, any>) => {
        const column = header.column;
        const willFlex = fitToScreen && !isGrouped && !column.getIsPinned() && columnSizing?.[column.id] == null;
        if (willFlex) {
            const cell = (e.currentTarget as HTMLElement | null)?.closest('[role="columnheader"]') as HTMLElement | null;
            const rendered = cell ? cell.getBoundingClientRect().width : 0;
            // Only seed when the rendered width actually grew past the base size.
            if (rendered > 0 && Math.abs(rendered - column.getSize()) > 1) {
                flushSync(() => engine.api.columnResizing.resizeColumn(column.id, Math.round(rendered)));
            }
        }
        header.getResizeHandler()(e);
    };

    // Row click. `selectOnRowClick` toggles the row's selection on a click anywhere in the
    // row (respecting single/multi mode + per-row selectability); interactive controls
    // (checkbox, expander, actions), editable cells, and every cell of a `disableRowClick`
    // column stopPropagation, so this never fires from them. Composes with `onRowClick` —
    // both run when both are set.
    const rowClickable = !!onRowClick || !!selectOnRowClick;
    const handleRowClick = (e: any, row: RowOf<T>) => {
        if (selectOnRowClick && enableRowSelection && ((table as any).canSelectRow?.(row.id) ?? true)) {
            engine.api.selection.toggleRowSelection(row.id);
        }
        // Pivot rows are summaries, not the app's records: don't hand them to onRowClick.
        if (!derived.pivotActive) onRowClick?.(e, row);
    };

    // Pinned edge shadow, `pinnedShadow="scroll"`: track whether content is scrolled under
    // the left (start) / right (end) pinned columns, and expose it as root attributes the
    // CSS keys off. State only changes when a flag flips, so scrolling doesn't re-render.
    const hasPinnedColumns = (table as any).getStartLeafColumns().length > 0 || (table as any).getEndLeafColumns().length > 0;
    const trackScrollEdges = pinnedShadow === 'scroll' && hasPinnedColumns && !listViewActive;
    const [scrollEdges, setScrollEdges] = useState({ start: false, end: false });
    useEffect(() => {
        const el = refs.tableContainerRef.current;
        if (!el || !trackScrollEdges) return;
        const update = () => {
            const x = Math.abs(el.scrollLeft); // RTL scrollLeft runs negative
            const start = x > 0.5;
            const end = x + el.clientWidth < el.scrollWidth - 0.5;
            setScrollEdges((p) => (p.start === start && p.end === end ? p : { start, end }));
        };
        update();
        el.addEventListener('scroll', update, { passive: true });
        // Re-check when the viewport or the column track changes size (resize, column changes).
        const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
        ro?.observe(el);
        if (el.firstElementChild) ro?.observe(el.firstElementChild);
        return () => {
            el.removeEventListener('scroll', update);
            ro?.disconnect();
        };
    }, [trackScrollEdges, refs.tableContainerRef]);

    // Footer aggregation — client mode only (in server mode the row model is just the
    // loaded page, so totals would be silently page-scoped). Recompute when the filtered
    // (pre-pagination) row set OR a column's aggregation config changes.
    const aggregationEnabled = enableAggregation && !derived.isServerMode;
    const preModel = aggregationEnabled ? (table as any).getPrePaginationRowModel?.() : null;
    const aggKey = aggregationEnabled
        ? table.getAllLeafColumns().map((c) => {
            const a = (c.columnDef as any).aggregation;
            return `${c.id}:${typeof a === 'function' ? 'fn' : a ?? ''}`;
        }).join('|')
        : '';
    const columnTotals = useMemo(
        () => (aggregationEnabled ? computeColumnTotals(table) : {}),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [aggregationEnabled, preModel, aggKey],
    );
    // Totals the server worked out take the row's place in any mode; the label sits under the first data column.
    const visibleLeaf = table.getVisibleLeafColumns();
    const labelColumnId = serverTotals ? visibleLeaf.find((c) => !c.id.startsWith('_'))?.id : undefined;
    const showAggregation = serverTotals
        ? !!labelColumnId
        : aggregationEnabled && visibleLeaf.some((c) => columnTotals[c.id] != null);

    // ── Inline editing ────────────────────────────────────────────────────
    const [editing, setEditing] = useState<{ rowId: string; columnId: string } | null>(null);
    const isColEditable = (column: ColumnOf<T, any>, rowObj: any): boolean => {
        // Tree sub-rows (depth > 0) aren't editable: the local data update walks only the
        // top-level array, so a nested write would silently no-op.
        if ((rowObj.depth ?? 0) > 0) return false;
        const e = (column.columnDef as any).editable;
        return typeof e === 'function' ? !!e(rowObj.original) : !!e;
    };
    const commitEdit = (rowObj: any, column: ColumnOf<T, any>, value: any) => {
        setEditing(null);
        // Write to the column's accessor field (falling back to id) and compare via the
        // accessor, so columns where id !== accessorKey commit to the right field.
        // setNestedValue handles dot-path accessorKeys (e.g. 'address.city') by deep-setting.
        const field = ((column.columnDef as any).accessorKey as string) ?? column.id;
        if (value === rowObj.getValue(column.id)) return;
        const oldRow = rowObj.original;
        const newRow = setNestedValue(oldRow, field, value);
        if (processRowUpdate) {
            Promise.resolve(processRowUpdate(newRow, oldRow))
                .then((result) => engine.api.data.updateRow(rowObj.id, (result ?? newRow) as any))
                .catch((err) => onProcessRowUpdateError?.(err));
        } else {
            engine.api.data.updateRow(rowObj.id, newRow as any);
        }
    };

    // ── Whole-row edit mode (editMode: 'row') ──────────────────────────────
    // pendingValues are RAW (uncoerced) per columnId — coerced at Save, like cell mode.
    const [rowEditing, setRowEditing] = useState<{ rowId: string; pendingValues: Record<string, any> } | null>(null);
    const rowEditingRef = useRef(rowEditing);
    rowEditingRef.current = rowEditing;

    const enterRowEdit = (rowObj: any) => {
        if (!rowObj || (rowObj.depth ?? 0) > 0) return;
        const pendingValues: Record<string, any> = {};
        for (const cell of rowObj.getVisibleCells()) {
            if (isColEditable(cell.column, rowObj)) pendingValues[cell.column.id] = rowObj.getValue(cell.column.id);
        }
        if (Object.keys(pendingValues).length === 0) return; // nothing editable → no-op
        setEditing(null); // leave any single-cell edit
        setRowEditing({ rowId: rowObj.id, pendingValues });
        onRowEditStart?.({ row: rowObj });
    };
    // Latest enterRowEdit for the memoized handleCellActivate to call without going stale.
    const enterRowEditRef = useRef(enterRowEdit);
    enterRowEditRef.current = enterRowEdit;

    const cancelRowEdit = () => {
        const re = rowEditingRef.current;
        setRowEditing(null);
        if (re) {
            const rowObj = allRenderedRows.find((r) => r.id === re.rowId);
            if (rowObj) onRowEditStop?.({ row: rowObj as any, reason: 'cancel' });
        }
    };

    const commitRow = () => {
        const re = rowEditingRef.current;
        if (!re) return;
        const rowObj = allRenderedRows.find((r) => r.id === re.rowId);
        if (!rowObj) { setRowEditing(null); return; }
        const oldRow = rowObj.original;
        let newRow: any = oldRow;
        let dirty = false;
        for (const [colId, raw] of Object.entries(re.pendingValues)) {
            const col = table.getColumn(colId);
            const original = rowObj.getValue(colId);
            // Untouched fields hold the original (same object) — skip before coercing so a
            // date column (coerce makes a fresh Date) doesn't read as a phantom change.
            if (raw === original) continue;
            const coerced = coerceEditValue(raw, (col?.columnDef as any)?.type, original);
            const sameValue = coerced === original || (coerced instanceof Date && original instanceof Date && coerced.getTime() === original.getTime());
            if (sameValue) continue;
            const field = ((col?.columnDef as any)?.accessorKey as string) ?? colId;
            newRow = setNestedValue(newRow, field, coerced);
            dirty = true;
        }
        const finishStop = () => { setRowEditing(null); onRowEditStop?.({ row: rowObj as any, reason: 'save' }); };
        if (!dirty) { finishStop(); return; }
        if (processRowUpdate) {
            Promise.resolve(processRowUpdate(newRow, oldRow))
                .then((result) => { engine.api.data.updateRow(rowObj.id, (result ?? newRow) as any); finishStop(); })
                .catch((err) => onProcessRowUpdateError?.(err)); // keep the row in edit on reject
        } else {
            engine.api.data.updateRow(rowObj.id, newRow as any);
            finishStop();
        }
    };

    // Register the api.editing handlers (engine pre-seeds the namespace). No deps → each
    // render re-points to fresh closures; getters read the ref so they're always current.
    useEffect(() => {
        const ed = refs.apiRef.current?.editing;
        if (!ed) return;
        ed.startRowEdit = (rowId: string) => { const r = allRenderedRows.find((x) => x.id === rowId); if (r) enterRowEdit(r); };
        ed.saveRowEdit = () => commitRow();
        ed.cancelRowEdit = () => cancelRowEdit();
        ed.getEditingRowId = () => rowEditingRef.current?.rowId ?? null;
        ed.isRowInEditMode = (rowId: string) => rowEditingRef.current?.rowId === rowId;
    });

    // A page change can move the editing row off-page — cancel the in-flight row edit.
    useEffect(() => {
        if (rowEditingRef.current) cancelRowEdit();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.pagination.pageIndex]);

    // Keyboard navigation (WCAG grid): roving tabindex over header(row 0) + data rows.
    // Enter/F2 on an editable cell starts editing; otherwise it activates the cell's control.
    const handleCellActivate = useCallback((cell: FocusedCell) => {
        // List view has no editable per-column cells (renderListItem owns the row), so
        // skip the edit path and fall through to activating an interactive child.
        if (!listViewActive && cell.row > 0) {
            // data-r is the monotonic display index (+1), so index the combined band array.
            const r = allRenderedRows[cell.row - 1];
            const col = table.getVisibleLeafColumns()[cell.col];
            if (r && col && isColEditable(col, r)) {
                if (editMode === 'row') enterRowEditRef.current(r);
                else setEditing({ rowId: r.id, columnId: col.id });
                return;
            }
        }
        const container = refs.tableContainerRef.current;
        const el = container?.querySelector<HTMLElement>(`[data-r="${cell.row}"][data-c="${cell.col}"]`);
        if (!el) return;
        const interactive = el.querySelector<HTMLElement>('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="checkbox"], [role="menuitem"]');
        if (interactive) interactive.click();
        else el.click();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [allRenderedRows, table, refs.tableContainerRef, editMode, listViewActive]);

    // Space ticks: the row's box, or the header's "select all".
    const handleCellToggle = useCallback((cell: FocusedCell) => {
        const box = refs.tableContainerRef.current?.querySelector<HTMLInputElement>(
            `[data-r="${cell.row}"][data-c="${cell.col}"][data-col-kind="selection"] input[type="checkbox"]`,
        );
        box?.click(); // does nothing when the row can't be selected
        return !!box;
    }, [refs.tableContainerRef]);

    const kbd = useKeyboardNav({
        rowCount: allRenderedRows.length,
        colCount: listViewActive ? 1 : table.getVisibleLeafColumns().length,
        // No header row in list view → the first data row (1) is the home/tab-stop cell.
        minRow: listViewActive ? 1 : 0,
        containerRef: refs.tableContainerRef,
        // The virtualizer counts only center rows; keyboard row indices are display
        // indices (top band offsets them by topCount), so map back before scrolling.
        scrollToRow: isVirtual ? (i: number) => rowVirtualizer.scrollToIndex(i - topCount) : undefined,
        pageSize: enablePagination ? state.pagination.pageSize : 10,
        onActivate: handleCellActivate,
        onToggle: handleCellToggle,
    });

    // The height model is worked out by the engine (it also decides whether to virtualize).
    const { rootStyle, scrollerStyle } = derived.scrollLayout;
    const emptyText = noRowsMessage ?? emptyMessage ?? locale.noRows;
    const columnCount = listViewActive ? 1 : table.getVisibleLeafColumns().length;

    const renderHeader = () => {
        const headerGroups = table.getHeaderGroups();
        return headerGroups.map((hg, hgIndex) => (
            <HeaderRowSlot
                key={hg.id}
                {...headerRowSlotProps.rest}
                role="row"
                aria-rowindex={hgIndex + 1}
                className={joinClassNames(dataTableClasses.headerRow, headerRowSlotProps.className)}
                style={headerRowSlotProps.style}
                sx={headerRowSlotProps.sx}
            >
                {hg.headers.map((header, colIndex) => {
                    const column = header.column;
                    // Only the LEAF header row (the last group) participates in the roving
                    // tabindex / data-r-c grid; group header rows above it are decorative.
                    const isLeafRow = hgIndex === headerGroups.length - 1;
                    const isGroupHeader = (column.columns?.length ?? 0) > 0;
                    const align = getAlign(column);
                    const wrapText = !!(column.columnDef as any).wrapText;
                    const headerClassName = (column.columnDef as any).headerClassName as string | undefined;
                    const canSort = column.getCanSort();
                    // Group headers never sort/resize/menu — operations target leaves.
                    const canResize = enableColumnResizing && column.getCanResize() && !isGroupHeader;
                    // Special columns (_selection/_expanding/_actions) are never reorderable —
                    // guard by id so it holds even when column pinning (their usual fence) is off.
                    const canDrag = !!enableColumnReordering && !column.getIsPinned() && !column.id.startsWith('_');
                    const sorted = column.getIsSorted();
                    // Per-column ⋮ menu: leaf, non-placeholder, non-special columns only,
                    // unless the column or table opts out.
                    const showMenu =
                        enableColumnMenu !== false &&
                        !header.isPlaceholder &&
                        (column.columns?.length ?? 0) === 0 &&
                        !column.id.startsWith('_') &&
                        (column.columnDef as any).disableColumnMenu !== true;
                    const isDropTarget = dragOverId === column.id && draggingId !== null && draggingId !== column.id;
                    return (
                        <HeaderCellSlot
                            key={header.id}
                            // slotProps rest FIRST — the behavior props below can't be clobbered.
                            {...headerCellSlotProps.rest}
                            role="columnheader"
                            data-col-id={column.id}
                            {...cellAttrs(column)}
                            data-placeholder={header.isPlaceholder || undefined}
                            aria-colspan={header.colSpan > 1 ? header.colSpan : undefined}
                            {...(isLeafRow ? {
                                'data-r': 0,
                                'data-c': colIndex,
                                tabIndex: kbd.isFocused(0, colIndex) ? 0 : -1,
                                'aria-colindex': colIndex + 1,
                                onFocus: () => kbd.setFocused({ row: 0, col: colIndex }),
                            } : {})}
                            className={joinClassNames(dataTableClasses.headerCell, headerClassName, headerCellSlotProps.className)}
                            aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                            {...(canSort ? { onClick: column.getToggleSortingHandler() } : {})}
                            {...(canDrag ? {
                                onDragOver: (e: any) => { e.preventDefault(); if (dragOverId !== column.id) setDragOverId(column.id); },
                                onDragLeave: () => setDragOverId((cur) => (cur === column.id ? null : cur)),
                                onDrop: (e: any) => {
                                    e.preventDefault();
                                    const dragged = e.dataTransfer.getData('text/plain');
                                    if (dragged && dragged !== column.id) actions.handleColumnReorder(dragged, column.id);
                                    setDragOverId(null);
                                    setDraggingId(null);
                                },
                            } : {})}
                            sx={headerCellSlotProps.sx}
                            style={{
                                // Group headers span their leaves: size from header.getSize() (sum of
                                // leaves) inline — NOT the --col-<id> var, which is keyed by column.id
                                // and collides when a partly-pinned group splits into two header cells.
                                flex: isGroupHeader ? `0 0 ${header.getSize()}px` : flexFor(column),
                                width: isGroupHeader ? `${header.getSize()}px` : columnSizeCssVar(column.id),
                                // Right-aligned: the menu and arrow come BEFORE the title, so the title
                                // ends on the cell padding, where the values end.
                                flexDirection: align === 'right' ? 'row-reverse' : undefined,
                                justifyContent: align === 'center' ? 'center' : 'flex-start',
                                cursor: canSort ? 'pointer' : 'default',
                                gap: theme.spacing(0.5),
                                ...getPinnedStyle(column),
                                ...(isDropTarget ? { boxShadow: `inset ${isRtl ? -2 : 2}px 0 0 0 var(--dt-resize-handle)` } : {}),
                                // Slot style LAST — the only channel that can beat inline styles
                                // (sx can't). Overriding flex/width is at-your-own-risk (documented).
                                ...headerCellSlotProps.style,
                            }}
                        >
                            {/* Title + sort icon grow to fill (flex:1) so the ⋮ menu and the
                                resize handle are pushed to the trailing edge — matching MUI. */}
                            <Box
                                component="span"
                                data-header-main
                                sx={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: 0.5,
                                    flex: 1,
                                    minWidth: 0,
                                    flexDirection: align === 'right' ? 'row-reverse' : undefined,
                                    justifyContent: align === 'center' ? 'center' : 'flex-start',
                                    // The room the rows' expand arrow takes (its 24px slot and the gap after it), so the title starts where the values do.
                                    ...(expandInFirstCell && isLeafRow && column.id === firstDataColId && align !== 'right' ? { paddingInlineStart: `calc(24px + ${theme.spacing(0.5)})` } : null),
                                }}
                            >
                                <Box
                                    component="span"
                                    data-cell-content
                                    draggable={canDrag || undefined}
                                    onDragStart={canDrag ? (e) => { e.dataTransfer.setData('text/plain', column.id); e.dataTransfer.effectAllowed = 'move'; setDraggingId(column.id); } : undefined}
                                    onDragEnd={canDrag ? () => { setDraggingId(null); setDragOverId(null); } : undefined}
                                    sx={{ overflow: 'hidden', textAlign: logicalTextAlign(align), ...textWrapSx(wrapText), cursor: canDrag ? 'grab' : undefined }}
                                >
                                    {header.isPlaceholder ? null : flexRender(column.columnDef.header, header.getContext())}
                                </Box>
                                {/* Sort indicator: shown for any sortable column. Faint on cell hover
                                    when unsorted (an affordance that clicking sorts), solid once sorted.
                                    Size via CSS on the child icon (not props) so MUI *and* custom non-MUI
                                    icons (lucide/SVG) both render at 16px without receiving an `sx` prop. */}
                                {canSort ? (
                                    <Box
                                        component="span"
                                        aria-hidden
                                        sx={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            flexShrink: 0,
                                            '& > svg': { fontSize: 16, width: 16, height: 16 },
                                            opacity: sorted ? 1 : 0,
                                            transition: 'opacity 120ms',
                                            ...(sorted ? {} : { '[role="columnheader"]:hover &': { opacity: 0.45 } }),
                                        }}
                                    >
                                        {sorted === 'desc' ? <SortDescIcon /> : <SortAscIcon />}
                                    </Box>
                                ) : null}
                            </Box>
                            {showMenu ? (
                                <ColumnMenu
                                    column={column}
                                    engine={engine}
                                    enableColumnVisibility={enableColumnVisibility}
                                    enableColumnPinning={enableColumnPinning}
                                    // Gate the panel-opening items on the BUILT-IN control being mounted
                                    // (a custom slot replaces it and won't subscribe to the open signal),
                                    // so they're never dead actions.
                                    // `columnMenuFilter="always"`: the custom control says it opens a panel on request.
                                    enableColumnFilter={enableColumnFilter && (columnMenuFilter === 'always' || !slots?.columnFilterControl)}
                                    enableColumnsPanel={(enableColumnVisibility || enableColumnPinning || enableColumnReordering) && !slots?.columnVisibilityControl}
                                    enableRowGrouping={derived.rowGroupingActive}
                                    icon={slots?.columnMenuIcon}
                                    overlay={columnMenuOverlay}
                                    atStart={align === 'right'}
                                />
                            ) : null}
                            {canResize ? (
                                // Full-height hit area (easy to grab / double-click to autofit). The VISIBLE
                                // divider (::before) is the column's single vertical separator: a full-height
                                // line flush at the trailing edge, ALWAYS shown for resizable columns — subtle
                                // (border colour) at rest, accented + thicker on hover / while resizing.
                                <Box
                                    onMouseDown={(e) => beginColumnResize(e, header)}
                                    onTouchStart={(e) => beginColumnResize(e, header)}
                                    onClick={(e) => e.stopPropagation()}
                                    onDoubleClick={(e) => { e.stopPropagation(); engine.api.columnResizing.autoSizeColumn(column.id); }}
                                    title={locale.autoFitColumn}
                                    sx={{
                                        position: 'absolute',
                                        top: 0,
                                        insetInlineEnd: 0, // logical → flips to the left edge under RTL
                                        height: '100%',
                                        width: '11px',
                                        cursor: 'col-resize',
                                        userSelect: 'none',
                                        touchAction: 'none',
                                        '&::before': {
                                            content: '""',
                                            position: 'absolute',
                                            top: '50%',
                                            transform: 'translateY(-50%)',
                                            insetInlineEnd: 0, // flush at the column boundary (flips under RTL)
                                            height: '75%',
                                            width: column.getIsResizing() ? '2px' : '1px',
                                            background: column.getIsResizing() ? 'var(--dt-resize-handle)' : 'var(--dt-border-color)',
                                            transition: 'background 120ms, width 120ms',
                                        },
                                        '&:hover::before': { background: 'var(--dt-resize-handle)', width: '2px' },
                                    }}
                                />
                            ) : null}
                        </HeaderCellSlot>
                    );
                })}
            </HeaderRowSlot>
        ));
    };

    // `virtualIndex`: the row's place in the virtualizer, set only for a virtual row, which is measured
    // once drawn so rows taller than the estimate (wrapped text, two-line cells) keep the scroll true.
    const renderRow = (row: RowOf<T> | undefined, displayIndex: number, virtualIndex?: number) => {
        if (!row) return null;
        const isOdd = displayIndex % 2 === 1;
        const isSelected = table.getIsRowSelected?.(row.id) ?? false;
        const pinned = row.getIsPinned?.();
        // Row grouping: a group row has no record of its own (TanStack lends it its first child's
        // data), so it shows only its label + subtotals and never acts like a data row.
        const isGroupRow = !!row.getIsGrouped?.();
        // Tree mode uses the expander for sub-rows, not a detail panel (mutually exclusive).
        // Pinned rows live in a sticky band, so suppress their detail panel (deferred).
        const isExpanded = !isTree && !isGroupRow && !derived.pivotActive && !!renderDetailPanel && (row.getIsExpanded?.() ?? false) && !pinned;
        const rowClassName = getRowClassName?.({ row, index: displayIndex });
        // Whole-row edit: this row is open, and its first editable cell takes initial focus.
        const isEditingRow = !!rowEditing && rowEditing.rowId === row.id;
        const firstEditableColId = isEditingRow
            ? row.getVisibleCells().find((c) => isColEditable(c.column, row))?.column.id
            : undefined;
        // Pinned rows float across pages, so report their true data position (stable) rather
        // than a page-relative index that would change per page and collide with center rows.
        // +1 is 1-based; +headerRowCount skips the (possibly multiple, grouped) header rows.
        const ariaRowIndex = (pinned ? row.index : ariaRowStart + displayIndex) + (listViewActive ? 0 : headerRowCount) + 1;
        // List view: one full-width item per row (the caller's renderListItem owns the content).
        if (listViewActive) {
            return (
                <RowSlot
                    key={row.id}
                    ref={virtualIndex != null ? rowVirtualizer.measureElement : undefined}
                    data-index={virtualIndex}
                    data-row-id={row.id}
                    {...rowSlotProps.rest}
                    role="row"
                    aria-rowindex={ariaRowIndex}
                    aria-selected={isSelected || undefined}
                    className={joinClassNames(dataTableClasses.row, rowClassName, rowSlotProps.className)}
                    onClick={rowClickable ? (e: any) => live.current.handleRowClick(e, row) : undefined}
                    data-selected={isSelected || undefined}
                    data-stripe={(striped && isOdd) || undefined}
                    data-hover={hover || undefined}
                    data-clickable={rowClickable || undefined}
                    style={rowSlotProps.style}
                    sx={rowSlotProps.sx}
                >
                    <ListItemSlot
                        {...listItemSlotProps.rest}
                        role="gridcell"
                        data-r={displayIndex + 1}
                        data-c={0}
                        aria-colindex={1}
                        tabIndex={kbd.isFocused(displayIndex + 1, 0) ? 0 : -1}
                        onFocus={() => live.current.setFocused({ row: displayIndex + 1, col: 0 })}
                        className={joinClassNames(dataTableClasses.listItem, listItemSlotProps.className)}
                        style={listItemSlotProps.style}
                        sx={listItemSlotProps.sx}
                    >
                        {renderListItem!({ row: row.original, rowNode: row, api: engine.api, index: displayIndex, isSelected })}
                    </ListItemSlot>
                </RowSlot>
            );
        }
        return (
            <Fragment key={row.id}>
            <RowSlot
                {...rowSlotProps.rest}
                ref={virtualIndex != null ? rowVirtualizer.measureElement : undefined}
                data-index={virtualIndex}
                data-row-id={row.id}
                role="row"
                aria-rowindex={ariaRowIndex}
                aria-level={isTree ? row.depth + 1 : undefined}
                aria-expanded={(isTree && (row.getCanExpand?.() ?? false)) || isGroupRow ? row.getIsExpanded() : undefined}
                data-group-row={isGroupRow || undefined}
                className={joinClassNames(dataTableClasses.row, rowClassName, rowSlotProps.className)}
                aria-selected={isSelected || undefined}
                onClick={rowClickable && !isGroupRow ? (e: any) => live.current.handleRowClick(e, row) : undefined}
                data-selected={isSelected || undefined}
                data-stripe={(striped && isOdd) || undefined}
                data-hover={hover || undefined}
                data-clickable={rowClickable || undefined}
                style={rowSlotProps.style}
                sx={rowSlotProps.sx}
            >
                {row.getVisibleCells().map((cell, colIndex) => {
                    const column = cell.column;
                    const align = getAlign(column);
                    const def = column.columnDef as any;
                    const wrapText = !!def.wrapText;
                    const value = cell.getValue();
                    // What a cell shows under row grouping: a group row's own grouping column gets
                    // the label, its other columns their subtotal (or nothing); a data row leaves the
                    // grouped columns empty (the group row above already says the value).
                    // (TanStack calls every non-grouped cell of a group row "aggregated", so the
                    // built-in columns are checked first and only columns with an aggregation get one.)
                    const groupKind: 'label' | 'subtotal' | 'own' | 'empty' | null = isGroupRow
                        ? COLUMN_KIND[column.id] ? 'own'
                            : cell.getIsGrouped() ? 'label'
                                : cell.getIsAggregated() && (def.aggregation || def.aggregationFn || def.aggregatedCell) ? 'subtotal'
                                    : 'empty'
                        : cell.getIsPlaceholder() ? 'empty' : null;
                    const cellClassName = joinClassNames(
                        // `cellClassName` gets the row's data — a group row has none of its own.
                        isGroupRow ? undefined : typeof def.cellClassName === 'function'
                            ? def.cellClassName({ value, row: row.original })
                            : def.cellClassName,
                        getCellClassName?.({ row, columnId: column.id, value }),
                    );
                    const editable = !isGroupRow && groupKind !== 'empty' && isColEditable(column, row);
                    const cellEditing = !!editing && editing.rowId === row.id && editing.columnId === column.id;
                    const cellInRowEdit = isEditingRow && editable;
                    const cellOpen = cellEditing || cellInRowEdit;
                    // Clicks in this cell never reach the row's onClick: editable cells, an open
                    // editor, and columns opted out with `disableRowClick`. Stopping at the cell
                    // also covers a menu/dropdown the cell portals (React events bubble through portals).
                    const rowClickOff = editable || cellOpen || !!def.disableRowClick;
                    return (
                        <CellSlot
                            key={cell.id}
                            // slotProps rest FIRST — keyboard/edit/aria props below can't be clobbered.
                            {...cellSlotProps.rest}
                            role="gridcell"
                            data-col-id={column.id}
                            {...cellAttrs(column)}
                            data-r={displayIndex + 1}
                            data-c={colIndex}
                            tabIndex={kbd.isFocused(displayIndex + 1, colIndex) ? 0 : -1}
                            aria-colindex={colIndex + 1}
                            onFocus={() => live.current.setFocused({ row: displayIndex + 1, col: colIndex })}
                            onDoubleClick={editable ? (e: any) => { e.stopPropagation(); if (editMode === 'row') live.current.enterRowEdit(row); else setEditing({ rowId: row.id, columnId: column.id }); } : undefined}
                            onClick={rowClickOff ? (e: any) => e.stopPropagation() : undefined}
                            className={joinClassNames(dataTableClasses.cell, cellClassName, cellSlotProps.className)}
                            {...(cellSlotProps.sx ? { sx: cellSlotProps.sx } : {})}
                            style={{
                                flex: flexFor(column),
                                width: columnSizeCssVar(column.id),
                                justifyContent: cellOpen ? 'stretch' : align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start',
                                // An opted-out cell drops the row's pointer cursor, so it doesn't look clickable.
                                cursor: editable && !cellOpen ? 'text' : def.disableRowClick ? 'default' : undefined,
                                ...getPinnedStyle(column),
                                // Edit mode: a clean full-cell ring (no stray underline), after
                                // the pinned styles so it wins over a pinned cell's edge shadow.
                                ...(cellOpen ? { boxShadow: 'inset 0 0 0 2px var(--dt-resize-handle)', backgroundColor: 'var(--dt-row-bg)' } : {}),
                                ...cellSlotProps.style,
                            }}
                        >
                            {cellOpen ? (
                                <EditCell
                                    column={column}
                                    row={row}
                                    initialValue={value}
                                    align={align}
                                    onCommit={(v) => live.current.commitEdit(row, column, v)}
                                    onCancel={cellInRowEdit ? () => live.current.cancelRowEdit() : () => setEditing(null)}
                                    editMode={cellInRowEdit ? 'row' : 'cell'}
                                    value={cellInRowEdit ? rowEditing!.pendingValues[column.id] : undefined}
                                    onChange={cellInRowEdit ? (v) => setRowEditing((re) => (re ? { ...re, pendingValues: { ...re.pendingValues, [column.id]: v } } : re)) : undefined}
                                    onEnter={cellInRowEdit ? () => live.current.commitRow() : undefined}
                                    autoFocusEditor={cellInRowEdit ? column.id === firstEditableColId : true}
                                />
                            ) : (
                                <>
                                {expandInFirstCell && column.id === firstDataColId && !isGroupRow ? (
                                    // Fixed-width slot (empty when the row can't expand) so text stays
                                    // aligned; tree depth indents the arrow, not the text.
                                    <Box component="span" data-expand-toggle sx={{ display: 'inline-flex', justifyContent: 'center', flexShrink: 0, width: 24, marginInlineEnd: 0.5, marginInlineStart: isTree && row.depth ? `${row.depth * 16}px` : 0 }}>
                                        {renderExpandToggle(row, { expandIcon: slots?.expandIcon, collapseIcon: slots?.collapseIcon, expandLabel: locale.expandRow, collapseLabel: locale.collapseRow })}
                                    </Box>
                                ) : null}
                                <GridCellContent
                                    className={dataTableClasses.cellContent}
                                    data-cell-content
                                    data-wrap={wrapText || undefined}
                                    data-align={logicalTextAlign(align)}
                                    style={isTree && !expandInFirstCell && column.id === firstDataColId && row.depth ? { marginInlineStart: `${row.depth * 16}px` } : undefined}
                                >
                                    {groupKind === 'label' ? (
                                        <Box component="span" data-group-label sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, minWidth: 0, marginInlineStart: `${row.depth * 16}px`, fontWeight: 500 }}>
                                            {renderExpandToggle(row, { expandIcon: slots?.expandIcon, collapseIcon: slots?.collapseIcon, expandLabel: locale.expandRow, collapseLabel: locale.collapseRow })}
                                            <Box component="span" sx={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{flexRender(column.columnDef.cell, cell.getContext())}</Box>
                                            <Box component="span" data-group-count sx={{ color: 'text.secondary', fontWeight: 400, flexShrink: 0 }}>
                                                {locale.groupRowCount(row.getLeafRows().filter((r) => !r.getIsGrouped()).length)}
                                            </Box>
                                        </Box>
                                    ) : groupKind === 'subtotal' ? (
                                        def.aggregatedCell ? flexRender(def.aggregatedCell, cell.getContext()) : formatAggregation(typeof def.aggregation === 'string' ? def.aggregation : 'custom', cell.getValue())
                                    ) : groupKind === 'empty' ? null : (
                                        flexRender(column.columnDef.cell, cell.getContext())
                                    )}
                                </GridCellContent>
                                </>
                            )}
                        </CellSlot>
                    );
                })}
            </RowSlot>
            {isExpanded ? (
                <DetailPanelSlot
                    {...detailPanelSlotProps.rest}
                    role="row"
                    className={joinClassNames(dataTableClasses.detailPanel, detailPanelSlotProps.className)}
                    style={detailPanelSlotProps.style}
                    sx={detailPanelSlotProps.sx}
                >{renderDetailPanel!(row)}</DetailPanelSlot>
            ) : null}
            </Fragment>
        );
    };

    // ── Row memoisation ────────────────────────────────────────────────────────────────
    // Ticking one checkbox (or focusing / editing one cell) used to re-render EVERY visible
    // row and cell. Each row now re-renders only when one of its inputs changes:
    //  - `globalRowDeps`: everything renderRow reads that affects all rows (columns, layout,
    //    slots, callbacks that run during render). Identity-based (slots / slotProps by
    //    content), so an inline callback simply re-renders every row — never a stale row.
    //  - per-row: the row object, its index, selection, pin, expansion, edit and focus state.
    // Event handlers go through `live` (always the latest), so a skipped row never calls a
    // stale `onRowClick` / `processRowUpdate`.
    const live = useRef({ handleRowClick, commitEdit, cancelRowEdit, commitRow, enterRowEdit, setFocused: kbd.setFocused });
    live.current = { handleRowClick, commitEdit, cancelRowEdit, commitRow, enterRowEdit, setFocused: kbd.setFocused };
    const tableState = table.getState();
    // `slots` / `slotProps` written inline in JSX are new objects on every parent render;
    // compare them by content so that alone doesn't re-render every row.
    const stableSlots = useStableValue(slots);
    const stableSlotProps = useStableValue(slotProps);
    const globalRowDeps = [
        table.getVisibleLeafColumns(), tableState.columnVisibility, tableState.columnOrder, tableState.columnPinning, tableState.grouping, derived.pivotActive,
        columnSizing, fitToScreen, isGrouped, headerRowCount, ariaRowStart, listViewActive, isTree, expandInFirstCell,
        firstDataColId, editMode, rowClickable, hover, striped, locale, stableSlots, stableSlotProps, getCellClassName,
        getRowClassName, renderDetailPanel, renderListItem, props.getRowActions, props.isRowSelectable,
        props.enableRowSelection, CellSlot, RowSlot, ListItemSlot, DetailPanelSlot,
    ];
    const renderMemoRow = (row: RowOf<T> | undefined, displayIndex: number, virtualIndex?: number) => {
        if (!row) return null;
        const focusedCol = kbd.focused.row === displayIndex + 1 ? kbd.focused.col : -1;
        const deps = [
            ...globalRowDeps,
            row,
            displayIndex,
            table.getIsRowSelected?.(row.id) ?? false,
            row.getIsPinned?.(),
            row.getIsExpanded?.() ?? false,
            editing?.rowId === row.id ? editing.columnId : null,
            rowEditing?.rowId === row.id ? rowEditing.pendingValues : null,
            focusedCol,
            // A group row's checkbox reflects its child rows' selection.
            row.getIsGrouped?.() ? tableState.selectionState : null,
        ];
        return <MemoRow key={row.id} render={() => renderRow(row, displayIndex, virtualIndex)} deps={deps} />;
    };

    const renderBody = () => {
        if (loading) {
            // A custom loadingOverlay replaces the skeleton rows; else the default skeletons.
            if (LoadingOverlaySlot) {
                return (
                    <div role="row">
                        <GridLoadingOverlay {...loadingOverlaySlotProps.rest} role="gridcell" aria-colspan={columnCount} className={joinClassNames(dataTableClasses.loadingOverlay, loadingOverlaySlotProps.className)} style={loadingOverlaySlotProps.style} sx={loadingOverlaySlotProps.sx}>
                            <LoadingOverlaySlot />
                        </GridLoadingOverlay>
                    </div>
                );
            }
            return Array.from({ length: skeletonRows }).map((_, i) => (
                // Nothing to read out; `aria-busy` on the grid says it is loading.
                <GridRow key={`sk-${i}`} role="row" aria-hidden className={dataTableClasses.row}>
                    {listViewActive ? (
                        <GridListItem role="cell" className={dataTableClasses.listItem}><Skeleton width="60%" /></GridListItem>
                    ) : (
                        table.getVisibleLeafColumns().map((column) => (
                            <GridCell key={column.id} role="cell" className={dataTableClasses.cell} {...cellAttrs(column)} style={{ flex: flexFor(column), width: columnSizeCssVar(column.id), ...getPinnedStyle(column) }}>
                                <Skeleton width="80%" />
                            </GridCell>
                        ))
                    )}
                </GridRow>
            ));
        }
        if (loadFailed) {
            // Loading failed and there is nothing to show: say so (instead of "No rows") and
            // offer a retry. With rows already on screen the grid keeps them; the app is told
            // through `onFetchError`.
            const retry = () => engine.api.data.refresh();
            return (
                <div role="row">
                <GridErrorOverlay {...errorOverlaySlotProps.rest} role="gridcell" aria-colspan={columnCount} className={joinClassNames(dataTableClasses.errorOverlay, errorOverlaySlotProps.className)} style={errorOverlaySlotProps.style} sx={errorOverlaySlotProps.sx}>
                    {ErrorOverlaySlot ? (
                        <ErrorOverlaySlot error={derived.fetchError} onRetry={retry} />
                    ) : (
                        <>
                            <span role="alert">{locale.loadError}</span>
                            <Button size="small" variant="outlined" onClick={retry}>{locale.loadErrorRetry}</Button>
                        </>
                    )}
                </GridErrorOverlay>
                </div>
            );
        }
        if (rows.length === 0) {
            return (
                <div role="row">
                <GridOverlay {...noRowsOverlaySlotProps.rest} role="gridcell" aria-colspan={columnCount} className={joinClassNames(dataTableClasses.noRowsOverlay, noRowsOverlaySlotProps.className)} style={noRowsOverlaySlotProps.style} sx={noRowsOverlaySlotProps.sx}>
                    {NoRowsOverlaySlot ? <NoRowsOverlaySlot emptyText={emptyText} /> : emptyText}
                </GridOverlay>
                </div>
            );
        }
        if (isVirtual) {
            const virtualRows = rowVirtualizer.getVirtualItems();
            const paddingTop = virtualRows.length ? virtualRows[0].start : 0;
            const paddingBottom = virtualRows.length ? rowVirtualizer.getTotalSize() - virtualRows[virtualRows.length - 1].end : 0;
            return (
                <>
                    {paddingTop > 0 ? <div style={{ height: paddingTop }} /> : null}
                    {virtualRows.map((vr) => renderMemoRow(rows[vr.index], topCount + vr.index, vr.index))}
                    {paddingBottom > 0 ? <div style={{ height: paddingBottom }} /> : null}
                </>
            );
        }
        // Center rows start after the top band so their display index stays contiguous.
        return rows.map((row, i) => renderMemoRow(row, topCount + i));
    };

    // A pinned band (top or bottom) reuses renderRow with the band's display-index offset.
    const renderPinnedBand = (bandRows: RowOf<T>[], startDisplayIndex: number) =>
        bandRows.map((row, i) => renderMemoRow(row, startDisplayIndex + i));

    const renderAggregation = () => (
        <GridFooterRow role="row" data-summary-row="" className={dataTableClasses.footerRow}>
            {table.getVisibleLeafColumns().map((column) => {
                const align = getAlign(column);
                const total = serverTotals ? undefined : columnTotals[column.id];
                const isLabel = column.id === labelColumnId;
                const hasFigure = !!serverTotals && Object.prototype.hasOwnProperty.call(serverTotals.values, column.id);
                let text: ReactNode = total ? formatAggregation(total.kind, total.value) : '';
                if (serverTotals) {
                    if (isLabel) text = serverTotals.error ?? serverTotals.label ?? '';
                    else if (!hasFigure || serverTotals.error) text = '';
                    else if (serverTotals.loading || serverTotals.values[column.id] == null) text = <Skeleton width={64} sx={{ display: 'inline-block' }} />;
                    else text = serverTotals.values[column.id];
                }
                return (
                    <GridCell
                        key={column.id}
                        role="cell"
                        className={dataTableClasses.cell}
                        data-col-id={column.id}
                        {...cellAttrs(column)}
                        style={{
                            flex: flexFor(column),
                            width: columnSizeCssVar(column.id),
                            justifyContent: align === 'right' ? 'flex-end' : align === 'center' ? 'center' : 'flex-start',
                            ...getPinnedStyle(column),
                            ...(isLabel && serverTotals ? { overflow: 'visible' } : null),
                        }}
                    >
                        <Box
                            component="span"
                            data-summary-label={isLabel && serverTotals ? '' : undefined}
                            data-summary-error={isLabel && serverTotals?.error ? '' : undefined}
                            // The label may be longer than its column: it runs on over the empty cells beside it.
                            sx={isLabel && serverTotals ? { whiteSpace: 'nowrap', overflow: 'visible', position: 'relative', zIndex: 1, color: serverTotals.error ? 'error.main' : undefined } : { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        >
                            {text}
                        </Box>
                    </GridCell>
                );
            })}
        </GridFooterRow>
    );

    return (
        <LocaleTextProvider value={locale}>
        <RootSlot
            // dir first so slotProps.root can deliberately override it.
            dir={isRtl ? 'rtl' : undefined}
            // Pinned edge-shadow state for the CSS in GridRoot (see `pinnedShadow`).
            data-pinned-shadow={pinnedShadow}
            // Density tokens come from the matching CSS block in GridRoot.
            data-density={density}
            // Section variants: GridRoot maps each to tokens (CSS only).
            data-header-variant={variants.header}
            data-selection-variant={variants.selection}
            data-bulkbar-variant={variants.bulkBar}
            data-sticky-footer={stickyFooterToView ? '' : undefined}
            data-scrolled-start={scrollEdges.start && trackScrollEdges ? '' : undefined}
            data-scrolled-end={scrollEdges.end && trackScrollEdges ? '' : undefined}
            data-refreshing={refreshing ? '' : undefined}
            {...rootSlotProps.rest}
            className={joinClassNames(
                dataTableClasses.root,
                loading && dataTableClasses.loading,
                refreshing && dataTableClasses.refreshing,
                loadFailed && dataTableClasses.loadError,
                !loading && !loadFailed && allRenderedRows.length === 0 && dataTableClasses.empty,
                props.className, rootSlotProps.className)}
            // Merge (not replace) so slotProps.root.style adds properties without nuking
            // the whole style. The --dt-* token defaults are CSS in GridRoot (never inline,
            // so theme / sx overrides work); inline is only what this grid sets explicitly:
            // the `rowHeight` prop and the scroll-layout height (spread last, required).
            style={{ ...(rowHeight != null ? { '--dt-row-height': `${rowHeight}px` } : {}), ...rootSlotProps.style, ...rootStyle }}
            sx={mergeSx(sx, rootSlotProps.sx)}
        >
            <GridAnnouncer engine={engine} filterChipCount={enableFilterChips ? appliedFilters.filters.length + (externalFilters?.length ?? 0) : undefined} busy={busy} emptyText={typeof emptyText === 'string' ? emptyText : locale.noRows} />
            {showToolbar ? (
                <ToolbarComponent
                    engine={engine}
                    enableGlobalFilter={enableGlobalFilter}
                    enableColumnFilter={enableColumnFilter}
                    enableColumnVisibility={enableColumnVisibility}
                    enableColumnPinning={enableColumnPinning}
                    enableColumnReordering={enableColumnReordering}
                    enableExport={enableExport}
                    enableDensitySelector={enableDensitySelector}
                    enableReset={enableReset}
                    resetActions={resetActions}
                    enableRefresh={enableRefresh}
                    enableSavedViews={enableSavedViews}
                    enableLayoutControl={layoutControlShown}
                    enableListView={enableListView}
                    listView={listViewActive}
                    onToggleListView={setListViewMode}
                    toolbarVariant={resolvedToolbarVariant}
                    toolbarOverflow={toolbarOverflow}
                    searchDebounceMs={searchDebounceMs}
                    searchVariant={searchVariant}
                    extraFilter={extraFilter}
                    slots={slots}
                    slotProps={slotProps}
                    renderToolbar={renderToolbar}
                />
            ) : null}
            {derived.isSomeRowsSelected ? (
                // When there IS a toolbar, overlay it (absolute → no layout space, so selecting
                // rows never changes the grid height, and the header + its select-all checkbox
                // stay fully visible below). When there is NO toolbar, render the bar in normal
                // flow at the very top so it sits ABOVE the header instead of covering it (the
                // header + select-all must never be hidden — matching MUI X / AG Grid).
                <Box sx={showToolbar ? { position: 'absolute', top: 0, insetInline: 0, zIndex: 4 } : { flexShrink: 0 }}>
                    <BulkToolbarSlot
                        // slotProps.bulkActionsToolbar rest FIRST so the required props below
                        // (engine/selection handlers) can't be clobbered; sx/className/style are
                        // split out and forwarded onto the bar root by BulkActionsToolbar.
                        {...bulkActionsToolbarSlotProps.rest}
                        engine={engine}
                        selectedCount={derived.selectedRowCount}
                        selectionState={state.selectionState}
                        onClear={() => engine.api.selection.deselectAll()}
                        onCopy={enableClipboardCopy ? () => { void engine.api.clipboard.copySelectedRows(); } : undefined}
                        renderBulkActions={renderBulkActions}
                        renderBulkSummary={renderBulkSummary}
                        {...(enableSelectAllMatching ? {
                            totalCount: table.getRowCount(),
                            // Offered once the whole page is ticked and the filters leave more.
                            onSelectAllMatching: state.selectionState.type === 'include' && table.getIsAllRowsSelected() && derived.selectedRowCount < table.getRowCount()
                                ? () => engine.api.selection.selectAllMatching()
                                : undefined,
                        } : null)}
                        className={bulkActionsToolbarSlotProps.className}
                        style={bulkActionsToolbarSlotProps.style}
                        sx={bulkActionsToolbarSlotProps.sx}
                    />
                </Box>
            ) : null}
            {enableFilterChips ? (
                <FilterChipsSlot
                    {...filterChipsSlotProps.rest}
                    filters={appliedFilters.filters}
                    logic={appliedFilters.logic}
                    externalFilters={externalFilters ?? NO_EXTERNAL_FILTERS}
                    api={engine.api}
                    table={table}
                    locale={locale}
                    ClearIcon={slots?.clearIcon}
                    className={filterChipsSlotProps.className}
                    style={filterChipsSlotProps.style}
                    sx={filterChipsSlotProps.sx}
                />
            ) : null}
            <ScrollerSlot
                {...scrollerSlotProps.rest}
                ref={refs.tableContainerRef}
                role={isTree ? 'treegrid' : 'grid'}
                // Only when set, so a name given through `slotProps.scroller` stays.
                {...(props['aria-label'] != null ? { 'aria-label': props['aria-label'] } : null)}
                {...(props['aria-labelledby'] != null ? { 'aria-labelledby': props['aria-labelledby'] } : null)}
                aria-busy={busy || undefined}
                aria-rowcount={isTree ? -1 : derived.tableTotalRow + (listViewActive ? 0 : headerRowCount)}
                aria-colcount={columnCount}
                onKeyDown={kbd.onKeyDown}
                className={joinClassNames(dataTableClasses.scroller, scrollerSlotProps.className)}
                sx={scrollerSlotProps.sx}
                // scrollerStyle is the required fixed-height layout — internal wins per-property.
                style={{ ...scrollerSlotProps.style, ...scrollerStyle, ...(overlayShown ? { containerType: 'inline-size' } : null) }}
            >
                <GridTrackSlot
                    {...gridSlotProps.rest}
                    className={joinClassNames(dataTableClasses.grid, gridSlotProps.className)}
                    sx={gridSlotProps.sx}
                    // columnSizeVars/width/minWidth are required layout — spread AFTER slot style.
                    style={{ ...gridSlotProps.style, ...(listViewActive ? { width: '100%' } : { ...columnSizeVars, width: fitToScreen ? '100%' : totalSize, minWidth: totalSize }) } as CSSProperties}
                >
                    {listViewActive ? null : <HeaderSlot {...headerSlotProps.rest} role="rowgroup" className={joinClassNames(dataTableClasses.header, headerSlotProps.className)} style={headerSlotProps.style} sx={headerSlotProps.sx}>
                        {renderHeader()}
                        {refreshing ? <GridRefreshIndicator aria-hidden className={dataTableClasses.refreshIndicator} /> : null}
                    </HeaderSlot>}
                    {listViewActive && refreshing ? (
                        // No header to hang from: the top of the scroll box instead, taking no height.
                        <div aria-hidden style={{ position: 'sticky', top: 0, height: 0, zIndex: 'var(--dt-z-header)' as unknown as number }}>
                            <GridRefreshIndicator className={dataTableClasses.refreshIndicator} />
                        </div>
                    ) : null}
                    {!listViewActive && !loading && topRows.length ? (
                        // Parks just under the always-sticky header.
                        <GridPinnedTopBand role="rowgroup" data-rows="" className={dataTableClasses.pinnedTopBand} style={{ top: 'var(--dt-header-height)' }}>
                            {renderPinnedBand(topRows, 0)}
                        </GridPinnedTopBand>
                    ) : null}
                    <BodySlot {...bodySlotProps.rest} role="rowgroup" data-rows="" data-paint-rows={paintRows ? '' : undefined} className={joinClassNames(dataTableClasses.body, bodySlotProps.className)} style={bodySlotProps.style} sx={bodySlotProps.sx}>{renderBody()}</BodySlot>
                    {!listViewActive && !loading && bottomRows.length ? (
                        // Parks above the aggregation footer (when present), else at the viewport bottom.
                        <GridPinnedBottomBand role="rowgroup" data-rows="" className={dataTableClasses.pinnedBottomBand} style={{ bottom: showAggregation ? 'var(--dt-row-height)' : 0 }}>
                            {renderPinnedBand(bottomRows, topCount + rows.length)}
                        </GridPinnedBottomBand>
                    ) : null}
                    {!listViewActive && showAggregation ? (
                        // Sticky on the rowgroup: a sticky row inside a wrapper of its own height has nowhere to stick.
                        <div role="rowgroup" style={{ position: 'sticky', bottom: 0, zIndex: 'var(--dt-z-header)' as unknown as number }}>{renderAggregation()}</div>
                    ) : null}
                </GridTrackSlot>
            </ScrollerSlot>

            {enablePagination || footerFilter || backToTopVisible ? (
                <GridFooterSection
                    FooterSlot={FooterSlot}
                    footerSlotProps={footerSlotProps}
                    footerFilter={footerFilter}
                    enablePagination={enablePagination}
                    rowsPerPageOptions={rowsPerPageOptions}
                    pagination={state.pagination}
                    totalRows={derived.tableTotalRow}
                    api={engine.api}
                    locale={locale}
                    slots={slots}
                    slotProps={slotProps}
                    compact={footerCompact}
                    sticky={stickyFooterToView}
                    trailing={backToTopVisible ? (
                        <GridBackToTop
                            onClick={() => goBackToTop(refs.tableContainerRef.current)}
                            label={locale.backToTop}
                            Icon={slots?.backToTopIcon}
                            Slot={slots?.backToTop}
                            slotProps={slotProps?.backToTop}
                        />
                    ) : null}
                />
            ) : null}
        </RootSlot>
        </LocaleTextProvider>
    );
}
