# Ministry years

Admins create and activate reporting periods from Admin → Ministry years. Enter an inclusive start and end date. Periods cannot overlap. Creating a year activates it immediately, with no assigned activity records. Historical years remain available in the ministry-year selector.

New evangelism records, imports, follow-ups and prayer participation are tagged with the year containing the record date. Once years are configured, dates outside all configured periods are rejected. Imports show the destination year for each row.

## Existing records

Before creating a fresh year, create the first historical period if existing records should be grouped. Select “Include existing unassigned records within this first year's dates” to include matching legacy records in that period. This is a date-based view of those records and does not rewrite them. Then create the new year without legacy inclusion.

Unmatched legacy records remain available in the Unassigned legacy records view. That view is read-only in the interface when ministry years are configured. No records are deleted when a year is created.

## Access

The year-creation API verifies the session and the administrator status in the user profile. Firestore security rules must also deny client writes to ministryYears, ministrySettings and user role/status fields. The repository does not contain deployed Firestore rules, so verify these protections before deployment.