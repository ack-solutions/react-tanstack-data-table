export type ColumnFilterLogic = 'AND' | 'OR';

export interface ColumnFilterRule {
    id: string;
    columnId: string;
    operator: string;
    value: any;
    /**
     * The column's `type` (`'text'` when it has none), so a server knows how to read `value`.
     * The grid fills it in from the column definition; a type set by the app is kept.
     */
    columnType?: string;
}

export interface ColumnFilterState {
    filters: ColumnFilterRule[];
    logic: ColumnFilterLogic;
    pendingFilters: ColumnFilterRule[];
    pendingLogic: ColumnFilterLogic;
}
