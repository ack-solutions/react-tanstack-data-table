import { useMemo, useRef, useState } from 'react';
import { Avatar, Box, Button, Chip, Menu, MenuItem, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { ThemeProvider, createTheme, useTheme } from '@mui/material/styles';
import EditOutlined from '@mui/icons-material/EditOutlined';
import DeleteOutline from '@mui/icons-material/DeleteOutline';
import VisibilityOutlined from '@mui/icons-material/VisibilityOutlined';
import type { ColumnDef } from '@ackplus/mui-tanstack-data-grid';
import { DataTable, GridColumnsPanel, GridFilterPanel, createDataTableTheme, createRowPinAction, type DataTableApi, type DataTableVariants } from '@ackplus/mui-tanstack-data-grid';

import { columns, users, makeUsers } from './sample';

const page5 = { pagination: { pageIndex: 0, pageSize: 5 } };

export function DarkModeDemo() {
    // Toggling the theme's mode restyles the grid — it derives every colour from
    // the theme (and follows `colorSchemes` under `cssVariables` apps too).
    const [mode, setMode] = useState<'light' | 'dark'>('light');
    const theme = useMemo(() => createTheme({ palette: { mode } }), [mode]);
    return (
        <ThemeProvider theme={theme}>
            <Box sx={{ p: 1.5, bgcolor: 'background.default', borderRadius: 1 }}>
                <Button size="small" variant="outlined" onClick={() => setMode((m) => (m === 'dark' ? 'light' : 'dark'))} sx={{ mb: 1.5 }}>
                    Toggle theme — currently {mode}
                </Button>
                <DataTable
                    columns={columns}
                    data={users}
                    enableSorting
                    enableColumnResizing
                    enableColumnPinning
                    enableColumnVisibility
                    enablePagination
                    enableDensitySelector
                    initialState={{ pagination: { pageIndex: 0, pageSize: 5 }, columnPinning: { left: ['name'] } }}
                />
            </Box>
        </ThemeProvider>
    );
}

export function PersistenceDemo() {
    return (
        <DataTable
            columns={columns}
            data={makeUsers(48)}
            stateKey="docs-persistence-demo"
            enableSorting
            enableColumnResizing
            enableColumnReordering
            enableColumnPinning
            enableColumnVisibility
            enableDensitySelector
            enablePagination
            initialState={page5}
        />
    );
}

export function LayoutSaveDemo() {
    // Manual saving to a (fake) backend: the first save fails, so you can see the error state.
    const [mode, setMode] = useState<'auto' | 'manual'>('manual');
    const [log, setLog] = useState<string[]>([]);
    const failNext = useRef(true);
    const onLayoutSave = (layout: unknown) =>
        new Promise<void>((resolve, reject) => {
            setTimeout(() => {
                if (failNext.current) {
                    failNext.current = false;
                    setLog((l) => [`save failed (try again)`, ...l].slice(0, 3));
                    reject(new Error('offline'));
                } else {
                    setLog((l) => [`saved ${JSON.stringify(layout).length} bytes`, ...l].slice(0, 3));
                    resolve();
                }
            }, 600);
        });
    return (
        <Stack spacing={1}>
            <Segmented value={mode} onChange={(v) => setMode(v as 'auto' | 'manual')} options={['manual', 'auto']} label="layoutSave" />
            <DataTable
                key={mode}
                columns={columns}
                data={makeUsers(24)}
                layoutSave={mode}
                onLayoutSave={onLayoutSave}
                enableSorting
                enableColumnResizing
                enableColumnVisibility
                enableDensitySelector
                enablePagination
                initialState={page5}
            />
            <Typography variant="caption" color="text.secondary">{log.join(' · ') || 'Hide a column or change the density, then open Layout.'}</Typography>
        </Stack>
    );
}

export function HeightAutoDemo() {
    // Auto height (default): no bound → the grid is exactly as tall as its rows.
    return <DataTable columns={columns} data={makeUsers(5)} enableSorting />;
}

export function HeightCappedDemo() {
    // Capped: maxHeight on its own caps the body and scrolls; the header stays pinned.
    return <DataTable columns={columns} data={makeUsers(60)} maxHeight={260} enableSorting />;
}

export function HeightFillDemo() {
    // Fixed/fill: the grid fills its 340px parent, the body scrolls, and the header +
    // pagination footer stay pinned. Scroll the rows — header and footer hold.
    return (
        <Box sx={{ height: 340 }}>
            <DataTable
                columns={columns}
                data={makeUsers(80)}
                height="100%"
                enablePagination
                enableColumnPinning
                initialState={{ pagination: { pageIndex: 0, pageSize: 25 }, columnPinning: { left: ['name'] } }}
            />
        </Box>
    );
}

export function BackToTopDemo() {
    // Scroll the rows down more than one screen: "Back to top" shows in the footer.
    const data = useMemo(() => makeUsers(300), []);
    return <DataTable columns={columns} data={data} height={320} enableVirtualization backToTop />;
}

export function GridWidthDemo() {
    // Drag the box's corner: the toolbar drops its labels, then the grid becomes a list, then the
    // footer drops "Rows per page". All by the grid's own width, not the window's.
    const [width, setWidth] = useState<number | null>(null);
    return (
        <Box>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Grid width: {width ?? '…'} px</Typography>
            <Box sx={{ resize: 'horizontal', overflow: 'hidden', width: '100%', minWidth: 300, maxWidth: '100%', border: 1, borderColor: 'divider', borderStyle: 'dashed', borderRadius: 1, p: 1 }}>
                <DataTable
                    columns={columns}
                    data={users}
                    enableGlobalFilter
                    enableColumnVisibility
                    enableExport
                    enableListView
                    enablePagination
                    initialState={page5}
                    toolbarVariant="auto"
                    toolbarTextMinWidth={720}
                    listViewBelowWidth={560}
                    footerCompactBelowWidth={440}
                    onGridWidthChange={setWidth}
                    renderListItem={({ row }) => (
                        <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5, width: '100%' }}>
                            <Avatar sx={{ width: 28, height: 28, fontSize: 13, bgcolor: 'primary.main' }}>{row.name.charAt(0)}</Avatar>
                            <Typography variant="body2" sx={{ flexGrow: 1 }} noWrap>{row.name}</Typography>
                            <Chip size="small" label={row.role} />
                        </Stack>
                    )}
                />
            </Box>
        </Box>
    );
}

