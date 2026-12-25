import json
import os

os.environ["DATABASE_URL"] = os.getenv("TEST_DATABASE_URL", "postgresql+psycopg://kspo:kspo@localhost:5432/kspo_test")
os.environ["ANTHROPIC_API_KEY"] = ""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.config import Settings, get_settings
from app.db import SessionLocal, engine
from app.main import app
from app.models import Base

PLACE = {"city_nm": "서울", "local_nm": "노원구", "road_addr": "서울특별시 노원구 동일로 1", "main_event_nm": "수영"}


def lecture(name: str, brno: str = "1", **over) -> dict:
    row = {
        "brno": brno, "facil_sn": "1", "course_nm": name, "item_nm": "수영", "lectr_weekday_val": "1010100",
        "start_tm": "09:00", "equip_tm": "09:50", "settl_amt": "60000", "course_seta_desc_cn": "",
    }  # fmt: skip
    return row | over


def raw_data() -> dict[str, list[dict]]:
    """손으로 읽을 수 있는 크기의 원본. 실제 파일과 칸 이름이 같다."""
    return {
        "facilities": [
            {**PLACE, "brno": "1", "facil_sn": "1", "facil_nm": "노원수영장", "faci_daddr": "지하 1층(상계동)", "pres_nm": "대표자이름"},
            {**PLACE, "brno": "2", "facil_sn": "1", "facil_nm": "상계태권도", "faci_daddr": "2층(상계동)", "main_event_nm": "태권도", "pres_nm": "대표자이름"},
            {**PLACE, "brno": "3", "facil_sn": "1", "facil_nm": "북구체육관", "city_nm": "전남광주", "local_nm": "북구", "road_addr": "전남광주통합특별시 북구 1", "faci_daddr": ""},
            {**PLACE, "brno": "4", "facil_sn": "1", "facil_nm": "북구요가", "city_nm": "광주", "local_nm": "북구", "road_addr": "광주광역시 북구 2", "faci_daddr": "", "main_event_nm": "요가"},
            {**PLACE, "brno": "5", "facil_sn": "1", "facil_nm": "순천볼링", "city_nm": "전남광주", "local_nm": "순천시", "road_addr": "전라남도 순천시 3", "faci_daddr": "", "main_event_nm": "볼링"},
        ],
        "courses": [
            lecture("성인 오전 수영", course_seta_desc_cn="문의: 02-1234-5678, 010-1111-2222"),
            lecture("어르신 아쿠아", start_tm="10:00", equip_tm="10:50", lectr_weekday_val="0101000"),
            lecture("어린이 수영", start_tm="16:00", equip_tm="16:50"),
            lecture("어린이 수영", start_tm="16:00", equip_tm="16:50"),
            lecture("태권도", "2", item_nm="태권도", start_tm="14:00", equip_tm="21:00", lectr_weekday_val="1111100", settl_amt="105000"),
            lecture("주인 없는 강좌", "99"),
        ],
        "disability_facilities": [
            {**PLACE, "facil_nm": "노원 수영장", "res_telno": "0212345678", "faci_daddr": ""},
            {**PLACE, "facil_nm": "새 장애인체육관", "res_telno": "01012345678", "faci_daddr": "", "main_event_nm": "탁구"},
        ],
        "disability_courses": [
            {"busi_reg_no": "1", "course_nm": "장애인 수영", "cntnt_fst": "수영", "weekday": "0101000", "start_time": "14:00",
             "end_time": "15:00", "settl_amt": "110000", "dspsn_ty_nm": "지체, 시각"},
        ],
        "video_guide": [], "video_rehab": [], "video_routine": [], "video_weekly": [], "video_measure": [],
        "fitness_standards": [
            {"age_stage": "성인기(만19세~64세)", "grade": f"{g}등급", "sex": "여", "age_range": "60~64",
             "items": {"상대악력 (%)": str(v), "10미터 왕복 달리기 (초)": str(t)}}
            for g, v, t in ((1, 41.9, 15.3), (2, 38.0, 16.8), (3, 34.1, 18.0))
        ],
    }  # fmt: skip


MANIFEST_KEYS = list(raw_data())


@pytest.fixture
def raw():
    return raw_data()


@pytest.fixture
def raw_dir(tmp_path, raw):
    manifest = {}
    for key, rows in raw.items():
        body = {"standards": rows} if key == "fitness_standards" else rows
        (tmp_path / f"{key}.json").write_text(json.dumps(body, ensure_ascii=False), encoding="utf-8")
        manifest[key] = {
            "file": f"{key}.json", "title": key, "provider": "시험", "collected_on": "2026-09-22", "min_rows": 0,
        }  # fmt: skip
    (tmp_path / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False), encoding="utf-8")
    return tmp_path


@pytest.fixture(scope="session", autouse=True)
def schema():
    # 테스트가 실수로 개발 DB를 비우지 않게 막는다.
    assert engine.url.database.endswith("_test"), "테스트 DB 이름은 _test로 끝나야 합니다"
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)


@pytest.fixture(autouse=True)
def clean(schema):
    yield
    names = ", ".join(t.name for t in Base.metadata.sorted_tables)
    with engine.begin() as c:
        c.execute(text(f"TRUNCATE {names} RESTART IDENTITY CASCADE"))


@pytest.fixture
def session():
    with SessionLocal() as s:
        yield s


@pytest.fixture
def loaded(session, raw_dir, monkeypatch):
    """작은 원본을 실제 ETL로 적재한다. 전체 데이터에 맞춘 시군구 수 같은 기준만 끈다."""
    from etl import run

    monkeypatch.setattr(run, "failures", lambda checks: [])
    run.run(session, raw_dir)
    return session


@pytest.fixture
def settings():
    return Settings(anthropic_api_key="", writes_per_hour=1000)


@pytest.fixture
def client(settings):
    app.dependency_overrides[get_settings] = lambda: settings
    yield TestClient(app)
    app.dependency_overrides.clear()


@pytest.fixture
def other(client):
    """쿠키를 따로 갖는 다른 사람."""
    return TestClient(app)
