"""추천이 조건을 어기지 않는지 원본 JSON과 대조한다. 위반이 하나라도 있으면 실패한다.

실행: python -m evals.recommend [--update]
추천 코드가 쓰는 표(DB)가 아니라 원본의 요일 문자열, 시각, 금액, 시군구 칸을 다시 읽어 확인한다.
"""

import argparse
import json
import re
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

from sqlalchemy import select

from app.conditions import Conditions
from app.config import get_settings
from app.db import SessionLocal
from app.models import Region
from app.recommend import recommend
from etl.normalize import clean, make_id, mask_contacts, match_key, sport_of

BASELINE = Path(__file__).with_name("baseline_recommend.json")
TOP = 20
WEEKDAYS, WEEKEND = [0, 1, 2, 3, 4], [5, 6]
CASES = {
    "60대, 무릎, 평일 오전": dict(age="60대", pain=["무릎"], days=WEEKDAYS, times=["오전"]),
    "어린이, 주말": dict(age="어린이", days=WEEKEND),
    "수영, 저녁": dict(sports=["수영"], times=["저녁"]),
    "10만원 이하, 태권도 제외": dict(max_price=100000, exclude_sports=["태권도"]),
    "장애인 이용권, 시각": dict(accessible=True, disability_types=["시각"]),
    "입문, 유연성": dict(level="입문", goals=["유연성 · 뻐근함 완화"]),
    "70대 이상, 균형": dict(age="70대 이상", goals=["균형감각 · 순발력"]),
}
CLOCK = {"오전": ("05:00", "12:00"), "오후": ("12:00", "18:00"), "저녁": ("18:00", "23:59")}
GWANGJU = {"동구", "서구", "남구", "북구", "광산구"}


class Source:
    def __init__(self, raw_dir: Path) -> None:
        def read(name: str) -> list[dict]:
            return json.loads((raw_dir / name).read_text(encoding="utf-8"))

        self.place: dict[str, str] = {}
        by_brno = defaultdict(list)
        for f in read("kspo_facilities.json"):
            fid = make_id(f["brno"], f["facil_sn"])
            self.place[fid] = self._region(f)
            by_brno[f["brno"]].append(fid)
        self.disabled = set()
        for f in read("kspo_disable_sports_lecture_facility.json"):
            fid = make_id("disability", clean(f["facil_nm"]), clean(f["road_addr"]))
            self.place[fid] = self._region(f)
            self.disabled.add((self._region(f), match_key(clean(f["facil_nm"]))))
        self.lectures = defaultdict(list)
        for x in read("kspo_lecture_info.json"):
            self.lectures["general", make_id(x["brno"], x["facil_sn"])].append(
                (
                    x["course_nm"],
                    x.get("lectr_weekday_val"),
                    x.get("start_tm"),
                    x.get("equip_tm"),
                    x.get("settl_amt"),
                    x["item_nm"],
                    "",
                )
            )
        for x in read("kspo_disable_sports_lecture_lecture.json"):
            for fid in by_brno.get(x["busi_reg_no"], []):
                self.lectures["disability", fid].append(
                    (x["course_nm"], x.get("weekday"), x.get("start_time"), x.get("end_time"), x.get("settl_amt"), x["cntnt_fst"], x.get("dspsn_ty_nm") or ""))  # fmt: skip

    @staticmethod
    def _region(row: dict) -> str:
        city, local = row["city_nm"], row["local_nm"]
        if city == "전남광주":
            city = "광주" if local in GWANGJU else "전남"
        return "세종시" if city == "세종" else f"{city} {local}"

    def violations(self, region: str, q: dict, match) -> list[str]:
        f, out = match.facility, []
        if self.place.get(f.id) != region:
            out.append("지역")
        if (
            q.get("accessible")
            and (region, match_key(f.name)) not in self.disabled
            and not self.lectures["disability", f.id]
        ):
            out.append("장애인 이용권")
        kind = "disability" if q.get("accessible") else "general"
        for c in match.courses:
            rows = [r for r in self.lectures[kind, f.id] if mask_contacts(clean(r[0])) == c.name]
            if not any(self._fits(r, q) for r in rows):
                out.append(f"강좌 {c.name}")
        return out

    @staticmethod
    def _fits(row: tuple, q: dict) -> bool:
        name, days, start, end, price, sport, types = row
        sport = sport_of(sport)
        start, end = (f"{t[:2]}:{t[-2:]}" if t else "" for t in (start, end))
        if end and end <= "02:00" and start >= "05:00":
            end = "24:00"
        checks = [
            not q.get("sports") or sport in q["sports"],
            sport not in q.get("exclude_sports", []),
            not q.get("days") or any((days or "0000000")[d] == "1" for d in q["days"]),
            not q.get("times") or any(start < CLOCK[t][1] and end > CLOCK[t][0] for t in q["times"]),
            not q.get("max_price") or int(price or 0) <= q["max_price"],
            q.get("level") != "입문"
            or not re.search(r"중급|상급|고급", name)
            or bool(re.search(r"입문|초급|기초", name)),
            not types or "시각" not in q.get("disability_types", []) or "시각" in types,
        ]
        adult = q.get("age", "")[:2] in ("60", "70")
        kids_only = re.search(r"유아|유치부|초등|어린이|키즈", name) and not re.search(
            r"성인|시니어|어르신|실버|경로|여성|주부|직장|일반|엄마", name
        )
        return all(checks) and not (adult and kids_only)


def measure() -> tuple[dict, list[str]]:
    source = Source(get_settings().raw_dir)
    n, bad, per_case = Counter(), [], {}
    with SessionLocal() as session:
        regions = list(session.scalars(select(Region.name).order_by(Region.name)))
        for label, q in CASES.items():
            found, unknown_age, shown = [], 0, 0
            # 모든 시군구를 돌되 조건마다 셋에 하나씩 건너뛰어 시간을 줄인다.
            for region in regions[len(per_case) % 3 :: 3]:
                result = recommend(session, Conditions(region=region, **q))
                found.append(len(result.matches))
                n["queries"] += 1
                for m in result.matches[:TOP]:
                    n["results"] += 1
                    shown += 1
                    unknown_age += not (m.courses and m.courses[0].audience)
                    for v in source.violations(region, q, m):
                        bad.append(f"{label} / {region} / {m.facility.name}: {v}")
                session.expunge_all()
            per_case[label] = {
                "regions": len(found),
                "with_results": round(sum(x > 0 for x in found) / len(found), 4),
                "median_results": statistics.median(found),
                "age_not_written": round(unknown_age / max(1, shown), 4),
            }
    return {"queries": n["queries"], "results": n["results"], "violations": len(bad), "cases": per_case}, bad


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--update", action="store_true")
    args = parser.parse_args()
    current, bad = measure()
    print(json.dumps(current, ensure_ascii=False, indent=2))
    if bad:
        print(*bad[:20], sep="\n")
        sys.exit(f"조건을 어긴 추천 {len(bad)}건")
    if args.update:
        BASELINE.write_text(json.dumps(current, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        return
    baseline = json.loads(BASELINE.read_text(encoding="utf-8"))
    for label, case in current["cases"].items():
        if case["with_results"] < baseline["cases"][label]["with_results"] - 0.01:
            sys.exit(f"결과가 나오는 지역이 줄었어요: {label}")


if __name__ == "__main__":
    main()