export function BasicDemo() {
    return <DataTable columns={columns} data={users} enableSorting enableColumnResizing enablePagination initialState={page5} />;
}

export function ListViewDemo() {
    return (
        <DataTable
            columns={columns}
            data={users}
            enableGlobalFilter
            enableListView
            renderListItem={({ row }) => (
                <Stack direction="row" sx={{ alignItems: 'center', gap: 2, width: '100%' }}>
                    <Avatar sx={{ width: 36, height: 36, bgcolor: 'primary.main', fontSize: 15 }}>{row.name.charAt(0)}</Avatar>
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography variant="body2" fontWeight={600} noWrap>{row.name}</Typography>
                        <Typography variant="body2" color="text.secondary" noWrap>{row.email} · {row.role}</Typography>
                    </Box>
                    <Chip size="small" label={row.status} color={row.status === 'active' ? 'success' : 'default'} />
                </Stack>
            )}
        />
    );
}

export function RowsPerPageDemo() {
    // Custom page-size choices via rowsPerPageOptions.
    return (
        <DataTable
            columns={columns}
            data={makeUsers(40)}
            enablePagination
            rowsPerPageOptions={[3, 6, 12]}
            initialState={{ pagination: { pageIndex: 0, pageSize: 6 } }}
        />
    );
}

export function ClipboardDemo() {
    // enableClipboardCopy adds a "Copy" action to the bulk-actions bar (select rows → Copy → paste as TSV).
    return (
        <DataTable
            columns={columns}
            data={users}
            enableRowSelection
            enableBulkActions
            enableClipboardCopy
            enablePagination
            initialState={page5}
            onClipboardCopy={(n) => console.log(`copied ${n} rows`)}
        />
    );
}

const facetedColumns: ColumnDef<(typeof users)[number], any>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name', size: 170 },
    // type:'select' with NO `options` → the filter auto-populates distinct values from the data.
    { id: 'role', header: 'Role', accessorKey: 'role', type: 'select', size: 150 } as ColumnDef<(typeof users)[number], any>,
    { id: 'status', header: 'Status', accessorKey: 'status', type: 'select', size: 150 } as ColumnDef<(typeof users)[number], any>,
];

export function FacetedFilterDemo() {
    return <DataTable columns={facetedColumns} data={makeUsers(40)} enableColumnFilter enablePagination initialState={page5} />;
}

export function SortingDemo() {
    return <DataTable columns={columns} data={users} enableSorting enablePagination initialState={page5} />;
}

export function FilteringDemo() {
    return <DataTable columns={columns} data={users} enableGlobalFilter enableColumnFilter enablePagination initialState={page5} />;
}

