#!/usr/bin/env python3
"""Print SQL that records the curated listings' status in public.listing_state.
Run it after changing a curated listing in index.html and paste the output into the
Supabase SQL editor. When a listing goes from closed to open, everyone who pressed
"Alert me when it reopens" gets a notification."""
import re, sys, pathlib, html
src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'index.html').read_text(encoding='utf-8')
i = src.index('const JOBS=['); j = src.index('\n];', i)
q = lambda s: "'" + s.replace("'", "''") + "'"
rows = []
for m in re.finditer(r"\{id:'(\w+)',(?:(?:added|closes|opens):'[^']*',|(?:pro|grad):(?:true|false),)*url:'[^']*'.*?co:'([^']*)',role:'([^']*)'.*?status:'(\w+)',label:'([^']*)'", src[i:j]):
    jid, co, role, st, label = (html.unescape(x) for x in m.groups())
    st = 'open' if st == 'open' else 'closed'
    rows.append(f"({q(jid)},{q(co)},{q(role)},{q(st)},{q(label)})")
print("insert into public.listing_state (job_id, co, role, status, label) values\n " + ",\n ".join(rows) +
      "\non conflict (job_id) do update set co=excluded.co, role=excluded.role, status=excluded.status, label=excluded.label, updated_at=now()\n"
      "where (listing_state.co, listing_state.role, listing_state.status, listing_state.label) is distinct from (excluded.co, excluded.role, excluded.status, excluded.label);")
