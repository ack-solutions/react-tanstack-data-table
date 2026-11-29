# Security policy

## Supported versions

| Package | Supported |
| --- | --- |
| `@ackplus/mui-tanstack-data-grid` | the latest minor of the current major |
| `@ackplus/react-tanstack-data-table` | no — deprecated; move to `@ackplus/mui-tanstack-data-grid` |

## Reporting a vulnerability

Please **don't open a public issue** for a security problem. Report it privately through GitHub:
**Security** tab → **Report a vulnerability** on
[ack-solutions/react-tanstack-data-table](https://github.com/ack-solutions/react-tanstack-data-table/security).

Include the affected version, how to reproduce it, and the impact you see. We aim to acknowledge reports
within a few working days and will credit you in the release notes unless you'd rather we didn't.

## Notes on dependencies

- **Excel export (`xlsx`)** is an *optional* peer. SheetJS stopped publishing fixed builds to npm at
  `0.18.5`, which has known advisories in its file *parser*; the grid only *writes* workbooks. Install a
  fixed build from the SheetJS CDN, or pass your own writer with `exportExcelWriter`. See the package
  README.
- **CSV export** neutralises spreadsheet formula injection by default (`exportSanitizeCSV`).