export function FilterChipsDemo() {
    // The page's own filter (a role picker above the grid) is shown in the grid's chips strip:
    // the app keeps the state, the chip only calls onEdit / onRemove.
    const [role, setRole] = useState<string | null>('Editor');
    const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);
    const rows = useMemo(() => (role ? users.filter((u) => u.role === role) : users), [role]);
    const externalFilters = role
        ? [{ id: 'role', label: `Role: ${role}`, onEdit: (anchor: HTMLElement) => setMenuAnchor(anchor), onRemove: () => setRole(null) }]
        : [];
    return (
        <Stack spacing={1}>
            <DataTable
                columns={columns}
                data={rows}
                enableGlobalFilter
                enableColumnFilter
                enableFilterChips
                externalFilters={externalFilters}
                enablePagination
                initialState={{
                    ...page5,
                    columnFilter: {
                        filters: [{ id: 'f1', columnId: 'status', operator: 'equals', value: 'active' }],
                        logic: 'AND',
                        pendingFilters: [{ id: 'f1', columnId: 'status', operator: 'equals', value: 'active' }],
                        pendingLogic: 'AND',
                    },
                }}
            />
            <Menu open={!!menuAnchor} anchorEl={menuAnchor} onClose={() => setMenuAnchor(null)}>
                {['Admin', 'Editor', 'Viewer'].map((r) => (
                    <MenuItem key={r} selected={r === role} onClick={() => { setRole(r); setMenuAnchor(null); }}>{r}</MenuItem>
                ))}
            </Menu>
        </Stack>
    );
}

export function PaginationDemo() {
    return <DataTable columns={columns} data={makeUsers(48)} enablePagination initialState={page5} />;
}

export function KeepRowsDemo() {
    const all = useMemo(() => makeUsers(60), []);
    return (
        <DataTable
            columns={columns}
            dataMode="server"
            enablePagination
            keepRowsWhileLoading
            initialState={page5}
            aria-label="Users"
            onFetchData={async ({ pagination, sorting }) => {
                await new Promise((resolve) => setTimeout(resolve, 1200)); // a slow server
                const { pageIndex, pageSize } = pagination ?? { pageIndex: 0, pageSize: 5 };
                const sort = sorting?.[0];
                const rows = sort
                    ? [...all].sort((a: any, b: any) => String(a[sort.id]).localeCompare(String(b[sort.id])) * (sort.desc ? -1 : 1))
                    : all;
                return { data: rows.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize), total: all.length };
            }}
        />
    );
}

export function SelectionDemo() {
    return (
        <DataTable
            columns={columns}
            data={users}
            enableRowSelection
            enableBulkActions
            enablePagination
            initialState={page5}
            renderBulkActions={(s) => (
                <Button size="small" variant="contained" color="inherit" onClick={() => window.alert(`Delete ${s.ids.length} row(s)`)}>
                    Delete
                </Button>
            )}
        />
    );
}

export function ColumnsDemo() {
    return (
        <DataTable
            columns={columns}
            data={users}
            enableColumnResizing
            enableColumnReordering
            enableColumnPinning
            enableColumnVisibility
            enablePagination
            initialState={{ pagination: { pageIndex: 0, pageSize: 5 }, columnPinning: { left: ['name'] } }}
        />
    );
}

const groupedColumns: ColumnDef<(typeof users)[number], any>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name', size: 160 },
    {
        id: 'contact',
        header: 'Contact',
        columns: [
            { id: 'email', header: 'Email', accessorKey: 'email', size: 200 },
            { id: 'role', header: 'Role', accessorKey: 'role', size: 120 },
        ],
    },
    { id: 'status', header: 'Status', accessorKey: 'status', size: 120 },
] as ColumnDef<(typeof users)[number], any>[];

export function GroupedHeaderDemo() {
    // "Contact" spans Email + Role — the group header lines up exactly with its leaf columns.
    return <DataTable columns={groupedColumns} data={users} enablePagination initialState={page5} />;
}

export function RtlDemo() {
    // Flip direction to rtl on the theme; the grid mirrors layout (pinned side, resize
    // handle, sort/menu placement, text alignment) automatically.
    return (
        <ThemeProvider theme={(outer) => createTheme(outer, { direction: 'rtl' })}>
            <DataTable
                columns={columns}
                data={users}
                enableColumnPinning
                enableColumnResizing
                enableSorting
                enableColumnFilter
                enableFilterChips
                enableRowSelection
                enableBulkActions
                enablePagination
                stateKey="docs-rtl"
                initialState={{
                    pagination: page5.pagination,
                    columnPinning: { left: ['name'] },
                    columnFilter: {
                        filters: [{ id: 'f1', columnId: 'status', operator: 'equals', value: 'active' }],
                        logic: 'AND',
                        pendingFilters: [{ id: 'f1', columnId: 'status', operator: 'equals', value: 'active' }],
                        pendingLogic: 'AND',
                    },
                }}
            />
        </ThemeProvider>
    );
}

