from datetime import time

import pytest
from sqlalchemy import func, select

from app.models import Course, EtlRun, Facility, Region
from etl import normalize as n
from etl import run
from etl.quality import failures, run_checks
from etl.transform import transform


@pytest.mark.parametrize(
    ("city", "local", "expected"),
    [
        ("전남광주", "북구", ("광주", "북구")),
        ("전남광주", "순천시", ("전남", "순천시")),
        ("서울", "중구", ("서울", "중구")),
    ],
)
def test_merged_province_is_split_back(city, local, expected):
    assert n.region_of(city, local) == expected


def test_address_prefixes_are_unified():
    assert n.short_address("전라북도 김제시 도작9길 14") == "전북 김제시 도작9길 14"
    assert n.short_address("전남광주통합특별시 순천시 1") == "전남 순천시 1"
    assert n.sido_in_address("경기도화성시병점동") == "경기"


def test_hours_that_cannot_be_trusted_are_marked():
    assert n.hours_of("06:00", "00:00") == (time(6), time(23, 59), True)
    assert n.hours_of("18:00", "17:00")[2] is False
    assert n.hours_of("0900", "2200") == (time(9), time(22), True)
    assert n.hours_of(None, "09:00")[2] is False


def test_contacts_keep_office_lines_and_hide_mobiles():
    text = "문의 010-1234-5678 / 02-2066-1515 / a@b.com"
    assert "1234" not in n.mask_contacts(text) and "a@b.com" not in n.mask_contacts(text)
    assert n.landline(text) == "02-2066-1515"
    assert n.landline("☎ 000-000-0000") is None
    assert n.phone_of("01012345678") is None


def test_audience_and_level_come_from_the_name_first():
    assert n.audience_of("어린이 수영", "성인반도 있어요") == ["어린이"]
    assert n.audience_of("수영", "학생 할인, 여성 탈의실") == []
    assert n.level_of("수영 초급") == "입문"
    assert n.level_of("수영 초급~상급") is None


def test_transform_joins_dedupes_and_drops_personal_names(raw):
    ds = transform(raw)
    assert ds.stats["course_duplicates"] == 1
    assert ds.stats["course_orphans"] == 1
    pool = next(f for f in ds.facilities if f["name"] == "노원수영장")
    # 장애인 시설 목록의 "노원 수영장"과 같은 곳으로 합친다.
    assert pool["voucher"] and pool["disability"] and pool["phone"] == "02-1234-5678"
    assert sum("노원" in f["name"] for f in ds.facilities) == 1
    kinds = {c["name"]: c["kind"] for c in ds.courses}
    assert kinds["장애인 수영"] == "disability"
    assert "대표자이름" not in str(ds.facilities)
    assert {r["name"] for r in ds.regions} == {"서울 노원구", "광주 북구", "전남 순천시"}


def test_load_is_repeatable_and_keeps_vanished_facilities(session, raw_dir, raw, monkeypatch):
    monkeypatch.setattr(run, "failures", lambda checks: [])
    assert run.run(session, raw_dir) is not None
    assert run.run(session, raw_dir) is None  # 바뀐 것이 없으면 건너뛴다
    counts = lambda: [session.scalar(select(func.count()).select_from(m)) for m in (Facility, Course, Region)]  # noqa: E731
    before = counts()
    run.run(session, raw_dir, force=True)
    assert counts() == before
    # 다음 수집에서 시설이 빠지면 지우지 않고 내린다
    (raw_dir / "facilities.json").write_text(__import__("json").dumps(raw["facilities"][:4]), encoding="utf-8")
    run.run(session, raw_dir)
    session.expire_all()
    assert session.scalar(select(Facility.active).where(Facility.name == "순천볼링")) is False


def test_failed_quality_check_stops_the_load(session, raw_dir):
    # 세 지역뿐이라 시군구 수 검사에 걸린다
    with pytest.raises(run.QualityError, match="시군구 수"):
        run.run(session, raw_dir)
    assert session.scalar(select(func.count()).select_from(Facility)) == 0
    assert session.scalar(select(EtlRun.status)) == "failed"


def test_shrunken_source_is_blocked(raw):
    manifest = {k: {"title": k, "min_rows": 0} for k in raw}
    bad = failures(run_checks(raw, transform(raw), manifest, previous={"courses": 100}))
    assert any("직전 대비" in c["name"] for c in bad)
