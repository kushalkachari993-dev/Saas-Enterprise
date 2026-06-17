import argparse
import time

from app.core.database import SessionLocal
from app.services.jobs import run_one_job


def run_once() -> bool:
    with SessionLocal() as db:
        return run_one_job(db) is not None


def run_loop(poll_seconds: float) -> None:
    while True:
        processed = run_once()
        if not processed:
            time.sleep(poll_seconds)


def main() -> None:
    parser = argparse.ArgumentParser(description="TradeOS background worker")
    parser.add_argument("--once", action="store_true", help="Process at most one due job and exit")
    parser.add_argument("--poll-seconds", type=float, default=5.0, help="Sleep interval when no job is available")
    args = parser.parse_args()

    if args.once:
        run_once()
        return
    run_loop(args.poll_seconds)


if __name__ == "__main__":
    main()