export function ColumnMenuDemo() {
    // Hover a header (or focus it and press Enter) → the ⋮ menu: sort asc/desc/clear, autosize, hide.
    return (
        <DataTable
            columns={columns}
            data={users}
            enableColumnMenu
            enableColumnResizing
            enableColumnVisibility
            enablePagination
            initialState={page5}
        />
    );
}

export function ExportDemo() {
    return <DataTable columns={columns} data={users} enableExport exportFilename="users" enablePagination initialState={page5} />;
}

export function ToolbarLayoutDemo() {
    return (
        <DataTable
            columns={columns}
            data={users}
            enableGlobalFilter
            enableColumnFilter
            enableColumnVisibility
            enableDensitySelector
            enableExport
            enableRefresh
            enableReset
            enablePagination
            initialState={page5}
            // Rearrange the built-in controls: actions on the left, search on the right.
            renderToolbar={(c) => (
                <>
                    {c.columns}{c.density}{c.export}{c.refresh}{c.reset}
                    <Box sx={{ flex: 1 }} />
                    {c.filter}{c.search}
                </>
            )}
        />
    );
}

export function PinningDemo() {
    return (
        <DataTable
            columns={columns}
            data={users}
            enableColumnPinning
            enableColumnVisibility
            enableRowSelection
            enablePagination
            initialState={{ pagination: { pageIndex: 0, pageSize: 5 }, columnPinning: { left: ['_selection', 'name'], right: ['actions'] } }}
        />
    );
}

export function ExpansionDemo() {
    return (
        <DataTable
            columns={columns}
            data={users}
            enableRowExpansion
            enablePagination
            initialState={page5}
            renderDetailPanel={(row) => (
                <div style={{ padding: 8, fontSize: 14 }}>
                    <strong>{row.original.name}</strong> — {row.original.email} · {row.original.role} · {row.original.status}
                </div>
            )}
        />
    );
}

const brandedTheme = createTheme({
    palette: { tanstackDataGrid: { headerBg: '#eef2ff', headerColor: '#4338ca', borderColor: '#e0e7ff' } },
    components: {
        MuiTanstackDataGrid: {
            defaultProps: { density: 'compact', striped: true },
            styleOverrides: {
                header: { textTransform: 'uppercase', letterSpacing: '0.04em', fontSize: 11 },
                cell: { borderRight: '1px solid var(--dt-border-color)' },
            },
        },
    },
});

export function ThemingDemo() {
    return (
        <ThemeProvider theme={brandedTheme}>
            <DataTable columns={columns} data={users} enableSorting enablePagination initialState={page5} />
        </ThemeProvider>
    );
}

// ── Theme setup: the section variants driving a real grid through createDataTableTheme ──
type Choice<K extends keyof DataTableVariants> = NonNullable<DataTableVariants[K]>;
const PRIMARIES = { Blue: '#1976d2', Purple: '#7b1fa2', Green: '#2e7d32', Orange: '#ed6c02' } as const;

function Segmented<V extends string>(props: { label: string; value: V; options: readonly V[]; onChange: (v: V) => void }) {
    return (
        <Stack direction="row" spacing={1} alignItems="center" useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Typography variant="caption" sx={{ minWidth: 72, color: 'text.secondary' }}>{props.label}</Typography>
            <ToggleButtonGroup size="small" exclusive value={props.value} onChange={(_, v) => v && props.onChange(v)} aria-label={props.label}>
                {props.options.map((o) => <ToggleButton key={o} value={o} sx={{ textTransform: 'none', py: 0.25 }}>{o}</ToggleButton>)}
            </ToggleButtonGroup>
        </Stack>
    );
}

