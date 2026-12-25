"""적재 전 품질 검사. 막는 검사(block)가 하나라도 실패하면 적재하지 않는다."""

from collections.abc import Iterable

from etl import normalize as n
from etl.transform import VIDEO_HOST, Dataset


def _fill(rows: list[dict], key: str) -> float:
    return sum(bool(r[key]) for r in rows) / len(rows) if rows else 0.0


def _check(name: str, value: float, op: str, limit: float, block: bool = True) -> dict:
    ok = value >= limit if op == ">=" else value <= limit
    return {"name": name, "value": round(value, 4), "op": op, "limit": limit, "block": block, "ok": ok}


def run_checks(raw: dict, ds: Dataset, manifest: dict, previous: dict[str, int] | None = None) -> list[dict]:
    checks = []
    for key, meta in manifest.items():
        checks.append(_check(f"{meta['title']}: 원본 행 수", len(raw[key]), ">=", meta["min_rows"]))
        # 직전 적재보다 20% 넘게 줄면 수집이 중간에 끊긴 것으로 본다.
        if previous and previous.get(key):
            checks.append(_check(f"{meta['title']}: 직전 대비 비율", len(raw[key]) / previous[key], ">=", 0.8))

    f, c = ds.facilities, ds.courses
    total = max(1, len(raw["courses"]))
    d_total = max(1, len(raw["disability_courses"]))
    ids = [x["id"] for x in f]
    texts: Iterable[str] = (t for x in c for t in (x["name"], x["description"]))
    leaked = sum(bool(n.MOBILE.search(t)) for t in texts) + sum(
        bool(n.MOBILE.search(f"{x['address_detail']} {x['phone'] or ''}")) for x in f
    )
    checks += [
        _check("시설 이름 채움률", _fill(f, "name"), ">=", 0.999),
        _check("시설 주소 채움률", _fill(f, "address"), ">=", 0.999),
        _check("시설 대표번호 채움률", _fill(f, "phone"), ">=", 0.3, block=False),
        _check("강좌 이름 채움률", _fill(c, "name"), ">=", 0.999),
        _check("강좌 요일 채움률", _fill(c, "days"), ">=", 0.99),
        _check("강좌 금액 채움률", _fill(c, "price"), ">=", 0.99),
        _check("시간 조건에 쓸 수 있는 강좌 비율", _fill(c, "time_ok"), ">=", 0.9),
        _check("시설 번호 중복", len(ids) - len(set(ids)), "<=", 0),
        _check("겹쳐서 뺀 강좌 비율", ds.stats["course_duplicates"] / (total + d_total), "<=", 0.05),
        _check("시설을 못 찾은 강좌 비율", ds.stats["course_orphans"] / total, "<=", 0.06),
        _check("시설을 못 찾은 장애인 강좌 비율", ds.stats["disability_course_orphans"] / d_total, "<=", 0.35),
        _check("시도 칸과 주소가 어긋난 시설 비율", ds.stats["sido_mismatch"] / max(1, len(f)), "<=", 0.01),
        _check("시도를 읽을 수 없는 주소 비율", ds.stats["sido_unreadable"] / max(1, len(f)), "<=", 0.01),
        _check("시군구 수(하한)", len(ds.regions), ">=", 220),
        _check("시군구 수(상한)", len(ds.regions), "<=", 235),
        _check("등급 순서가 뒤집힌 체력 기준", ds.stats["standard_not_monotonic"], "<=", 0),
        _check("다른 주소를 가리키는 영상", sum(not v["url"].startswith(VIDEO_HOST) for v in ds.videos), "<=", 0),
        _check("가려지지 않은 휴대전화 번호", leaked, "<=", 0),
    ]
    return checks


def failures(checks: list[dict]) -> list[dict]:
    return [c for c in checks if c["block"] and not c["ok"]]
