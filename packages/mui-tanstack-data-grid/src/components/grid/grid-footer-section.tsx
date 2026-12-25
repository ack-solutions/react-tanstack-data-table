/**
 * The grid footer: an optional `footerFilter` on the left and the pagination control on the
 * right. Below the `sm` breakpoint the pager wraps onto its own line instead of painting over
 * the filter (it can't shrink below its controls). Moved out of GridView unchanged.
 */
import { Box, TablePagination } from '@mui/material';
import type { ComponentType, ReactNode } from 'react';

import type { DataTableApi } from '../../types/api.types';
import type { DataTableLocaleText } from '../../types/locale.types';
import type { DataTableSlotProps, DataTableSlots } from '../../types/slots.types';
import type { ResolvedSlotProps } from './slot-utils';
import { joinClassNames, mergeSx } from './slot-utils';
import { GridPagination } from './styled';
import { srOnly } from './cell-helpers';
import { dataTableClasses } from '../../theme/classes';

export interface GridFooterSectionProps {
    FooterSlot: ComponentType<any>;
    footerSlotProps: ResolvedSlotProps;
    footerFilter: ReactNode;
    enablePagination: boolean;
    rowsPerPageOptions: number[];
    pagination: { pageIndex: number; pageSize: number };
    totalRows: number;
    api: DataTableApi<any>;
    locale: DataTableLocaleText;
    slots: Partial<DataTableSlots> | undefined;
    slotProps: DataTableSlotProps | undefined;
    /** Narrow grid (`footerCompactBelowWidth`): `'range'` drops "Rows per page" and its select, `'label'` only the words. */
    compact?: false | 'range' | 'label';
    /** After the footer's own controls (the Back to top button). */
    trailing?: ReactNode;
    /** Stay at the bottom of the box that scrolls the grid (the page or a pane), for `backToTop`. */
    sticky?: boolean;
}

export function GridFooterSection(props: GridFooterSectionProps): ReactNode {
    const { FooterSlot, footerSlotProps, footerFilter, enablePagination, rowsPerPageOptions, pagination, totalRows, api, locale, slots, slotProps, compact, trailing, sticky } = props;
    // ComponentType<any>: the slot union otherwise loses TablePagination's `component` prop.
    const PaginationComponent = (slots?.pagination ?? TablePagination) as ComponentType<any>;
    // Keep the current pageSize in the options so MUI's Select always has a matching value
    // (avoids its out-of-range console error when the active pageSize isn't one of the
    // configured choices). `[]` still hides the selector.
    const pageSizeOptions = compact === 'range'
        ? []
        : rowsPerPageOptions.length > 0 && !rowsPerPageOptions.includes(pagination.pageSize)
            ? [...rowsPerPageOptions, pagination.pageSize].sort((a, b) => a - b)
            : rowsPerPageOptions;
    return (
        <FooterSlot
            {...footerSlotProps.rest}
            className={joinClassNames(dataTableClasses.footer, footerSlotProps.className)}
            style={footerSlotProps.style}
            // With a footerFilter the footer is a flex row: filter on the left, pagination on the
            // right — but below `sm` it wraps, so the pager drops to its own line.
            data-has-footer-filter={footerFilter ? '' : undefined}
            data-compact={compact ? '' : undefined}
            data-sticky={sticky ? '' : undefined}
            sx={mergeSx(
                // Opaque: the rows pass under it.
                sticky ? { position: 'sticky', bottom: 0, zIndex: 'var(--dt-z-header)', backgroundColor: 'var(--dt-pinned-bg)' } : undefined,
                footerFilter ? { display: 'flex', alignItems: 'center', flexWrap: { xs: 'wrap', sm: 'nowrap' } } : trailing ? { display: 'flex', alignItems: 'center' } : undefined,
                footerSlotProps.sx,
            )}
        >
            {footerFilter ? (
                <Box sx={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: 1, paddingInline: 'var(--dt-cell-padding-x)' }}>
                    {footerFilter}
                </Box>
            ) : null}
            {enablePagination ? (
                <GridPagination
                    className={dataTableClasses.pagination}
                    sx={
                        footerFilter
                            ? {
                                  // xs: own full-width line under the filter. sm+: hug the content on the right.
                                  flex: { xs: '1 1 100%', sm: '0 0 auto' },
                                  width: { xs: '100%', sm: 'auto' },
                                  minWidth: 0,
                                  maxWidth: '100%',
                              }
                            : trailing
                              ? { flex: '1 1 auto', minWidth: 0, width: 'auto' }
                              : undefined
                    }
                >
                    <PaginationComponent
                        component="div"
                        count={totalRows}
                        page={pagination.pageIndex}
                        rowsPerPage={pagination.pageSize}
                        onPageChange={(_: unknown, page: number) => api.pagination.goToPage(page)}
                        onRowsPerPageChange={(e: any) => api.pagination.setPageSize(Number(e.target.value))}
                        rowsPerPageOptions={pageSizeOptions}
                        // `'label'`: still the select's accessible name, just not drawn.
                        labelRowsPerPage={compact === 'label' ? <Box component="span" sx={srOnly}>{locale.paginationRowsPerPage}</Box> : locale.paginationRowsPerPage}
                        labelDisplayedRows={({ from, to, count }: { from: number; to: number; count: number }) => locale.paginationDisplayedRows({ from, to, count })}
                        // slotProps.pagination LAST (leaf control) — deliberate overrides win.
                        {...(slotProps?.pagination ?? {})}
                    />
                </GridPagination>
            ) : null}
            {trailing}
        </FooterSlot>
    );
}