export function ThemeSetupDemo() {
    const docsTheme = useTheme(); // follows the docs' light / dark toggle
    const [header, setHeader] = useState<Choice<'header'>>('subtle');
    const [selection, setSelection] = useState<Choice<'selection'>>('tint');
    const [bulkBar, setBulkBar] = useState<Choice<'bulkBar'>>('soft');
    const [density, setDensity] = useState<'compact' | 'standard' | 'comfortable'>('standard');
    const [primary, setPrimary] = useState<keyof typeof PRIMARIES>('Blue');
    const variants = { header, selection, bulkBar };
    const theme = useMemo(
        () => createTheme({ palette: { mode: docsTheme.palette.mode, primary: { main: PRIMARIES[primary] } } }, createDataTableTheme({ variants, defaultProps: { density } })),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [docsTheme.palette.mode, primary, header, selection, bulkBar, density],
    );
    const config = `createTheme(
  { palette: { primary: { main: '${PRIMARIES[primary]}' } } },
  createDataTableTheme({
    variants: { header: '${header}', selection: '${selection}', bulkBar: '${bulkBar}' },
    defaultProps: { density: '${density}' },
  }),
)`;
    return (
        <Stack spacing={1.5} sx={{ p: 1.5 }}>
            <Stack spacing={1}>
                <Segmented label="Header" value={header} options={['subtle', 'plain', 'tinted'] as const} onChange={setHeader} />
                <Segmented label="Selection" value={selection} options={['tint', 'neutral'] as const} onChange={setSelection} />
                <Segmented label="Bulk bar" value={bulkBar} options={['soft', 'solid', 'neutral'] as const} onChange={setBulkBar} />
                <Segmented label="Density" value={density} options={['compact', 'standard', 'comfortable'] as const} onChange={setDensity} />
                <Segmented label="Primary" value={primary} options={Object.keys(PRIMARIES) as (keyof typeof PRIMARIES)[]} onChange={setPrimary} />
            </Stack>
            <ThemeProvider theme={theme}>
                <DataTable
                    columns={columns}
                    data={users}
                    enableRowSelection
                    enableBulkActions
                    enableGlobalFilter
                    enableColumnFilter
                    enableSorting
                    enablePagination
                    initialState={{ ...page5, selectionState: { ids: ['2', '3'], type: 'include' } }}
                />
            </ThemeProvider>
            <Box component="pre" sx={{ m: 0, p: 1.5, fontSize: 12, overflow: 'auto', borderRadius: 1, bgcolor: 'action.hover' }}>{config}</Box>
        </Stack>
    );
}

interface StyledRow {
    id: number;
    name: string;
    role: 'Admin' | 'Editor' | 'Viewer';
    bio: string;
}

const styledRows: StyledRow[] = [
    { id: 1, name: 'Liam Smith', role: 'Admin', bio: 'Owns billing and platform infrastructure; long-time maintainer of the export pipeline.' },
    { id: 2, name: 'Olivia Chen', role: 'Editor', bio: 'Writes and reviews the documentation and curates the component examples.' },
    { id: 3, name: 'Noah Patel', role: 'Viewer', bio: 'Read-only analytics access for the quarterly reporting dashboards.' },
    { id: 4, name: 'Emma Rossi', role: 'Admin', bio: 'Manages user provisioning and the SSO integration across every workspace.' },
];

const styledColumns: ColumnDef<StyledRow, any>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name', size: 150 },
    {
        id: 'role',
        header: 'Role',
        accessorKey: 'role',
        size: 120,
        // Per-column hooks: a static class on the header, a conditional one per cell.
        headerClassName: 'dt-role-header',
        cellClassName: ({ value }) => (value === 'Admin' ? 'dt-admin' : ''),
    },
    // `wrapText` lets the long Bio text wrap (and the row grow) instead of truncating.
    { id: 'bio', header: 'Bio', accessorKey: 'bio', size: 240, wrapText: true },
];

export function CellRowStylingDemo() {
    // The class-name hooks emit plain CSS classes onto the grid's cells/rows; here
    // they're scoped via the wrapper's `sx` so the demo stays self-contained.
    return (
        <Box
            sx={{
                '& .dt-role-header': { color: 'primary.main' },
                '& .dt-admin': { fontWeight: 700, color: 'success.main' },
                '& .dt-viewer-row': { fontStyle: 'italic', color: 'text.secondary' },
            }}
        >
            <DataTable
                columns={styledColumns}
                data={styledRows}
                // Table-level hooks: italicise Viewer rows; merges with per-column `cellClassName`.
                getRowClassName={({ row }) => (row.original.role === 'Viewer' ? 'dt-viewer-row' : '')}
                getCellClassName={({ columnId, value }) => (columnId === 'role' && value === 'Admin' ? 'dt-admin' : '')}
            />
        </Box>
    );
}

export function RowActionsDemo() {
    // `getRowActions` adds an auto-generated, right-pinned actions column. Two actions
    // here render as inline icon buttons; returning 3+ (or any without an icon) collapses
    // them into an overflow ⋮ menu.
    return (
        <DataTable
            columns={columns}
            data={users}
            enablePagination
            enableColumnPinning
            initialState={page5}
            getRowActions={(row) => [
                { label: 'View', icon: VisibilityOutlined, onClick: () => window.alert(`View ${row.original.name}`) },
                { label: 'Edit', icon: EditOutlined, onClick: () => window.alert(`Edit ${row.original.name}`) },
                {
                    label: 'Delete',
                    icon: DeleteOutline,
                    color: 'error',
                    disabled: row.original.status === 'active',
                    onClick: () => window.alert(`Delete ${row.original.name}`),
                },
            ]}
        />
    );
}

