// Type-checks the PUBLISHED declarations (dist/types) the way an app does — with
// skipLibCheck OFF, so clashes with TanStack's own types surface. Run: pnpm run typecheck:consumer
import { useRef } from 'react';
import { DataTable, GridColumnsPanel, GridFilterPanel, useGridApi, buildPivot, type DataTableApi, type ColumnDef, type PivotModel, createDataTableTheme } from '@ackplus/mui-tanstack-data-grid';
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
export const theme = createDataTableTheme;
// @ts-expect-error unknown prop must still be rejected
export const bad = <DataTable columns={columns} data={[]} notAProp />;
