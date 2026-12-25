"""공공데이터 적재: 읽기 → 정제 → 품질 검사 → 한 트랜잭션으로 적재.

실행: python -m etl.run [--force] [--check]
같은 원본과 같은 코드로 이미 적재했으면 건너뛴다. 품질 검사에 실패하면 DB의 데이터는 그대로 둔다.
"""

import argparse
import hashlib
import json
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import SessionLocal
from app.models import Course, DataSource, EtlRun, Facility, FitnessStandard, Region, Video
from etl.quality import failures, run_checks
from etl.transform import Dataset, read, transform

# 동시에 두 번 돌지 않게 막는 잠금. 트랜잭션이 끝나면 저절로 풀린다.
LOCK = 20260922


class QualityError(RuntimeError):
    pass


def digest(path: Path) -> str:
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def fingerprint(hashes: dict[str, str]) -> str:
    """원본 파일과 ETL 코드가 둘 다 같을 때만 같은 값이 된다."""
    h = hashlib.sha256(json.dumps(hashes, sort_keys=True).encode())
    for path in sorted(Path(__file__).parent.glob("*.py")):
        h.update(path.read_bytes())
    return h.hexdigest()


def copy_rows(session: Session, model, rows: list[dict], columns: list[str]) -> None:
    cursor = session.connection().connection.cursor()
    table = model.__tablename__ if isinstance(model, type) else model
    with cursor.copy(f"COPY {table} ({', '.join(columns)}) FROM STDIN") as copy:
        for row in rows:
            copy.write_row([row[c] for c in columns])


def columns_of(model, skip: tuple[str, ...] = ("id",)) -> list[str]:
    return [c.name for c in model.__table__.columns if c.name not in skip]


def load(session: Session, ds: Dataset, raw: dict, manifest: dict, hashes: dict[str, str]) -> None:
    session.execute(text("TRUNCATE courses, regions, videos, fitness_standards, data_sources RESTART IDENTITY"))
    # 시설은 후기와 문의가 참조하므로 비우지 않고 덮어쓴다.
    cols = columns_of(Facility, ("active",))
    session.execute(text("CREATE TEMP TABLE facilities_new (LIKE facilities INCLUDING DEFAULTS) ON COMMIT DROP"))
    copy_rows(session, "facilities_new", ds.facilities, cols)
    session.execute(text("UPDATE facilities SET active = false"))
    updates = ", ".join(f"{c} = excluded.{c}" for c in cols if c != "id")
    session.execute(
        text(
            f"INSERT INTO facilities ({', '.join(cols)}, active) SELECT {', '.join(cols)}, true FROM facilities_new "
            f"ON CONFLICT (id) DO UPDATE SET {updates}, active = true"
        )
    )
    copy_rows(session, Course, ds.courses, columns_of(Course))
    copy_rows(session, Region, ds.regions, columns_of(Region))
    copy_rows(session, Video, ds.videos, columns_of(Video))
    copy_rows(session, FitnessStandard, ds.standards, columns_of(FitnessStandard))
    for key, meta in manifest.items():
        session.add(
            DataSource(
                key=key,
                title=meta["title"],
                provider=meta["provider"],
                collected_on=datetime.fromisoformat(meta["collected_on"]).date(),
                raw_rows=len(raw[key]),
                loaded_rows=ds.loaded[key],
                sha256=hashes[key],
            )
        )


def run(session: Session, raw_dir: Path, force: bool = False) -> EtlRun | None:
    manifest = json.loads((raw_dir / "manifest.json").read_text(encoding="utf-8"))
    session.execute(select(func.pg_advisory_xact_lock(LOCK)))
    try:
        hashes = {key: digest(raw_dir / meta["file"]) for key, meta in manifest.items()}
        mark = fingerprint(hashes)
        last = session.scalar(select(EtlRun).where(EtlRun.status == "done").order_by(EtlRun.id.desc()).limit(1))
        if last and last.fingerprint == mark and not force:
            session.rollback()
            return None
        started = datetime.now(UTC)
        previous = dict(session.execute(select(DataSource.key, DataSource.raw_rows)).all())
        raw = read(raw_dir, manifest)
        ds = transform(raw)
        checks = run_checks(raw, ds, manifest, previous)
        bad = failures(checks)
        record = EtlRun(started_at=started, status="failed" if bad else "done", fingerprint=mark, checks=checks)
        if not bad:
            load(session, ds, raw, manifest, hashes)
        record.finished_at = datetime.now(UTC)
        session.add(record)
        session.commit()
        if bad:
            raise QualityError("; ".join(f"{c['name']} {c['value']} (기준 {c['op']} {c['limit']})" for c in bad))
        return record
    except BaseException:
        session.rollback()
        raise


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--force", action="store_true", help="이미 적재한 데이터라도 다시 적재")
    parser.add_argument("--check", action="store_true", help="DB를 건드리지 않고 품질 검사만 한다")
    args = parser.parse_args()
    raw_dir = get_settings().raw_dir
    started = time.monotonic()
    if args.check:
        manifest = json.loads((raw_dir / "manifest.json").read_text(encoding="utf-8"))
        raw = read(raw_dir, manifest)
        ds = transform(raw)
        checks = run_checks(raw, ds, manifest)
        print({**ds.loaded}, {**ds.stats})
    else:
        try:
            with SessionLocal() as session:
                record = run(session, raw_dir, args.force)
        except QualityError as error:
            sys.exit(f"품질 검사 실패, 적재하지 않았어요: {error}")
        if record is None:
            print("원본과 코드가 그대로라 적재를 건너뛰었어요.")
            return
        checks = record.checks
    for c in checks:
        print(
            f"{'통과' if c['ok'] else '실패' if c['block'] else '주의'}  {c['name']}  {c['value']} ({c['op']} {c['limit']})"
        )
    print(f"{time.monotonic() - started:.1f}초")
    if failures(checks):
        sys.exit(1)


if __name__ == "__main__":
    main()
