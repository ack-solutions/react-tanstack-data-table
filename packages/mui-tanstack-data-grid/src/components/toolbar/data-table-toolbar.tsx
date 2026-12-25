/**
 * DataTableToolbar — surfaces engine capabilities as UI: a collapsible global
 * search (expands on click), column filters, column visibility, density, export
 * (CSV/Excel), refresh, reset, plus a caller `extraFilter` slot on the right.
 * Each control drives the headless engine through `engine.api` / `engine.actions`.
 */
import CheckOutlined from '@mui/icons-material/CheckOutlined';
import DensityLargeOutlined from '@mui/icons-material/DensityLargeOutlined';
import DensityMediumOutlined from '@mui/icons-material/DensityMediumOutlined';
import DensitySmallOutlined from '@mui/icons-material/DensitySmallOutlined';
import MoreVertOutlined from '@mui/icons-material/MoreVertOutlined';
import {
    Box,
    Collapse,
    Divider,
    IconButton,
    InputAdornment,
    ListItemIcon,
    ListItemText,
    ListSubheader,
    Menu,
    MenuItem,
    TextField,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import type { SxProps, Theme } from '@mui/material/styles';

import type { DataTableDensity } from '../../theme/tokens';
import type { DataTableSlots, DataTableSlotProps } from '../../types/slots.types';
import type { DataTableToolbarControls, SearchVariant, ToolbarOverflow, ToolbarOverflowControl, ToolbarVariant } from '../../types/data-table.types';
import type { ResetLayoutAction } from '../../types/api.types';
import { ToolbarButton } from './toolbar-button';
import type { UseDataTableResult } from '../../core/use-data-table';
import { resolveSlotProps, mergeSx, joinClassNames, pickDomProps } from '../grid/slot-utils';
import {
    ClearFeatherIcon,
    ColumnsFeatherIcon,
    DensityFeatherIcon,
    ExportFeatherIcon,
    GridViewFeatherIcon,
    ListViewFeatherIcon,
    RefreshFeatherIcon,
    ResetFeatherIcon,
    SearchFeatherIcon,
} from '../icons';
import { GridToolbar } from '../grid/styled';
import { dataTableClasses } from '../../theme/classes';
import { ColumnFilterControl } from './column-filter-control';
import { ColumnsPanel } from './columns-panel';
import { LayoutControl } from './layout-control';
import { ViewsControl } from './views-control';
import { useLocaleText } from '../../locale/locale-context';
import { textFieldInnerProps } from '../../utils/mui-compat';

export interface DataTableToolbarProps<T extends Record<string, any>> {
    engine: UseDataTableResult<T>;
    enableGlobalFilter?: boolean;
    enableColumnFilter?: boolean;
    enableColumnVisibility?: boolean;
    enableColumnPinning?: boolean;
    enableColumnReordering?: boolean;
    enableExport?: boolean;
    enableDensitySelector?: boolean;
    enableReset?: boolean;
    resetActions?: ResetLayoutAction[];
    enableRefresh?: boolean;
    enableSavedViews?: boolean;
    /** Show the Layout control (one saved layout). */
    enableLayoutControl?: boolean;
    enableListView?: boolean;
    listView?: boolean;
    onToggleListView?: (next: boolean) => void;
    toolbarVariant?: ToolbarVariant;
    toolbarOverflow?: ToolbarOverflow;
    /** Client-mode wait before the quick search filters the rows (see `DataTableProps.searchDebounceMs`). */
    searchDebounceMs?: number;
    searchVariant?: SearchVariant;
    extraFilter?: ReactNode;
    searchPlaceholder?: string;
    slots?: Partial<DataTableSlots>;
    slotProps?: DataTableSlotProps;
    renderToolbar?: (controls: DataTableToolbarControls) => ReactNode;
}

const DENSITY_ICON: Record<DataTableDensity, ComponentType<{ fontSize?: 'small' }>> = {
    compact: DensitySmallOutlined,
    standard: DensityMediumOutlined,
    comfortable: DensityLargeOutlined,
};

// Shared modern menu surface: rounded, lightly elevated, sensible min width.
const menuSlotProps = { paper: { elevation: 3, sx: { mt: 0.75, borderRadius: 2, minWidth: 200 } } } as const;

/**
 * Quick search. `searchVariant="field"` (default): the input is always shown. `"collapsed"`: a
 * Search icon that expands to the field (auto-focus, clear, auto-collapse when empty).
 */
function ToolbarSearch(props: {
    value: string;
    /** `immediate` applies the value at once (Enter, clear) instead of after the debounce. */
    onChange: (v: string, options?: { immediate?: boolean }) => void;
    placeholder: string;
    SearchIcon: ComponentType<{ fontSize?: 'small' }>;
    ClearIcon: ComponentType<{ fontSize?: 'small' }>;
    variant?: ToolbarVariant;
    searchVariant?: SearchVariant;
    sx?: SxProps<Theme>;
    className?: string;
    style?: CSSProperties;
}): ReactNode {
    // sx/className/style come from `slotProps.searchInput` when the default search
    // is styled (not swapped) — forward them onto the root so that path isn't inert.
    const { value, onChange, placeholder, SearchIcon, ClearIcon, variant = 'icon', searchVariant = 'field', sx, className, style } = props;
    const alwaysOpen = searchVariant === 'field';
    const locale = useLocaleText();
    const [open, setOpen] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const hasText = value.length > 0;
    const expanded = alwaysOpen || open || hasText;

    useEffect(() => {
        if (open) {
            const t = setTimeout(() => inputRef.current?.focus(), 210);
            return () => clearTimeout(t);
        }
    }, [open]);

    const field = (
        <TextField
            inputRef={inputRef}
            size="small"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') onChange((e.target as HTMLInputElement).value, { immediate: true }); }}
            onBlur={() => { if (!hasText) setOpen(false); }}
            placeholder={placeholder}
            sx={alwaysOpen
                ? { width: '100%', '& .MuiOutlinedInput-root': { borderRadius: 2, height: 36 } }
                : { width: 240, '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
            {...textFieldInnerProps({
                htmlInput: { 'aria-label': locale.toolbarSearch },
                input: {
                    startAdornment: (
                        <InputAdornment position="start">
                            <SearchIcon fontSize="small" />
                        </InputAdornment>
                    ),
                    endAdornment: hasText ? (
                        <InputAdornment position="end">
                            <IconButton size="small" edge="end" aria-label={locale.clearSearch} onClick={() => { onChange('', { immediate: true }); setOpen(false); if (alwaysOpen) inputRef.current?.focus(); }}>
                                <ClearIcon fontSize="small" />
                            </IconButton>
                        </InputAdornment>
                    ) : null,
                },
            })}
        />
    );

    if (alwaysOpen) {
        // Shrinks on a narrow toolbar (down to 120px) before the buttons wrap.
        return (
            <Box className={className} style={style} sx={mergeSx({ display: 'inline-flex', alignItems: 'center', flex: '0 1 240px', minWidth: 120 }, sx)}>
                {field}
            </Box>
        );
    }

    return (
        <Box className={className} style={style} sx={mergeSx({ display: 'inline-flex', alignItems: 'center' }, sx)}>
            {!expanded ? (
                <ToolbarButton variant={variant} icon={SearchIcon} label={locale.toolbarSearch} onClick={() => setOpen(true)} />
            ) : null}
            <Collapse in={expanded} orientation="horizontal" timeout={200} unmountOnExit>
                {field}
            </Collapse>
        </Box>
    );
}

export function DataTableToolbar<T extends Record<string, any>>(props: DataTableToolbarProps<T>): ReactNode {
    const {
        engine,
        enableGlobalFilter,
        enableColumnFilter,
        enableColumnVisibility,
        enableColumnPinning,
        enableColumnReordering,
        enableExport,
        enableDensitySelector,
        enableReset,
        resetActions,
        enableRefresh,
        enableSavedViews,
        enableLayoutControl,
        enableListView,
        listView,
        onToggleListView,
        toolbarVariant = 'icon',
        toolbarOverflow,
        searchDebounceMs,
        searchVariant,
        extraFilter,
        searchPlaceholder,
        slots,
        slotProps,
        renderToolbar,
    } = props;

    const SearchIcon = slots?.searchIcon ?? SearchFeatherIcon;
    const ClearIcon = slots?.clearIcon ?? ClearFeatherIcon;
    const DensityIcon = slots?.densityIcon ?? DensityFeatherIcon;
    const ColumnsIcon = slots?.columnsIcon ?? ColumnsFeatherIcon;
    const ExportIcon = slots?.exportIcon ?? ExportFeatherIcon;
    const RefreshIcon = slots?.refreshIcon ?? RefreshFeatherIcon;
    const ResetIcon = slots?.resetIcon ?? ResetFeatherIcon;

    const { api, derived, actions } = engine;
    const locale = engine.localeText;
    // Menus are portaled to <body>, outside the grid root's dir attribute.
    const direction = useTheme().direction;
    const densityLabel: Record<DataTableDensity, string> = {
        compact: locale.densityCompact,
        standard: locale.densityStandard,
        comfortable: locale.densityComfortable,
    };
    const [search, setSearch] = useState(engine.state.globalFilter || '');
    const [colAnchor, setColAnchor] = useState<HTMLElement | null>(null);
    const [densityAnchor, setDensityAnchor] = useState<HTMLElement | null>(null);
    const [exportAnchor, setExportAnchor] = useState<HTMLElement | null>(null);
    const [moreAnchor, setMoreAnchor] = useState<HTMLElement | null>(null);
    const moreBtnRef = useRef<HTMLElement | null>(null);
    // A control is under the More menu when the option is on, it is not kept, and no slot
    // replaces it (a custom control has its own button).
    const SLOT_OF: Record<ToolbarOverflowControl, keyof DataTableSlots> = {
        columns: 'columnVisibilityControl',
        density: 'densityControl',
        export: 'exportButton',
        refresh: 'refreshButton',
        reset: 'resetButton',
        viewToggle: 'viewModeToggle',
    };
    const inMore = (control: ToolbarOverflowControl) => !!toolbarOverflow && !(toolbarOverflow.keep ?? []).includes(control) && !slots?.[SLOT_OF[control]];
    // Anchor for opening the Columns panel on request from the header ⋮ "Manage columns" item.
    // The lastSignal ref (seeded to the mount-time value) makes this fire only on a NEW bump,
    // so the monotonic counter doesn't spuriously re-open the panel on remount.
    const colBtnRef = useRef<HTMLElement | null>(null);
    const lastColsSignal = useRef(engine.signals.columnsPanelSignal);
    useEffect(() => {
        if (engine.signals.columnsPanelSignal !== lastColsSignal.current) {
            lastColsSignal.current = engine.signals.columnsPanelSignal;
            if (engine.signals.columnsPanelSignal > 0) setColAnchor(colBtnRef.current ?? moreBtnRef.current);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [engine.signals.columnsPanelSignal]);

    // Quick search. The field updates on every key; the engine (which re-filters every row
    // in client mode) only after `searchDebounceMs`. Server mode already waits 400 ms before
    // fetching, so it passes each change straight through and never stacks a second wait.
    // Enter and clearing apply at once.
    const serverSearch = engine.derived.isServerFiltering;
    const debounceMs = serverSearch ? 0 : Math.max(0, searchDebounceMs ?? 200);
    const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const pendingSearchRef = useRef<string | null>(null);
    const commitSearch = (value: string) => {
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        searchTimerRef.current = null;
        pendingSearchRef.current = null;
        if (value !== (engine.state.globalFilter ?? '')) api.filtering.setGlobalFilter(value);
    };
    const commitSearchRef = useRef(commitSearch);
    commitSearchRef.current = commitSearch;
    const onSearch = (value: string, options?: { immediate?: boolean }) => {
        setSearch(value);
        if (options?.immediate || debounceMs === 0 || value === '') {
            commitSearch(value);
            return;
        }
        pendingSearchRef.current = value;
        if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
        searchTimerRef.current = setTimeout(() => commitSearchRef.current(value), debounceMs);
    };
    // A value still waiting when the toolbar unmounts is applied, not lost.
    useEffect(() => () => {
        if (pendingSearchRef.current !== null) commitSearchRef.current(pendingSearchRef.current);
    }, []);
    // The global filter changed from outside the field (reset, a saved view, the API):
    // show it, unless the user is mid-typing (their pending value wins).
    const engineSearch = engine.state.globalFilter ?? '';
    useEffect(() => {
        if (pendingSearchRef.current === null) setSearch(engineSearch);
    }, [engineSearch]);

    const hasActionGroup = enableColumnFilter || enableColumnVisibility || enableColumnPinning || enableColumnReordering || enableDensitySelector || enableExport;

    // Each built-in control is built once here, so the default layout and a
    // caller's `renderToolbar(controls)` share the exact same elements. Each is
    // swappable via slots.<key> and stylable via slotProps.<key>.
    const SearchInputCtl = slots?.searchInput ?? ToolbarSearch;
    const searchEl = enableGlobalFilter ? (
        <SearchInputCtl value={search} onChange={onSearch} placeholder={searchPlaceholder ?? locale.searchPlaceholder} SearchIcon={SearchIcon} ClearIcon={ClearIcon} variant={toolbarVariant} searchVariant={searchVariant} {...slotProps?.searchInput} />
    ) : null;

    const extraFilterEl = extraFilter ? <Box sx={{ display: 'inline-flex', alignItems: 'center' }}>{extraFilter}</Box> : null;

    const ViewsCtl = slots?.viewsControl ?? ViewsControl;
    const viewsEl = enableSavedViews ? <ViewsCtl engine={engine} slots={slots} variant={toolbarVariant} {...slotProps?.viewsControl} /> : null;
    const LayoutCtl = slots?.layoutControl ?? LayoutControl;
    const layoutEl = enableLayoutControl ? <LayoutCtl engine={engine} slots={slots} variant={toolbarVariant} {...slotProps?.layoutControl} /> : null;

    const FilterCtl = slots?.columnFilterControl ?? ColumnFilterControl;
    const filterEl = enableColumnFilter ? <FilterCtl engine={engine} slots={slots} variant={toolbarVariant} {...slotProps?.columnFilterControl} /> : null;

    const columnsEl = enableColumnVisibility || enableColumnPinning || enableColumnReordering ? (
        slots?.columnVisibilityControl ? (
            <slots.columnVisibilityControl engine={engine} enableColumnVisibility={enableColumnVisibility} enableColumnPinning={enableColumnPinning} enableColumnReordering={enableColumnReordering} icon={ColumnsIcon} {...slotProps?.columnVisibilityControl} />
        ) : (
        <>
            {inMore('columns') ? null : (
                <Box component="span" ref={colBtnRef} sx={{ display: 'inline-flex' }}>
                    <ToolbarButton variant={toolbarVariant} icon={ColumnsIcon} label={locale.toolbarColumns} onClick={(e: any) => setColAnchor(e.currentTarget)} {...slotProps?.columnVisibilityControl} />
                </Box>
            )}
            <ColumnsPanel
                engine={engine}
                anchorEl={colAnchor}
                open={!!colAnchor}
                onClose={() => setColAnchor(null)}
                enableColumnVisibility={enableColumnVisibility}
                enableColumnPinning={enableColumnPinning}
                enableColumnReordering={enableColumnReordering}
            />
        </>
        )
    ) : null;

    const densityEl = enableDensitySelector ? (
        slots?.densityControl ? (
            <slots.densityControl density={derived.density} onDensityChange={actions.setDensity} icon={DensityIcon} {...slotProps?.densityControl} />
        ) : (
        <>
            {inMore('density') ? null : <ToolbarButton variant={toolbarVariant} icon={DensityIcon} label={locale.toolbarDensity} onClick={(e: any) => setDensityAnchor(e.currentTarget)} {...slotProps?.densityControl} />}
            <Menu dir={direction} anchorEl={densityAnchor} open={!!densityAnchor} onClose={() => setDensityAnchor(null)} slotProps={menuSlotProps}>
                {(['compact', 'standard', 'comfortable'] as DataTableDensity[]).map((d) => {
                    const Icon = DENSITY_ICON[d];
                    const selected = derived.density === d;
                    return (
                        <MenuItem
                            key={d}
                            selected={selected}
                            onClick={() => {
                                actions.setDensity(d);
                                setDensityAnchor(null);
                            }}
                        >
                            <ListItemIcon><Icon fontSize="small" /></ListItemIcon>
                            <ListItemText primary={densityLabel[d]} />
                            {selected ? <CheckOutlined fontSize="small" color="primary" sx={{ ml: 2 }} /> : null}
                        </MenuItem>
                    );
                })}
            </Menu>
        </>
        )
    ) : null;

    const exportEl = enableExport ? (
        slots?.exportButton ? (
            <slots.exportButton onExportCSV={() => api.export.exportCSV()} onExportExcel={() => api.export.exportExcel()} icon={ExportIcon} {...slotProps?.exportButton} />
        ) : (
        <>
            {inMore('export') ? null : <ToolbarButton variant={toolbarVariant} icon={ExportIcon} label={locale.toolbarExport} onClick={(e: any) => setExportAnchor(e.currentTarget)} {...slotProps?.exportButton} />}
            <Menu dir={direction} anchorEl={exportAnchor} open={!!exportAnchor} onClose={() => setExportAnchor(null)} slotProps={menuSlotProps}>
                <ListSubheader sx={{ lineHeight: '32px', bgcolor: 'transparent' }}>{locale.exportAs}</ListSubheader>
                <MenuItem onClick={() => { void api.export.exportCSV(); setExportAnchor(null); }}>
                    <ListItemIcon><ExportIcon fontSize="small" /></ListItemIcon>
                    <ListItemText primary={locale.exportCSV} secondary=".csv" />
                </MenuItem>
                <MenuItem onClick={() => { void api.export.exportExcel(); setExportAnchor(null); }}>
                    <ListItemIcon><ExportIcon fontSize="small" /></ListItemIcon>
                    <ListItemText primary={locale.exportExcel} secondary=".xlsx" />
                </MenuItem>
            </Menu>
        </>
        )
    ) : null;

    const refreshEl = enableRefresh && !inMore('refresh') ? (
        slots?.refreshButton ? (
            <slots.refreshButton onRefresh={() => api.data.refresh()} icon={RefreshIcon} label={locale.toolbarRefresh} {...slotProps?.refreshButton} />
        ) : (
        <ToolbarButton variant={toolbarVariant} icon={RefreshIcon} label={locale.toolbarRefresh} onClick={() => api.data.refresh()} {...slotProps?.refreshButton} />
        )
    ) : null;

    const resetEl = enableReset && !inMore('reset') ? (
        slots?.resetButton ? (
            <slots.resetButton onReset={() => api.layout.reset(resetActions)} resetActions={resetActions} icon={ResetIcon} label={locale.toolbarReset} {...slotProps?.resetButton} />
        ) : (
        <ToolbarButton variant={toolbarVariant} icon={ResetIcon} label={locale.toolbarReset} onClick={() => api.layout.reset(resetActions)} {...slotProps?.resetButton} />
        )
    ) : null;

    // Grid ⇄ list toggle: shows the icon for the mode you'd switch TO.
    const GridViewIcon = slots?.gridViewIcon ?? GridViewFeatherIcon;
    const ListViewIcon = slots?.listViewIcon ?? ListViewFeatherIcon;
    const viewToggleEl = enableListView && !inMore('viewToggle') ? (
        slots?.viewModeToggle ? (
            <slots.viewModeToggle listView={listView} onToggle={onToggleListView} {...slotProps?.viewModeToggle} />
        ) : (
        <ToolbarButton
            variant={toolbarVariant}
            icon={listView ? GridViewIcon : ListViewIcon}
            label={listView ? locale.toolbarGridView : locale.toolbarListView}
            aria-pressed={!!listView}
            onClick={() => onToggleListView?.(!listView)}
            {...slotProps?.viewModeToggle}
        />
        )
    ) : null;

    // The controls under More, in the toolbar's order; each opens what its button opens,
    // anchored to the More button.
    const openFromMore = (open: (anchor: HTMLElement | null) => void) => {
        const anchor = moreBtnRef.current;
        setMoreAnchor(null);
        open(anchor);
    };
    const moreItems: { key: ToolbarOverflowControl; icon: ComponentType<any>; label: string; onClick: () => void }[] = [];
    if ((enableColumnVisibility || enableColumnPinning || enableColumnReordering) && inMore('columns')) {
        moreItems.push({ key: 'columns', icon: ColumnsIcon, label: locale.toolbarColumns, onClick: () => openFromMore(setColAnchor) });
    }
    if (enableDensitySelector && inMore('density')) {
        moreItems.push({ key: 'density', icon: DensityIcon, label: locale.toolbarDensity, onClick: () => openFromMore(setDensityAnchor) });
    }
    if (enableExport && inMore('export')) {
        moreItems.push({ key: 'export', icon: ExportIcon, label: locale.toolbarExport, onClick: () => openFromMore(setExportAnchor) });
    }
    if (enableRefresh && inMore('refresh')) {
        moreItems.push({ key: 'refresh', icon: RefreshIcon, label: locale.toolbarRefresh, onClick: () => openFromMore(() => api.data.refresh()) });
    }
    if (enableReset && inMore('reset')) {
        moreItems.push({ key: 'reset', icon: ResetIcon, label: locale.toolbarReset, onClick: () => openFromMore(() => api.layout.reset(resetActions)) });
    }
    if (enableListView && inMore('viewToggle')) {
        moreItems.push({ key: 'viewToggle', icon: listView ? GridViewIcon : ListViewIcon, label: listView ? locale.toolbarGridView : locale.toolbarListView, onClick: () => openFromMore(() => onToggleListView?.(!listView)) });
    }
    const MoreIcon = slots?.toolbarMoreIcon ?? MoreVertOutlined;
    const moreEl = moreItems.length ? (
        <>
            <Box component="span" ref={moreBtnRef} sx={{ display: 'inline-flex' }}>
                <ToolbarButton variant="icon" icon={MoreIcon} label={locale.toolbarMore} aria-haspopup="menu" onClick={(e: any) => setMoreAnchor(e.currentTarget)} />
            </Box>
            <Menu dir={direction} anchorEl={moreAnchor} open={!!moreAnchor} onClose={() => setMoreAnchor(null)} slotProps={menuSlotProps}>
                {moreItems.map(({ key, icon: ItemIcon, label, onClick }) => (
                    <MenuItem key={key} data-more-item={key} onClick={onClick}>
                        <ListItemIcon><ItemIcon fontSize="small" /></ListItemIcon>
                        <ListItemText primary={label} />
                    </MenuItem>
                ))}
            </Menu>
        </>
    ) : null;

    // `slotProps.toolbar` styles the built-in toolbar container (slots.toolbar,
    // which replaces the whole toolbar, is handled one level up in GridView).
    // The rest bag is filtered to DOM-safe props (data-*/aria-*/id/handlers): config-style
    // keys such as a legacy `refreshButtonProps: {…}` must not land on the `<div>`.
    const tb = resolveSlotProps(slotProps, 'toolbar');
    const tbDomProps = pickDomProps(tb.rest);

    // Caller-controlled layout: hand over the ready-made controls to arrange freely.
    if (renderToolbar) {
        const controls: DataTableToolbarControls = {
            search: searchEl,
            views: viewsEl,
            layout: layoutEl,
            filter: filterEl,
            columns: columnsEl,
            density: densityEl,
            export: exportEl,
            refresh: refreshEl,
            reset: resetEl,
            viewToggle: viewToggleEl,
            more: moreEl,
            extraFilter: extraFilterEl,
        };
        return (
            <GridToolbar {...tbDomProps} className={joinClassNames(dataTableClasses.toolbar, tb.className)} style={tb.style} sx={mergeSx(tb.sx)}>
                {renderToolbar(controls)}
            </GridToolbar>
        );
    }

    return (
        <GridToolbar {...tbDomProps} className={joinClassNames(dataTableClasses.toolbar, tb.className)} style={tb.style} sx={mergeSx(tb.sx)}>
            {/* All built-in tools left-aligned in a stable order (search first, then
                the column/data controls) — matching the MUI DataGrid toolbar. Only the
                caller's `extraFilter` slot is pushed to the trailing edge. */}
            {searchEl}
            {viewsEl}
            {layoutEl}
            {filterEl}
            {columnsEl}
            {densityEl}
            {exportEl}
            {hasActionGroup && (refreshEl || resetEl) ? (
                <Divider orientation="vertical" flexItem sx={{ mx: 0.5, my: 1 }} />
            ) : null}
            {refreshEl}
            {resetEl}
            {moreEl}
            {viewToggleEl || extraFilterEl ? (
                <>
                    <Box sx={{ flex: 1 }} />
                    {viewToggleEl}
                    {extraFilterEl}
                </>
            ) : null}
        </GridToolbar>
    );
}
