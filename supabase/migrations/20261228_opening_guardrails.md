# Opening guardrails (28 Dec 2026)

Applied in Supabase as migration `opening_guardrails`.

- `opening_rules` table: patterns that auto-reject an opening when it is added or approved.
  - `curated` (feed items only): blog copies of programmes GetIN already lists itself.
  - `ineligible`: pharmacy-, law- or medicine-only, or limited to another country's citizens.
  - `roundup`: "40+ vacancies" style posts.
- `opening_norm(title)`: title with years, brackets, "| site" endings and filler words removed.
- Trigger `openings_guard`: on insert or status change to new/approved, rejects rule matches
  and any title whose normalised form matches a live opening. The reason is written to `notes`.
- Override: put `[keep]` in the opening's notes before approving it.
- To add a rule: `insert into opening_rules(kind,pattern,reason,feed_only) values (...)`.

## Dates and expiry (28 Dec 2026)
- `promote_auto_dates()`: copies the checker's `auto_closes`/`auto_opens` into `closes`/`opens` when the
  advert text gives an unambiguous date (month name, ISO date, or a day above 12). Ambiguous dd/mm vs mm/dd
  dates (e.g. 01/11/2027) are left for an admin.
- `expire_feed_openings()` (cron `getin-expire-feed`, 04:29 UTC daily): runs the above, then removes blog
  (feed) posts 7 days after they close. `[keep]` in notes skips it.
- Site now loads up to 600 openings (was 300).
