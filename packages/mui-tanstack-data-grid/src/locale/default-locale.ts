import type { DataTableLocaleText } from '../types/locale.types';

/** Built-in English strings. Override per-key via the `localeText` prop. */
export const DEFAULT_LOCALE_TEXT: DataTableLocaleText = {
    // Toolbar
    toolbarSearch: 'Search',
    searchPlaceholder: 'Search…',
    clearSearch: 'Clear search',
    toolbarColumns: 'Columns',
    toolbarDensity: 'Density',
    toolbarExport: 'Export',
    toolbarRefresh: 'Refresh data',
    toolbarReset: 'Reset layout',
    toolbarListView: 'List view',
    toolbarGridView: 'Grid view',
    toolbarViews: 'Views',
    exportAs: 'Export as',
    exportCSV: 'CSV',
    exportExcel: 'Excel',
    densityCompact: 'Compact',
    densityStandard: 'Standard',
    densityComfortable: 'Comfortable',

    // Saved views
    toolbarLayout: 'Layout',
    layoutButtonDirty: 'Layout, unsaved changes',
    layoutSavedAutomatically: 'Saved automatically',
    layoutUnsaved: 'Unsaved changes',
    layoutSaving: 'Saving…',
    layoutSaved: 'Layout saved',
    layoutSaveError: "Couldn't save the layout",
    layoutRetry: 'Try again',
    layoutSave: 'Save layout',
    layoutDiscard: 'Discard changes',
    layoutRestoreOriginal: 'Restore original layout',
    layoutPivotBlocked: 'Turn off pivot mode to save the layout',
    layoutParts: {
        columnVisibility: 'Hidden columns',
        columnSizing: 'Column widths',
        columnOrder: 'Column order',
        columnPinning: 'Pinned columns',
        density: 'Density',
        grouping: 'Grouping',
    },
    viewsDefault: 'Default',
    viewsSaveAs: 'Save current as…',
    viewsUpdate: 'Update current view',
    viewsDelete: 'Delete',
    viewsResetToDefault: 'Reset to default',
    viewsNamePlaceholder: 'View name',
    viewsUnsaved: 'Unsaved changes',
    viewsSave: 'Save',
    viewsCancel: 'Cancel',

    // Columns panel
    columnsManageTitle: 'Columns',
    columnsShowAll: 'Show all',
    columnsReset: 'Reset',
    columnsDone: 'Done',
    showColumn: 'Show',
    columnNeedsRoom: 'Needs a wider grid',
    hideColumn: 'Hide',
    pinLeft: 'Pin left',
    pinRight: 'Pin right',
    unpin: 'Unpin',

    // Column filter
    filterTitle: 'Column Filters',
    filterButton: 'Filters',
    filterLogic: 'Logic',
    filterLogicAnd: 'AND',
    filterLogicOr: 'OR',
    filterColumn: 'Column',
    filterOperator: 'Operator',
    filterValue: 'Value',
    filterValues: 'Values',
    filterAddFilter: 'Add filter',
    filterRemove: 'Remove filter',
    filterApply: 'Apply',
    filterClearAll: 'Clear all',
    filterChipsLabel: 'Active filters',
    filterChipsClearAll: 'Clear all',
    filterChipEdit: (label) => `Edit filter: ${label}`,
    filterChipRemove: (label) => `Remove filter: ${label}`,
    rangeFrom: 'From',
    rangeTo: 'To',
    booleanAny: 'Any',
    booleanTrue: 'True',
    booleanFalse: 'False',
    operators: {
        contains: 'Contains',
        notContains: 'Not contains',
        startsWith: 'Starts with',
        endsWith: 'Ends with',
        equals: 'Equals',
        notEquals: 'Not equals',
        isEmpty: 'Is empty',
        isNotEmpty: 'Is not empty',
        is: 'Is',
        greaterThan: 'Greater than',
        lessThan: 'Less than',
        greaterThanOrEqual: 'Greater than or equal',
        lessThanOrEqual: 'Less than or equal',
        between: 'Between',
        after: 'After',
        before: 'Before',
        in: 'In',
        notIn: 'Not in',
    },

    // Selection / bulk
    selectedRows: (count) => `${count} selected`,
    clearSelection: 'Clear',
    copy: 'Copy',
    selectRow: 'Select row',
    selectAllRows: 'Select all rows',

    // Overlays & rows
    noRows: 'No rows',
    loadError: "Couldn't load the data.",
    loadErrorRetry: 'Retry',
    expandRow: 'Expand row',
    collapseRow: 'Collapse row',
    rowActions: 'Row actions',
    autoFitColumn: 'Double-click to fit',
    pinRowTop: 'Pin to top',
    pinRowBottom: 'Pin to bottom',
    unpinRow: 'Unpin row',
    editRow: 'Edit',
    editSave: 'Save',
    editCancel: 'Cancel',

    // Column menu (header kebab)
    columnMenuLabel: 'Column menu',
    columnMenuSortAsc: 'Sort ascending',
    columnMenuSortDesc: 'Sort descending',
    columnMenuClearSort: 'Clear sort',
    columnMenuPinLeft: 'Pin to left',
    columnMenuPinRight: 'Pin to right',
    columnMenuUnpin: 'Unpin column',
    columnMenuFilter: 'Filter',
    columnMenuClearFilter: 'Clear filter',
    columnMenuHide: 'Hide column',
    columnMenuManageColumns: 'Manage columns',
    columnMenuGroupBy: 'Group by this column',
    columnMenuUngroup: 'Stop grouping by this column',
    groupRowCount: (count) => `(${count})`,
    selectGroup: 'Select group',

    // Pagination
    paginationRowsPerPage: 'Rows per page:',
    paginationDisplayedRows: ({ from, to, count }) => `${from}–${to} of ${count}`,

    // Screen-reader announcements (aria-live)
    announceSort: (column, direction) => (direction === 'none' ? 'Sorting cleared' : `Sorted by ${column}, ${direction}`),
    announceFilteredRows: (count) => `${count} rows after filter`,
    announceFilterChips: (count) => (count === 1 ? '1 filter applied' : `${count} filters applied`),
    announcePage: (page, pageCount) => `Page ${page} of ${pageCount}`,
};

/** English locale (independent copy of the defaults), for `localeText={enUS}`. */
export const enUS: DataTableLocaleText = { ...DEFAULT_LOCALE_TEXT, operators: { ...DEFAULT_LOCALE_TEXT.operators }, layoutParts: { ...DEFAULT_LOCALE_TEXT.layoutParts } };

/** Merge a partial override over the English defaults (deep for `operators` and `layoutParts`). */
export function resolveLocaleText(localeText?: Partial<DataTableLocaleText>): DataTableLocaleText {
    if (!localeText) return DEFAULT_LOCALE_TEXT;
    return {
        ...DEFAULT_LOCALE_TEXT,
        ...localeText,
        operators: { ...DEFAULT_LOCALE_TEXT.operators, ...localeText.operators },
        layoutParts: { ...DEFAULT_LOCALE_TEXT.layoutParts, ...localeText.layoutParts },
    };
}
