#!/usr/bin/env python3
"""Writes the website's meetup files from the database (what the admin page edits).

    python3 scripts/export_meetups.py --out data       # from the site folder, to see the result on localhost
    python3 scripts/export_meetups.py --out data       # in the GitHub Action (.github/workflows/export-meetups.yml)

It writes, in the exact format the website and the meetups Apps Script already read:
  meetups.json         upcoming meetups (today and later, Israel time), sorted by date
  meetups-past.json    past meetups, newest first
  meetup-defaults.json each university's defaults
Only the public read access is used (the publishable key; visitors may read meetups anyway).
Only the standard library is used.
"""
import argparse
import json
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

SUPABASE_URL = "https://mcsykbnppqvstavcrrzd.supabase.co"
SUPABASE_KEY = "sb_publishable__mkK7bbpu4SJ5B1R8_tRig_SVBFyhir"  # public by design; the access rules protect the data

MEETUP_COLS = ("code,university,date,start_time,end_time,title,description,mode,place,entry_permit,food_mode,food,"
               "food_note,price,payment_link,poll,deadline,open")
DEFAULT_COLS = "university,start_time,end_time,mode,place,entry_permit,food_mode,food,food_note,price,payment_link"
# database column -> website key
KEYS = {"code": "id", "start_time": "start", "end_time": "end", "entry_permit": "entryPermit", "food_mode": "foodMode",
        "food_note": "foodNote", "payment_link": "paymentLink"}


def fetch(table, cols, order, page=500):
    """All rows, page by page (PostgREST returns at most 1000 rows per request)."""
    rows, offset = [], 0
    while True:
        url = f"{SUPABASE_URL}/rest/v1/{table}?select={cols}&order={order}&limit={page}&offset={offset}"
        req = urllib.request.Request(url, headers={"apikey": SUPABASE_KEY, "Authorization": f"Bearer {SUPABASE_KEY}", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=30) as r:
            batch = json.loads(r.read().decode("utf-8"))
        rows += batch
        if len(batch) < page:
            return rows
        offset += page


def empty(v):
    return v is None or v == "" or v == "default" or v == [] or (isinstance(v, dict) and not any(str(x).strip() for x in v.values()))


def to_site(row):
    """Database row -> the website's meetup object, leaving out empty fields (so university defaults apply)."""
    out = {}
    for k, v in row.items():
        if k == "entry_permit":
            if v:
                out["entryPermit"] = True
            continue
        if k == "open":
            out["open"] = bool(v)
            continue
        if empty(v):
            continue
        out[KEYS.get(k, k)] = v
    return out


def save(path, key, items):
    text = json.dumps({key: items}, ensure_ascii=False, indent=2) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == text:
        return False
    path.write_text(text, encoding="utf-8")
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True, help="the website's data folder")
    out = Path(ap.parse_args().out).expanduser()
    if not (out / "communities.json").exists():
        raise SystemExit(f"{out} doesn't look like the website's data folder (no communities.json)")

    today = datetime.now(ZoneInfo("Asia/Jerusalem")).strftime("%Y-%m-%d")
    meetups = [to_site(r) for r in fetch("meetups", MEETUP_COLS, "date.asc,start_time.asc")]
    defaults = [to_site(r) for r in fetch("meetup_defaults", DEFAULT_COLS, "university.asc")]
    for d in defaults:
        d.pop("open", None)
    upcoming = [m for m in meetups if m["date"] >= today]
    past = sorted((m for m in meetups if m["date"] < today), key=lambda m: (m["date"], m.get("start", "")), reverse=True)

    changed = [name for name, key, items in (("meetups.json", "meetups", upcoming),
                                              ("meetups-past.json", "pastMeetups", past),
                                              ("meetup-defaults.json", "meetupDefaults", defaults))
               if save(out / name, key, items)]
    print(f"{len(upcoming)} upcoming, {len(past)} past, {len(defaults)} universities; "
          + (f"updated: {', '.join(changed)}" if changed else "nothing changed"))


if __name__ == "__main__":
    main()
