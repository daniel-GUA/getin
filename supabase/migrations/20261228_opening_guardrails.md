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