export function PinnedRowsDemo() {
    // Pin rows to the top/bottom so they stay visible while the rest scroll/paginate.
    // Liam starts pinned top, Zoe pinned bottom; use each row's pushpin buttons to pin/unpin.
    const apiRef = useRef<any>(null);
    return (
        <DataTable
            apiRef={apiRef}
            columns={columns}
            data={users}
            enableRowPinning
            enablePagination
            initialState={{ pagination: { pageIndex: 0, pageSize: 5 }, rowPinning: { top: ['1'], bottom: ['8'] } }}
            getRowActions={(row) => [
                createRowPinAction(apiRef, row, 'top'),
                createRowPinAction(apiRef, row, 'bottom'),
            ]}
        />
    );
}

export function SavedViewsDemo() {
    // Change the layout (search, filter, sort, hide a column, density), then open the
    // Views control (layers icon, top-left) → "Save current as…". Switch between views;
    // the dot marks unsaved changes. (No stateKey here → in-memory; add one to persist.)
    return (
        <DataTable
            columns={columns}
            data={users}
            enableSavedViews
            enableGlobalFilter
            enableColumnFilter
            enableColumnVisibility
            enableDensitySelector
            enablePagination
            initialState={page5}
        />
    );
}

interface Sale {
    id: number;
    first: string;
    last: string;
    amount: number;
    closedOn: string;
    won: boolean;
}

const salesRows: Sale[] = [
    { id: 1, first: 'Ada', last: 'Lovelace', amount: 12500.5, closedOn: '2026-01-18', won: true },
    { id: 2, first: 'Alan', last: 'Turing', amount: 9800, closedOn: '2026-02-03', won: false },
    { id: 3, first: 'Grace', last: 'Hopper', amount: 23150.75, closedOn: '2026-02-21', won: true },
    { id: 4, first: 'Edsger', last: 'Dijkstra', amount: 4300, closedOn: '2026-03-09', won: false },
];

const salesColumns: ColumnDef<Sale, any>[] = [
    // valueGetter: a computed column with no accessorKey — sorting/filtering use it too.
    { id: 'name', header: 'Rep', valueGetter: ({ row }) => `${row.first} ${row.last}`, size: 160 },
    // type drives the default cell formatting (no hand-written renderers):
    { id: 'amount', header: 'Amount', accessorKey: 'amount', type: 'number',
      valueFormatter: ({ value }) => `$${Number(value).toLocaleString()}`, align: 'right', size: 130 },
    { id: 'closedOn', header: 'Closed', accessorKey: 'closedOn', type: 'date', size: 140 },
    { id: 'won', header: 'Won', accessorKey: 'won', type: 'boolean', align: 'center', size: 90 },
];

export function ValueFormatterDemo() {
    // `valueGetter` derives a value (feeds sort/filter/export); `type` gives a default
    // display cell (number/date/boolean); `valueFormatter` customizes display only.
    return <DataTable columns={salesColumns} data={salesRows} enableSorting />;
}

const aggColumns: ColumnDef<Sale, any>[] = [
    { id: 'name', header: 'Rep', valueGetter: ({ row }) => `${row.first} ${row.last}`, size: 160, aggregation: 'count' },
    { id: 'amount', header: 'Amount', accessorKey: 'amount', type: 'number', align: 'right', size: 130, aggregation: 'sum' },
    { id: 'closedOn', header: 'Closed', accessorKey: 'closedOn', type: 'date', size: 140 },
    { id: 'won', header: 'Won', accessorKey: 'won', type: 'boolean', align: 'center', size: 90 },
];

export function AggregationDemo() {
    // `enableAggregation` + per-column `aggregation` → a sticky footer summary row
    // (count of reps, sum of amounts) over the filtered rows.
    return <DataTable columns={aggColumns} data={salesRows} enableAggregation enableColumnFilter />;
}

// A partial French override — only the keys you set change; the rest fall back to English.
const frFR = {
    toolbarSearch: 'Rechercher',
    searchPlaceholder: 'Rechercher…',
    toolbarColumns: 'Colonnes',
    toolbarDensity: 'Densité',
    toolbarExport: 'Exporter',
    exportAs: 'Exporter en',
    filterButton: 'Filtres',
    filterTitle: 'Filtres de colonne',
    filterApply: 'Appliquer',
    filterClearAll: 'Tout effacer',
    filterAddFilter: 'Ajouter un filtre',
    filterColumn: 'Colonne',
    filterOperator: 'Opérateur',
    filterValue: 'Valeur',
    columnsManageTitle: 'Colonnes',
    columnsShowAll: 'Tout afficher',
    columnsReset: 'Réinitialiser',
    columnsDone: 'Terminé',
    noRows: 'Aucune ligne',
    clearSelection: 'Effacer',
    selectedRows: (n: number) => `${n} sélectionné(s)`,
    paginationRowsPerPage: 'Lignes par page :',
    paginationDisplayedRows: ({ from, to, count }: { from: number; to: number; count: number }) => `${from}–${to} sur ${count}`,
    operators: { contains: 'Contient', equals: 'Égal à', startsWith: 'Commence par', between: 'Entre' },
};

