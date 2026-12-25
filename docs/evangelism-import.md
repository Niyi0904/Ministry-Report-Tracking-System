# Evangelism Excel import

Admins can import an .xlsx workbook from Admin → Evangelism. Select one or more worksheets, review each tab's column mapping, and confirm the combined preview. Tabs named Summary, Totals, Dashboard or Overview are skipped, as are empty tabs. Other tabs with a recognized Name column are selected by default. You can credit a member or leave the report unassigned. The first nonempty row supplies the column headings. Each import accepts up to 150 data rows, 50 combined columns, and a 5 MB workbook. Split larger imports into separate batches.

## Storage

The importer uses the existing Firestore collections.

- `evangelism/{sessionId}` holds the member ID, date, month key, and number of souls. An import creates a session per distinct date and worker attribution.
- `souls/{soulId}` holds the searchable soul record, session ID, member ID, date, and month key.
- `evangelism/{sessionId}/souls/{soulId}` holds the corresponding session copy.
- `evangelismImports/{importId}` records the importing admin, credited member, count, timestamp, and a payload hash for safe retries.

Map stable columns to name, date, phone, address, gender, status, and notes. Name and date are required. A default date can fill blank dates. Missing optional fields are stored as null. Status accepts saved, filled, or saved and filled. Gender accepts male or female. Dates must be Excel date cells or ISO dates such as 2025-04-01.

Unmapped columns default to additional fields. They are stored on each soul as an `extraFields` array of `{ label, value }` pairs. This preserves changing headings without creating new top-level Firestore fields. Admin record details display these values. Columns can also be ignored explicitly.

The import writes the records and audit entry atomically. Each record retains its worksheet name and original row number. The preview flags repeated normalized names with matching or missing phone numbers within the selected workbook. Review and exclude rows or acknowledge the remaining matches. This check does not search existing Firestore records. Retrying the same submission uses the same import ID. Uploading the same workbook as a new import can create duplicates. Review the credited member and dates before submitting. Phone numbers should be formatted as text in Excel to preserve leading zeroes.
## Member imports

Members can use Import Excel on their Evangelism page. The same worksheet mapping and validation apply. The server credits all imported records to the signed-in account. Members cannot select another account.

## Worker in training

The admin importer recognizes NAME OF WORKER IN TRAINING as the worker column. Review the suggested account matches before importing. A unique name match is suggested automatically. Unmatched or ambiguous names remain in the general report with their original worker name unless an admin selects an account. Rows credited to an account also appear in that member's report.

## Confirmation and corrections

The preview lists each valid row and its destination account. Admins can change an individual row to another account or the general report. Review and confirm shows the destination totals before the Firestore write. Use Back to preview to make corrections.
