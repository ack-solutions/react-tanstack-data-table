/**
 * Every user-facing string the grid renders, for localization via the `localeText`
 * prop. Pass a `Partial<DataTableLocaleText>` to override only what you need; the
 * rest falls back to {@link DEFAULT_LOCALE_TEXT} (English). Interpolated strings are
 * functions. Mirrors the flat shape of MUI X's `localeText`.
 */
export interface DataTableLocaleText {
    // Toolbar
    toolbarSearch: string;
    searchPlaceholder: string;
    clearSearch: string;
    toolbarColumns: string;
    toolbarDensity: string;
    toolbarExport: string;
    toolbarRefresh: string;
    toolbarReset: string;
    toolbarViews: string;
    toolbarListView: string;
    toolbarGridView: string;

    // Saved views
    viewsDefault: string;
    viewsSaveAs: string;
    viewsUpdate: string;
    viewsDelete: string;
    viewsResetToDefault: string;
    viewsNamePlaceholder: string;
    viewsUnsaved: string;
    viewsSave: string;
    viewsCancel: string;
    exportAs: string;
    exportCSV: string;
    exportExcel: string;
    densityCompact: string;
    densityStandard: string;
    densityComfortable: string;

    // Columns panel
    columnsManageTitle: string;
    columnsShowAll: string;
    columnsReset: string;
    columnsDone: string;
    showColumn: string;
    hideColumn: string;
    pinLeft: string;
    pinRight: string;
    unpin: string;

    // Column filter
    filterTitle: string;
    filterButton: string;
    filterLogic: string;
    filterLogicAnd: string;
    filterLogicOr: string;
    filterColumn: string;
    filterOperator: string;
    filterValue: string;
    filterValues: string;
    filterAddFilter: string;
    /** Accessible name of a filter rule's remove button. */
    filterRemove: string;
    filterApply: string;
    filterClearAll: string;
    rangeFrom: string;
    rangeTo: string;
    booleanAny: string;
    booleanTrue: string;
    booleanFalse: string;
    /** Operator labels keyed by operator value (e.g. `contains` → "Contains"). */
    operators: Record<string, string>;

    // Selection / bulk
    selectedRows: (count: number) => string;
    clearSelection: string;
    copy: string;
    /** Accessible name of a row's selection checkbox. */
    selectRow: string;
    /** Accessible name of the header "select all" checkbox. */
    selectAllRows: string;

    // Overlays & rows
    noRows: string;
    /** Shown when loading the data failed and there are no rows to show. */
    loadError: string;
    /** The retry button on the load-error overlay. */
    loadErrorRetry: string;
    expandRow: string;
    collapseRow: string;
    rowActions: string;
    autoFitColumn: string;
    pinRowTop: string;
    pinRowBottom: string;
    unpinRow: string;
    editRow: string;
    editSave: string;
    editCancel: string;

    // Column menu (header kebab)
    columnMenuLabel: string;
    columnMenuSortAsc: string;
    columnMenuSortDesc: string;
    columnMenuClearSort: string;
    columnMenuPinLeft: string;
    columnMenuPinRight: string;
    columnMenuUnpin: string;
    columnMenuFilter: string;
    columnMenuClearFilter: string;
    columnMenuHide: string;
    columnMenuManageColumns: string;
    columnMenuGroupBy: string;
    columnMenuUngroup: string;
    /** The row count shown next to a group's value, e.g. `(12)`. */
    groupRowCount: (count: number) => string;
    /** Accessible name of a group row's checkbox (selects every row in the group). */
    selectGroup: string;
    /** @deprecated Autosize was removed from the column menu (still available via double-click on the resize handle). */
    columnMenuAutosize: string;

    // Pagination
    paginationRowsPerPage: string;
    paginationDisplayedRows: (params: { from: number; to: number; count: number }) => string;

    // Screen-reader announcements (aria-live)
    announceSort: (column: string, direction: 'ascending' | 'descending' | 'none') => string;
    announceFilteredRows: (count: number) => string;
    announcePage: (page: number, pageCount: number) => string;
}
