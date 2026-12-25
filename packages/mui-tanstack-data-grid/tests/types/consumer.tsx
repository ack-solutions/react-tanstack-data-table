// Type-checks the PUBLISHED declarations (dist/types) the way an app does — with
// skipLibCheck OFF, so clashes with TanStack's own types surface. Run: pnpm run typecheck:consumer
import { useRef } from 'react';
import { LayoutControl, type LayoutControlProps } from '@ackplus/mui-tanstack-data-grid';
import { DataTable, GridColumnsPanel, GridFilterPanel, GridFilterChips, useGridApi, buildPivot, type DataTableApi, type ColumnDef, type PivotModel, type DataTableLayout, type DataTableExternalFilter, type DataTableVariants, type LayoutSaveStatus, createDataTableTheme, dataTableClasses } from '@ackplus/mui-tanstack-data-grid';
import { createTheme } from '@mui/material/styles';
type User = { id: number; name: string; age: number | null };
const columns: ColumnDef<User, any>[] = [
  { accessorKey: 'name', header: 'Name', disableRowClick: true, wrapText: true, align: 'left' },
  { accessorKey: 'age', header: 'Age', type: 'number', aggregation: 'sum' },
];
export function App({ rows }: { rows: User[] }) {
  const apiRef = useRef<DataTableApi<User> | null>(null);
  apiRef.current?.pagination.goToPage(2);
  apiRef.current?.selection.getSelectedRows();
  apiRef.current?.grouping.setGrouping(['name']);
  const pivot: PivotModel = { rows: ['name'], columns: [], values: [{ field: 'age', aggregation: 'avg' }] };
  apiRef.current?.pivot.setPivotModel(pivot);
  const unsubscribe: (() => void) | undefined = apiRef.current?.subscribe(() => {});
  void unsubscribe;
  void buildPivot(rows, columns, pivot).data;
  return (
    <>
    <GridColumnsPanel apiRef={apiRef} enableColumnPinning={false} onDone={() => {}} sx={{ width: 280 }} />
    <GridFilterPanel apiRef={apiRef} heading="Filters" />
    <DataTable<User> apiRef={apiRef} columns={columns} data={rows} enableRowSelection enablePagination
      enableRowGrouping enablePivoting initialState={{ grouping: ['name'], pivot: null }}
      onFetchError={(e, meta) => console.log(e, meta?.reason)} pinnedShadow="scroll" expandPlacement="first-cell"
      slots={{ errorOverlay: ({ onRetry }: { onRetry: () => void }) => <button onClick={onRetry}>retry</button> }} />
    </>
  );
}
export function HiddenCount({ apiRef }: { apiRef: React.RefObject<DataTableApi<User> | null> }) {
  const api = useGridApi(apiRef);
  return <span>{api ? api.state.getLocaleText().columnsManageTitle : null}</span>;
}
// 2.1: variants, search field, filter chips, external filters, the Layout control.
const variants: DataTableVariants = { header: 'tinted', selection: 'neutral', bulkBar: 'soft' };
const external: DataTableExternalFilter[] = [{ id: 'role', label: 'Role: Admin', onEdit: (anchor: HTMLElement) => void anchor, onRemove: () => {} }];
export function V21({ rows, saved }: { rows: User[]; saved: Partial<DataTableLayout> | null | undefined }) {
  const apiRef = useRef<DataTableApi<User> | null>(null);
  const status: LayoutSaveStatus | undefined = apiRef.current?.layout.getSaveStatus();
  const layout: DataTableLayout | undefined = apiRef.current?.layout.getSavedLayout();
  apiRef.current?.layout.save();
  apiRef.current?.layout.restoreOriginal();
  void status; void layout;
  return (
    <>
      <GridFilterChips apiRef={apiRef} externalFilters={external} />
      <DataTable<User> apiRef={apiRef} columns={columns} data={rows} variants={variants} searchVariant="collapsed" searchDebounceMs={0}
        enableFilterChips externalFilters={external} layoutSave="manual" savedLayout={saved} enableLayoutControl={false}
        onLayoutSave={async (l: DataTableLayout) => { void l.columnVisibility; }} onLayoutDirtyChange={(d: boolean) => void d} />
    </>
  );
}
export const focusTheme = createTheme({ palette: { tanstackDataGrid: { focusRing: '#123456' } } });
export const restore20 = createDataTableTheme({ variants: { header: 'subtle', selection: 'neutral', bulkBar: 'solid' }, defaultProps: { searchVariant: 'collapsed', enableLayoutControl: false } });
// Docs recipe (#22): Restore original also resets the sort.
export function LayoutControlWithSort<T extends Record<string, any>>(props: LayoutControlProps<T>) {
  const { api } = props.engine;
  const layout = { ...api.layout, restoreOriginal: () => { api.layout.restoreOriginal(); api.sorting.resetSorting(); } };
  return <LayoutControl {...props} engine={{ ...props.engine, api: { ...api, layout } }} />;
}
export const withRecipe = <DataTable columns={columns} data={[]} slots={{ layoutControl: LayoutControlWithSort }} enableReset resetActions={['columnOrder', 'columnVisibility', 'grouping']} />;
// 2.5.0 (#31, #26): all optional.
export const grid25 = (
  <DataTable
    columns={columns}
    data={[]}
    backToTop={{ threshold: 200 }}
    fillHeight={{ minHeight: 360, bottomOffset: 24 }}
    maxHeight="none"
    enableVirtualization
    virtualizationThreshold={50}
    toolbarVariant="auto"
    toolbarTextMinWidth={950}
    listViewBelowWidth={800}
    footerCompactBelowWidth={600}
    onGridWidthChange={(w: number) => void w}
    clearSelectionOnQueryChange
    selectionResetKey={'tab-1'}
    columnMenuFilter="always"
    localeText={{ backToTop: 'Back to top' }}
    slots={{ backToTopIcon: () => null, backToTop: ({ onClick, label }: { onClick: () => void; label: string }) => <button onClick={onClick}>{label}</button> }}
  />
);
export const scrollTop = (api: DataTableApi<any>) => { api.layout.scrollToTop(); return api.layout.getGridWidth(); };
export const theme = createDataTableTheme;
// 2.2: totals from the server and columns that step aside for room.
export const withServerTotals = <DataTable columns={[{ accessorKey: 'name', header: 'Name', minGridWidth: 900 }]} data={[]} dataMode="server" rowCount={0}
  serverTotals={{ label: 'Total of 0', values: { name: undefined }, loading: true }} />;
// @ts-expect-error unknown prop must still be rejected
export const bad = <DataTable columns={columns} data={[]} notAProp />;
// 2.6: stable class names, the theme registration, and the new props.
const rowClass: string = dataTableClasses.row;
export const theme26 = createTheme({
  palette: { tanstackDataGrid: { headerBg: '#eee' } },
  components: { MuiTanstackDataGrid: { defaultProps: { keepRowsWhileLoading: true }, styleOverrides: { refreshIndicator: { height: 3 }, [`& .${rowClass}`]: {} } as any } },
});
export function V26({ rows }: { rows: User[] }) {
  return (
    <DataTable<User> columns={[...columns, { accessorKey: 'id', header: 'Id', fitHeadings: false }]} data={rows} aria-label="Users" aria-labelledby="users-title"
      keepRowsWhileLoading loading fitHeadings footerCompactBelowWidth={600} footerCompact="label" toolbarOverflow={{ keep: ['columns'], belowWidth: 600 }} />
  );
}
