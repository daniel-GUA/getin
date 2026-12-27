# getin
## Deploy note
Old hashed files in `assets/` (cv-*, admin-*, prep-*) are kept on purpose. A student whose browser still has the old page open loads the old file name; deleting it shows "Couldn't load this part". Remove files older than a month only.

## Closing-date reminders for hand-written programmes
Programmes written into `JOBS` in index.html with a `closes:` date also need a row in the
`curated_deadlines` table (job_id, co, role, closes, levels). A daily job
(`send_curated_deadlines`, 07:14 Lagos time) tells students who qualify, and haven't marked
the programme applied, 14, 7 and 2 days before it closes. Update the row when a date changes.
