/**
 * Props for MUI's inner elements, in one place.
 *
 * The grid supports `@mui/material` 7 and 9 (there is no v8). Both take a component's
 * inner-element props through `slotProps` (`slotProps.input`, `.htmlInput`, `.inputLabel`,
 * `.primary`, `.list`); MUI 9 removed the old props (`inputProps`, `InputProps`,
 * `InputLabelProps`, `primaryTypographyProps`, `MenuListProps`). Every inner-element prop
 * goes through these helpers, so a future MUI change is made here only.
 */
import { version } from '@mui/material';

/** Major version of the installed `@mui/material` (0 if it can't be read). */
export const MUI_MAJOR: number = Number.parseInt(String(version ?? ''), 10) || 0;

type Props = Record<string, any>;

/** Props for a Checkbox's `<input>` (e.g. its `aria-label`). */
export function checkboxInputProps(input: Props): Props {
    return { slotProps: { input } };
}

/**
 * TextField inner props: `input` = the Input component (adornments, `disableUnderline`),
 * `htmlInput` = the `<input>` element, `inputLabel` = the label.
 */
export function textFieldInnerProps(parts: { input?: Props; htmlInput?: Props; inputLabel?: Props }): Props {
    const { input, htmlInput, inputLabel } = parts;
    const slotProps: Props = {};
    if (input) slotProps.input = input;
    if (htmlInput) slotProps.htmlInput = htmlInput;
    if (inputLabel) slotProps.inputLabel = inputLabel;
    return { slotProps };
}

/** Props for a ListItemText's primary Typography. */
export function listItemTextPrimaryProps(primary: Props): Props {
    return { slotProps: { primary } };
}

/**
 * Props for a Menu's inner `MenuList` (e.g. its `aria-label`), merged with any other Menu
 * `slotProps` (`paper`, …).
 */
export function menuListProps(list: Props, slotProps: Props = {}): Props {
    return { slotProps: { ...slotProps, list } };
}
