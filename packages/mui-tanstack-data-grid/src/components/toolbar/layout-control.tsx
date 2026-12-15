/**
 * LayoutControl — the toolbar "Layout" menu for a grid with ONE saved layout (no named views;
 * with `enableSavedViews` the Views control is shown instead). It says what is saved and offers
 * the actions that apply in the current mode:
 *  - auto:   "Saved automatically" · Restore original layout
 *  - manual: "Unsaved changes: Column widths, …" · Save layout · Discard changes · Restore original
 * plus "Saving…" / "Couldn't save the layout" + Try again while a backend save is pending / failed.
 * The trigger shows a dot while there are unsaved changes or the save failed, and its accessible
 * name says so. Everything goes through `engine.api.layout` and reads `engine.derived.layout`.
 */
import { Box, Divider, ListItemText, Menu, MenuItem } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { useState, type ReactElement } from 'react';

import type { DataTableSlots } from '../../types/slots.types';
import type { ToolbarVariant } from '../../types/data-table.types';
import type { UseDataTableResult } from '../../core/use-data-table';
import { ViewsFeatherIcon } from '../icons';
import { ToolbarButton } from './toolbar-button';
import { useLocaleText } from '../../locale/locale-context';
import { menuListProps } from '../../utils/mui-compat';

export interface LayoutControlProps<T extends Record<string, any>> {
    engine: UseDataTableResult<T>;
    slots?: Partial<DataTableSlots>;
    variant?: ToolbarVariant;
}

// Disabled items stay focusable, so the keyboard reaches Save and its pivot-mode reason.
const menuProps = menuListProps({ disabledItemsFocusable: true }, { paper: { elevation: 3, sx: { mt: 0.75, borderRadius: 2, minWidth: 240, maxWidth: 'min(320px, calc(100vw - 32px))' } } });

const srOnly = { position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' } as const;

export function LayoutControl<T extends Record<string, any>>({ engine, slots, variant = 'icon' }: LayoutControlProps<T>): ReactElement {
    const locale = useLocaleText();
    const direction = useTheme().direction; // the menu is portaled outside the grid root's dir
    const { api } = engine;
    const layout = engine.derived.layout;
    const LayoutIcon = slots?.layoutIcon ?? ViewsFeatherIcon;
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const close = () => setAnchor(null);

    const manual = layout.mode === 'manual';
    const saving = layout.status === 'saving';
    const failed = layout.status === 'error';
    const unsaved = layout.dirty && (manual || failed);
    const changed = layout.changedKeys.map((k) => locale.layoutParts[k] ?? k).join(', ');

    // One status line: failure / saving first, then the mode's own state.
    const statusText = failed
        ? locale.layoutSaveError
        : saving
            ? locale.layoutSaving
            : unsaved
                ? locale.layoutUnsaved
                : manual
                    ? (layout.status === 'saved' ? locale.layoutSaved : '')
                    : locale.layoutSavedAutomatically;


    const items: ReactElement[] = [];
    if (statusText) {
        items.push(
            <Box key="status" role="presentation" sx={{ px: 2, pt: 1, pb: 1, typography: 'body2', color: failed ? 'error.main' : 'text.secondary' }}>
                <Box component="span" sx={{ display: 'block', fontWeight: 500, color: failed ? 'error.main' : 'text.primary' }}>{statusText}</Box>
                {unsaved && changed ? <Box component="span" sx={{ display: 'block' }}>{changed}</Box> : null}
            </Box>,
            <Divider key="div-status" />,
        );
    }
    if (failed) {
        items.push(
            <MenuItem key="retry" disabled={saving || layout.saveBlocked} onClick={() => { api.layout.save(); close(); }}>
                <ListItemText primary={locale.layoutRetry} />
            </MenuItem>,
        );
    }
    if (manual) {
        items.push(
            // In pivot mode the reason is the item's second line: visible, and read when the
            // item gets keyboard focus (disabled items stay focusable in this menu).
            <MenuItem key="save" disabled={!layout.dirty || saving || layout.saveBlocked} onClick={() => { api.layout.save(); close(); }}>
                <ListItemText primary={locale.layoutSave} secondary={layout.saveBlocked ? locale.layoutPivotBlocked : undefined} />
            </MenuItem>,
            <MenuItem key="discard" disabled={!layout.dirty} onClick={() => { api.layout.discard(); close(); }}>
                <ListItemText primary={locale.layoutDiscard} />
            </MenuItem>,
        );
    }
    items.push(
        <MenuItem key="restore" disabled={layout.atOriginal} onClick={() => { api.layout.restoreOriginal(); close(); }}>
            <ListItemText primary={locale.layoutRestoreOriginal} />
        </MenuItem>,
    );

    return (
        <>
            <ToolbarButton
                variant={variant}
                icon={LayoutIcon}
                label={locale.toolbarLayout}
                aria-label={unsaved ? locale.layoutButtonDirty : locale.toolbarLayout}
                badge={unsaved}
                onClick={(e: any) => setAnchor(e.currentTarget)}
            />
            {/* Status changes are announced even with the menu closed (polite). */}
            <Box component="span" role="status" aria-live="polite" sx={srOnly}>
                {saving ? locale.layoutSaving : failed ? locale.layoutSaveError : layout.status === 'saved' ? locale.layoutSaved : ''}
            </Box>
            <Menu dir={direction} anchorEl={anchor} open={!!anchor} onClose={close} {...menuProps}>
                {items}
            </Menu>
        </>
    );
}
