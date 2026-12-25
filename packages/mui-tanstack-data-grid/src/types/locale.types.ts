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
    toolbarMore: string;
    /** The footer's Back to top button (`backToTop`). */
    backToTop: string;
    toolbarViews: string;
    toolbarListView: string;
    toolbarGridView: string;

    // Layout control (one saved layout)
    toolbarLayout: string;
    /** The Layout button's name while there are unsaved changes. */
    layoutButtonDirty: string;
    layoutSavedAutomatically: string;
    layoutUnsaved: string;
    layoutSaving: string;
    layoutSaved: string;
    layoutSaveError: string;
    layoutRetry: string;
    layoutSave: string;
    layoutDiscard: string;
    layoutRestoreOriginal: string;
    /** Why Save is off in pivot mode. */
    layoutPivotBlocked: string;
    /**
     * Names of the parts in the "what changed" line, keyed by layout key: `columnVisibility`,
     * `columnSizing`, `columnOrder`, `columnPinning`, `density`, `grouping` (merged per key).
     */
    layoutParts: Record<string, string>;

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
    /** Columns panel: a column stepped aside because the grid is narrower than its `minGridWidth`. */
    columnNeedsRoom: string;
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
    /** Accessible name of the active-filter chips strip. */
    filterChipsLabel: string;
    /** The chips strip's "Clear all" button. */
    filterChipsClearAll: string;
    /** Accessible name of a chip's label button, e.g. "Edit filter: Status equals Paid". */
    filterChipEdit: (label: string) => string;
    /** Accessible name of a chip's remove button. */
    filterChipRemove: (label: string) => string;
    rangeFrom: string;
    rangeTo: string;
    booleanAny: string;
    booleanTrue: string;
    booleanFalse: string;
    /** Operator labels keyed by operator value (e.g. `contains` → "Contains"). */
    operators: Record<string, string>;

    // Selection / bulk
    selectedRows: (count: number) => string;
    /** The bulk bar when every matching row is selected but some: "All 129 selected", "128 of 129 selected". */
    selectedOfAll: (count: number, total: number) => string;
    /** The bulk bar's offer to select every row the filters leave: "Select all 129". */
    selectAllMatching: (total: number) => string;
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

    // Pagination
    paginationRowsPerPage: string;
    paginationDisplayedRows: (params: { from: number; to: number; count: number }) => string;

    // Screen-reader announcements (aria-live)
    announceSort: (column: string, direction: 'ascending' | 'descending' | 'none') => string;
    announceFilteredRows: (count: number) => string;
    /** Spoken after a filter change when the server gave no total, so there is no number to say. */
    announceResultsUpdated: string;
    /** Spoken when the filter chips strip gains or loses a chip (`enableFilterChips`). */
    announceFilterChips: (count: number) => string;
    announcePage: (page: number, pageCount: number) => string;
}