export function LocaleDemo() {
    const [fr, setFr] = useState(false);
    return (
        <Box>
            <Button size="small" variant="outlined" sx={{ mb: 1.5 }} onClick={() => setFr((f) => !f)}>
                {fr ? 'Switch to English' : 'Passer en français'}
            </Button>
            <DataTable
                columns={columns}
                data={users}
                localeText={fr ? frFR : undefined}
                enableGlobalFilter
                enableColumnFilter
                enableColumnVisibility
                enableDensitySelector
                enableExport
                enablePagination
                initialState={page5}
            />
        </Box>
    );
}

const editableColumns: ColumnDef<typeof users[number], any>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name', editable: true, size: 170 },
    { id: 'email', header: 'Email', accessorKey: 'email', editable: true, size: 220 },
    {
        id: 'role', header: 'Role', accessorKey: 'role', editable: true, type: 'select', size: 130,
        options: [{ label: 'Admin', value: 'Admin' }, { label: 'Editor', value: 'Editor' }, { label: 'Viewer', value: 'Viewer' }],
    },
    {
        id: 'status', header: 'Status', accessorKey: 'status', editable: true, type: 'select', size: 130,
        options: [{ label: 'Active', value: 'active' }, { label: 'Invited', value: 'invited' }],
    },
];

export function EditingDemo() {
    // Double-click a cell (or focus it and press Enter) to edit. processRowUpdate commits;
    // here it just echoes the row back, so the grid applies the edit to its data.
    return (
        <DataTable
            columns={editableColumns}
            data={makeUsers(6)}
            enablePagination
            initialState={page5}
            processRowUpdate={(newRow) => newRow}
        />
    );
}

export function RowEditingDemo() {
    // editMode="row": click the Edit (pencil) action → all editable cells open together;
    // Save (✓) commits the whole row at once, Cancel (✕) discards. No extra wiring needed.
    return (
        <DataTable
            columns={editableColumns}
            data={makeUsers(6)}
            editMode="row"
            enableColumnPinning
            enablePagination
            initialState={page5}
            processRowUpdate={(newRow) => newRow}
        />
    );
}

interface FileNode {
    id: number;
    name: string;
    kind: string;
    size: string;
    children?: FileNode[];
}

const fileTree: FileNode[] = [
    { id: 1, name: 'src', kind: 'Folder', size: '—', children: [
        { id: 2, name: 'components', kind: 'Folder', size: '—', children: [
            { id: 3, name: 'Button.tsx', kind: 'File', size: '2 KB' },
            { id: 4, name: 'Input.tsx', kind: 'File', size: '3 KB' },
        ] },
        { id: 5, name: 'index.ts', kind: 'File', size: '1 KB' },
    ] },
    { id: 6, name: 'package.json', kind: 'File', size: '1 KB' },
    { id: 7, name: 'README.md', kind: 'File', size: '4 KB' },
];

const treeColumns: ColumnDef<FileNode, any>[] = [
    { id: 'name', header: 'Name', accessorKey: 'name', size: 260 },
    { id: 'kind', header: 'Kind', accessorKey: 'kind', size: 120 },
    { id: 'size', header: 'Size', accessorKey: 'size', size: 100, align: 'right' },
];

export function TreeDemo() {
    // `getSubRows` turns nested data into a tree: an expander on parent rows + depth indentation.
    return (
        <DataTable
            columns={treeColumns}
            data={fileTree}
            getSubRows={(row) => row.children}
            enableColumnPinning
            enableColumnFilter
            initialState={{ expanded: true } as any}
        />
    );
}

export function FullDemo() {
    return (
        <DataTable
            columns={columns}
            data={makeUsers(48)}
            enableSorting
            enableColumnResizing
            enableColumnReordering
            enableColumnPinning
            enableColumnVisibility
            enableRowSelection
            enableBulkActions
            enableRowExpansion
            enableGlobalFilter
            enableColumnFilter
            enableFilterChips
            enableExport
            enableDensitySelector
            enablePagination
            stickyHeader
            maxHeight={420}
            // The Layout control (toolbar) saves the layout under this key; Restore original resets it.
            stateKey="docs-overview"
            initialState={{
                pagination: { pageIndex: 0, pageSize: 8 },
                columnPinning: { left: ['_selection', '_expanding', 'name'], right: ['actions'] },
                columnFilter: {
                    filters: [{ id: 'f1', columnId: 'status', operator: 'equals', value: 'active' }],
                    logic: 'AND',
                    pendingFilters: [{ id: 'f1', columnId: 'status', operator: 'equals', value: 'active' }],
                    pendingLogic: 'AND',
                },
            }}
            renderDetailPanel={(row) => (
                <div style={{ padding: 8, fontSize: 14 }}>
                    <strong>{row.original.name}</strong> — {row.original.email} · {row.original.role} · {row.original.status}
                </div>
            )}
            renderBulkActions={(s) => (
                <Button size="small" variant="outlined" color="inherit" onClick={() => window.alert(`Delete ${s.ids.length} row(s)`)}>
                    Delete
                </Button>
            )}
        />
    );
}

