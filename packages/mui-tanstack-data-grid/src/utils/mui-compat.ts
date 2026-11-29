/**
 * Cross-version props for MUI's inner elements.
 *
 * The grid supports `@mui/material` 5, 6, 7 and 9 (there is no v8). MUI 6 moved props for
 * a component's inner elements into `slotProps` (`slotProps.input`, `.htmlInput`,
 * `.inputLabel`, `.primary`, `.list`), MUI 9 removed the old props (`inputProps`,
 * `InputProps`, `InputLabelProps`, `primaryTypographyProps`, `MenuListProps`), and MUI 5 only
 * knows the old ones. Passing the wrong form is silently ignored AND reaches the DOM (React
 * warns), so these helpers pick the form the installed MUI understands.
 */
import { version } from '@mui/material';

/** Major version of the installed `@mui/material` (5 if it can't be read — the old API). */
export const MUI_MAJOR: number = Number.parseInt(String(version ?? ''), 10) || 5;

const SLOT_PROPS = MUI_MAJOR >= 6;

type Props = Record<string, any>;

/** Props for a Checkbox's `<input>` (e.g. its `aria-label`). */
export function checkboxInputProps(input: Props): Props {
    return SLOT_PROPS ? { slotProps: { input } } : { inputProps: input };
}

/**
 * TextField inner props: `input` = the Input component (adornments, `disableUnderline`),
 * `htmlInput` = the `<input>` element, `inputLabel` = the label.
 */
export function textFieldInnerProps(parts: { input?: Props; htmlInput?: Props; inputLabel?: Props }): Props {
    const { input, htmlInput, inputLabel } = parts;
    if (SLOT_PROPS) {
        const slotProps: Props = {};
        if (input) slotProps.input = input;
        if (htmlInput) slotProps.htmlInput = htmlInput;
        if (inputLabel) slotProps.inputLabel = inputLabel;
        return { slotProps };
    }
    const out: Props = {};
    if (input) out.InputProps = input;
    if (htmlInput) out.inputProps = htmlInput;
    if (inputLabel) out.InputLabelProps = inputLabel;
    return out;
}

/** Props for a ListItemText's primary Typography. */
export function listItemTextPrimaryProps(primary: Props): Props {
    return SLOT_PROPS ? { slotProps: { primary } } : { primaryTypographyProps: primary };
}

/**
 * Props for a Menu's inner `MenuList` (e.g. its `aria-label`), merged with any other Menu
 * `slotProps` (`paper`, …), which every supported version accepts.
 */
export function menuListProps(list: Props, slotProps: Props = {}): Props {
    if (SLOT_PROPS) return { slotProps: { ...slotProps, list } };
    return { MenuListProps: list, ...(Object.keys(slotProps).length ? { slotProps } : {}) };
}
