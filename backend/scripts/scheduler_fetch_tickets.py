#!/usr/bin/env python3
"""
Scheduler script: runs at 1 AM IST daily and fetches Freshdesk ticket data
for the past 3 months (from the 1st day of that month) using get_all_tickets,
then saves the processed DataFrame to backend/data/all_tickets_df.csv.

Run from repo root:
  cd backend && python scripts/scheduler_fetch_tickets.py

Or with TZ=Asia/Kolkata if using cron:
  0 1 * * * cd /path/to/Freshdesk/backend && TZ=Asia/Kolkata python scripts/scheduler_fetch_tickets.py --once
"""

import os
import sys
import argparse
from datetime import datetime

# Ensure backend is on path when run as script
_BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _BACKEND_DIR not in sys.path:
    sys.path.insert(0, _BACKEND_DIR)

from apscheduler.schedulers.blocking import BlockingScheduler
from apscheduler.triggers.cron import CronTrigger


def first_day_of_three_months_ago_utc():
    """Return ISO date string for 1st day of the month that is 3 months ago (UTC)."""
    now = datetime.utcnow()
    year, month = now.year, now.month
    month -= 3
    while month <= 0:
        month += 12
        year -= 1
    return f"{year}-{month:02d}-01T00:00:00Z"


def fetch_and_save_tickets():
    """Fetch tickets for past 3 months (from 1st day) via get_all_tickets and save CSV."""
    from utils.freshdesk_util import get_all_tickets_df

    updated_since = first_day_of_three_months_ago_utc()
    print(f"[{datetime.now().isoformat()}] Fetching tickets (updated_since={updated_since})...")
    try:
        df = get_all_tickets_df(updated_since)
        data_dir = os.path.join(_BACKEND_DIR, "data")
        os.makedirs(data_dir, exist_ok=True)
        csv_path = os.path.join(data_dir, "all_tickets_df.csv")
        df.to_csv(csv_path, index=False)
        print(f"[{datetime.now().isoformat()}] Saved {len(df)} tickets to {csv_path}")
    except Exception as e:
        print(f"[{datetime.now().isoformat()}] Error: {e}", file=sys.stderr)
        raise


def main():
    parser = argparse.ArgumentParser(description="Fetch Freshdesk tickets at 1 AM IST or once.")
    parser.add_argument(
        "--once",
        action="store_true",
        help="Run fetch once and exit (no scheduler).",
    )
    args = parser.parse_args()

    if args.once:
        fetch_and_save_tickets()
        return

    # Schedule at 1 AM Asia/Kolkata
    scheduler = BlockingScheduler(timezone="Asia/Kolkata")
    scheduler.add_job(
        fetch_and_save_tickets,
        CronTrigger(hour=1, minute=0),
        id="fetch_tickets",
    )
    print("Scheduler started. Next run at 1:00 AM IST. Ctrl+C to stop.")
    scheduler.start()


if __name__ == "__main__":
    main()