// ── Row grouping & pivoting ─────────────────────────────────────────────────────────
interface Deal {
    id: number;
    region: string;
    quarter: string;
    rep: string;
    amount: number;
}
const REGIONS = ['North', 'South', 'West'];
const QUARTERS = ['Q1', 'Q2', 'Q3', 'Q4'];
const REPS = ['Ada', 'Alan', 'Grace', 'Edsger', 'Barbara'];
const deals: Deal[] = Array.from({ length: 48 }, (_, i) => ({
    id: i + 1,
    region: REGIONS[i % 3],
    quarter: QUARTERS[Math.floor(i / 3) % 4],
    rep: REPS[i % 5],
    amount: 1000 + ((i * 7919) % 9000),
}));
const dealColumns: ColumnDef<Deal, any>[] = [
    { accessorKey: 'region', header: 'Region', size: 140 },
    { accessorKey: 'quarter', header: 'Quarter', size: 110 },
    { accessorKey: 'rep', header: 'Rep', size: 140, aggregation: 'count' },
    { accessorKey: 'amount', header: 'Amount', type: 'number', align: 'right', size: 130, aggregation: 'sum' },
];

export function RowGroupingDemo() {
    // Group by region, then quarter. Subtotals come from each column's `aggregation`;
    // regroup from any column's ⋮ menu ("Group by this column").
    return (
        <DataTable
            columns={dealColumns}
            data={deals}
            enableRowGrouping
            enableRowSelection
            enableAggregation
            enableSorting
            enablePagination
            initialState={{ grouping: ['region', 'quarter'], pagination: { pageIndex: 0, pageSize: 10 } }}
        />
    );
}

export function PivotDemo() {
    const apiRef = useRef<any>(null);
    const [on, setOn] = useState(true);
    const toggle = () => {
        const next = !on;
        setOn(next);
        apiRef.current?.pivot.setPivotModel(
            next ? { rows: ['region'], columns: ['quarter'], values: [{ field: 'amount', aggregation: 'sum' }] } : null,
        );
    };
    return (
        <Stack spacing={1}>
            <Box>
                <Button size="small" variant="outlined" onClick={toggle}>{on ? 'Show the rows' : 'Pivot by quarter'}</Button>
            </Box>
            <DataTable
                apiRef={apiRef}
                columns={dealColumns}
                data={deals}
                enablePivoting
                enableSorting
                enableAggregation
                enableExport
                initialState={{ pivot: { rows: ['region'], columns: ['quarter'], values: [{ field: 'amount', aggregation: 'sum' }] } }}
            />
        </Stack>
    );
}

/** Standalone Columns panel in a sidebar, driven by the grid's apiRef. */
export function ColumnsPanelDemo() {
    const apiRef = useRef<DataTableApi<(typeof users)[number]> | null>(null);
    return (
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems="flex-start">
            <GridColumnsPanel apiRef={apiRef} sx={{ width: { xs: '100%', md: 280 }, flexShrink: 0 }} />
            <Box sx={{ flex: 1, minWidth: 0, width: '100%' }}>
                <DataTable
                    apiRef={apiRef}
                    columns={columns}
                    data={users}
                    enableColumnVisibility
                    enableColumnPinning
                    enableColumnReordering
                    enablePagination
                    initialState={{ pagination: { pageIndex: 0, pageSize: 5 } }}
                />
            </Box>
        </Stack>
    );
}

/** Standalone Filter panel above the grid; the toolbar's Filter button edits the same rules. */
export function FilterPanelDemo() {
    const apiRef = useRef<DataTableApi<(typeof users)[number]> | null>(null);
    return (
        <Stack spacing={2}>
            <GridFilterPanel apiRef={apiRef} />
            <DataTable
                apiRef={apiRef}
                columns={columns}
                data={users}
                enableColumnFilter
                enablePagination
                initialState={{ pagination: { pageIndex: 0, pageSize: 5 } }}
            />
        </Stack>
    );
}
