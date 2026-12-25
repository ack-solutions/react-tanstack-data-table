/**
 * Stable class names for every themeable part, `MuiTanstackDataGrid-<slot>`, the way MUI's own
 * components have them. Emotion's generated class carries the slot name in development only, so
 * CSS and end-to-end tests need these to find a part in a production build.
 */
import { generateUtilityClasses } from '@mui/material';

import type { DataTableClassKey } from './mui-augmentation';

/** State classes on the root: what the rows area shows now. */
export type DataTableStateClassKey = 'loading' | 'refreshing' | 'empty' | 'loadError';

/** `dataTableClasses.row` → `'MuiTanstackDataGrid-row'`. */
export const dataTableClasses: Record<DataTableClassKey | DataTableStateClassKey, string> = /* #__PURE__ */ generateUtilityClasses('MuiTanstackDataGrid', [
    'root', 'scroller', 'grid', 'toolbar', 'bulkActionsToolbar', 'header', 'headerRow', 'headerCell', 'body', 'row', 'cell',
    'cellContent', 'listItem', 'footerRow', 'pinnedTopBand', 'pinnedBottomBand', 'detailPanel', 'footer', 'pagination',
    'loadingOverlay', 'noRowsOverlay', 'errorOverlay', 'refreshIndicator', 'columnsPanel', 'filterPanel', 'filterChips',
    'loading', 'refreshing', 'empty', 'loadError',
]);
