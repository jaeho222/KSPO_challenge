"""원본 JSON을 표에 넣을 행으로 바꾼다. DB를 모른다."""

import json
import re
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from pathlib import Path

from etl import normalize as n

VIDEO_HOST = "http://openapi.kspo.or.kr/"
GOAL_OF_FACTOR = {
    "근력": "근력 키우기",
    "근력/근지구력": "근력 키우기",
    "유연성": "유연성 · 뻐근함 완화",
    "심폐지구력": "체중 관리 · 유산소",
    "전신지구력": "체중 관리 · 유산소",
    "유산소": "체중 관리 · 유산소",
}
BALANCE = "균형감각 · 순발력"


@dataclass
class Dataset:
    facilities: list[dict] = field(default_factory=list)
    courses: list[dict] = field(default_factory=list)
    regions: list[dict] = field(default_factory=list)
    videos: list[dict] = field(default_factory=list)
    standards: list[dict] = field(default_factory=list)
    # 적재한 행 수(출처별)와 품질 검사에 쓰는 셈
    loaded: Counter = field(default_factory=Counter)
    stats: Counter = field(default_factory=Counter)


def read(raw_dir: Path, manifest: dict) -> dict[str, list[dict]]:
    out = {}
    for key, meta in manifest.items():
        data = json.loads((raw_dir / meta["file"]).read_text(encoding="utf-8"))
        out[key] = data["standards"] if isinstance(data, dict) else data
    return out


def _facility(row: dict, fid: str) -> dict:
    sido, sigungu = n.region_of(row.get("city_nm"), row.get("local_nm"))
    return {
        "id": fid,
        "region": n.region_name(sido, sigungu),
        "sido": sido,
        "sigungu": sigungu,
        "name": n.clean(row.get("facil_nm")),
        "sport": n.sport_of(row.get("main_event_nm")),
        "address": n.short_address(row.get("road_addr")),
        "address_detail": n.mask_contacts(n.clean(row.get("faci_daddr"))),
        "phone": n.phone_of(row.get("res_telno")),
        "voucher": False,
        "disability": False,
    }


def build_facilities(raw: dict, ds: Dataset) -> tuple[dict, dict]:
    """두 시설 목록을 하나로 합친다. 대표자 이름은 읽지 않는다."""
    by_key: dict[tuple[str, str], dict] = {}
    by_brno: dict[str, list[dict]] = defaultdict(list)
    by_name: dict[tuple[str, str], dict] = {}
    for row in raw["facilities"]:
        f = _facility(row, n.make_id(row["brno"], row["facil_sn"]))
        f["voucher"] = True
        ds.stats["sido_mismatch"] += n.sido_in_address(n.clean(row.get("road_addr"))) not in (f["sido"], None)
        ds.stats["sido_unreadable"] += n.sido_in_address(n.clean(row.get("road_addr"))) is None
        by_key[row["brno"], row["facil_sn"]] = f
        by_brno[row["brno"]].append(f)
        by_name.setdefault((f["region"], n.match_key(f["name"])), f)
        ds.facilities.append(f)
    ds.loaded["facilities"] = len(ds.facilities)

    only = {}
    for row in raw["disability_facilities"]:
        name = n.clean(row.get("facil_nm"))
        fid = n.make_id("disability", name, n.clean(row.get("road_addr")))
        f = _facility(row, fid)
        ds.loaded["disability_facilities"] += 1
        same = by_name.get((f["region"], n.match_key(name)))
        if same:
            ds.stats["disability_matched_by_name"] += 1
            same["disability"] = True
            same["phone"] = same["phone"] or f["phone"]
        elif fid not in only:
            f["disability"] = True
            only[fid] = f
    ds.facilities += only.values()
    return by_key, by_brno


def _course(fid: str, kind: str, row: dict, keys: dict[str, str]) -> dict:
    get = lambda k: row.get(keys[k]) if keys[k] else None  # noqa: E731
    name = n.mask_contacts(n.clean(get("name")))
    description = n.description_of(get("description"))
    start, end, ok = n.hours_of(get("start"), get("end"))
    return {
        "facility_id": fid,
        "kind": kind,
        "name": name,
        "sport": n.sport_of(get("sport")),
        "days": n.days_of(get("days")),
        "start_time": start,
        "end_time": end,
        "time_ok": ok,
        "price": n.price_of(get("price")),
        "description": description,
        "audience": n.audience_of(name, description),
        "level": n.level_of(name),
        "disability_types": sorted({n.clean(t) for t in str(get("types") or "").split(",") if n.clean(t)}),
    }


GENERAL = {
    "name": "course_nm", "sport": "item_nm", "days": "lectr_weekday_val", "start": "start_tm", "end": "equip_tm",
    "price": "settl_amt", "description": "course_seta_desc_cn", "types": "",
}  # fmt: skip
DISABILITY = {
    "name": "course_nm", "sport": "cntnt_fst", "days": "weekday", "start": "start_time", "end": "end_time",
    "price": "settl_amt", "description": "", "types": "dspsn_ty_nm",
}  # fmt: skip


def build_courses(raw: dict, ds: Dataset, by_key: dict, by_brno: dict) -> None:
    seen = set()

    def add(source: str, course: dict) -> None:
        sig = (course["facility_id"], course["kind"], course["name"], course["sport"], tuple(course["days"]),
               course["start_time"], course["end_time"], course["price"], course["description"])  # fmt: skip
        if sig in seen:
            ds.stats["course_duplicates"] += 1
            return
        seen.add(sig)
        ds.loaded[source] += 1
        ds.courses.append(course)

    for row in raw["courses"]:
        facility = by_key.get((row["brno"], row["facil_sn"]))
        if facility is None:
            ds.stats["course_orphans"] += 1
            continue
        # 시설 목록에는 전화번호가 없다. 강좌 설명에 적힌 대표번호를 가져온다.
        facility["phone"] = facility["phone"] or n.landline(str(row.get("course_seta_desc_cn") or ""))
        add("courses", _course(facility["id"], "general", row, GENERAL))

    # 장애인 강좌에는 시설 이름이 없지만 사업자번호가 일반 시설 목록의 것과 같다.
    # 한 사업자가 시설을 여러 곳 두면 종목이 같은 곳이 하나일 때만 잇는다.
    for row in raw["disability_courses"]:
        candidates = by_brno.get(row.get("busi_reg_no"), [])
        if len(candidates) > 1:
            sport = n.sport_of(row.get("cntnt_fst"))
            candidates = [f for f in candidates if f["sport"] == sport]
        if len(candidates) != 1:
            ds.stats["disability_course_orphans"] += 1
            continue
        candidates[0]["disability"] = True
        add("disability_courses", _course(candidates[0]["id"], "disability", row, DISABILITY))


def build_regions(ds: Dataset) -> None:
    groups = defaultdict(list)
    for f in ds.facilities:
        groups[f["region"]].append(f)
    # 동 이름이 한 시군구에만 몰려 있을 때만 별명으로 쓴다.
    towns: dict[str, Counter] = defaultdict(Counter)
    districts: dict[str, Counter] = defaultdict(Counter)
    for f in ds.facilities:
        for town in set(re.findall(r"\(([가-힣]{1,4}\d?동)[),]", f["address_detail"])):
            towns[town][f["region"]] += 1
        parts = f["address"].split()
        if len(parts) > 2 and f["sigungu"].endswith("시") and re.fullmatch(r"[가-힣]+구", parts[2]):
            districts[parts[2]][f["region"]] += 1
    aliases = defaultdict(list)
    for name, where in [*districts.items(), *towns.items()]:
        region, count = where.most_common(1)[0]
        if count >= 3 and count / where.total() >= 0.95:
            aliases[region].append(name)
    for name, fs in sorted(groups.items()):
        ds.regions.append(
            {
                "name": name,
                "sido": fs[0]["sido"],
                "sigungu": fs[0]["sigungu"],
                "aliases": sorted(aliases[name]),
                "facility_count": sum(f["voucher"] for f in fs),
                "sport_count": len({f["sport"] for f in fs if f["voucher"]}),
                "disability_count": sum(f["disability"] for f in fs),
            }
        )


def build_videos(raw: dict, ds: Dataset) -> None:
    """원본은 영상의 장면마다 한 줄이라 같은 운동이 되풀이된다. 운동 하나에 한 줄만 남긴다."""

    def goal(row: dict) -> str:
        return GOAL_OF_FACTOR.get(n.clean(row.get("ftns_fctr_nm")), BALANCE)

    specs = {
        "video_guide": ("goal", goal, lambda r: "", "trng_mscl_part"),
        "video_rehab": ("rehab", lambda r: n.clean(r.get("trng_part_nm")), lambda r: n.clean(r.get("trng_step_nm")), ""),
        "video_routine": ("routine", lambda r: n.clean(r.get("trng_aim_nm")), lambda r: n.clean(r.get("trng_se_nm")), "trng_part_nm"),
        "video_weekly": ("weekly", lambda r: n.clean(r.get("trng_week_nm")), lambda r: n.clean(r.get("trng_sqnc_nm")), ""),
        "video_measure": ("measure", lambda r: n.clean(r.get("vdo_ttl_nm")), lambda r: "", "msrmt_part_nm"),
    }  # fmt: skip
    for source, (kind, topic, step, part) in specs.items():
        seen = set()
        for i, row in enumerate(raw[source]):
            title = n.clean(row.get("trng_nm"))
            if not title:
                ds.stats["video_untitled"] += 1
                continue
            item = {
                "kind": kind,
                "topic": topic(row),
                "step": step(row),
                "title": title,
                "description": n.clean(row.get("vdo_desc")),
                "part": n.clean(row.get(part)) if part else "",
                "audience": n.clean(row.get("aggrp_nm")) or "공통",
                "place": n.clean(row.get("trng_plc_nm")),
                "level": n.clean(row.get("ftns_lvl_nm")),
                "tool": n.clean(row.get("tool_nm")),
                "url": n.clean(row.get("file_url")) + n.clean(row.get("file_nm")),
                "position": i,
            }
            sig = (item["topic"], item["step"], item["title"], item["audience"])
            if sig not in seen:
                seen.add(sig)
                ds.loaded[source] += 1
                ds.videos.append(item)


def _ages(stage: str, value: str) -> tuple[int, int]:
    nums = [int(x) for x in re.findall(r"\d+", value)]
    if "이상" in value:
        return nums[0], 120
    return nums[0], nums[-1]


def build_standards(raw: dict, ds: Dataset) -> None:
    """만 11세부터의 1~3등급 숫자 기준만 싣는다. 개월로 나뉜 유아기, 범위로만 적힌 체지방·BMI는 뺀다."""
    rows = []
    for s in raw["fitness_standards"]:
        if s["age_stage"].startswith("유아기") or not re.fullmatch(r"[123]등급", s["grade"]):
            ds.stats["standard_skipped"] += 1
            continue
        lo, hi = _ages(s["age_stage"], s["age_range"])
        for label, value in s["items"].items():
            if not re.fullmatch(r"-?\d+(\.\d+)?", value.strip()):
                ds.stats["standard_items_skipped"] += 1
                continue
            m = re.fullmatch(r"(.+?)\s*\(([^)]*)\)", n.clean(label))
            rows.append(
                {
                    "stage": s["age_stage"].split("(")[0],
                    "age_min": lo,
                    "age_max": hi,
                    "sex": s["sex"],
                    "grade": int(s["grade"][0]),
                    "item": m[1] if m else n.clean(label),
                    "unit": m[2] if m else "",
                    "value": float(value),
                }
            )
    groups = defaultdict(dict)
    for r in rows:
        groups[r["age_min"], r["sex"], r["item"]][r["grade"]] = r["value"]
    for r in rows:
        g = groups[r["age_min"], r["sex"], r["item"]]
        r["direction"] = "lower" if g[min(g)] < g[max(g)] else "higher"
        ordered = [g[k] for k in sorted(g)]
        ds.stats["standard_not_monotonic"] += ordered != sorted(ordered, reverse=r["direction"] == "higher")
    ds.standards = rows
    ds.loaded["fitness_standards"] = len({(r["age_min"], r["sex"], r["grade"]) for r in rows})


def transform(raw: dict) -> Dataset:
    ds = Dataset()
    by_key, by_brno = build_facilities(raw, ds)
    build_courses(raw, ds, by_key, by_brno)
    build_regions(ds)
    build_videos(raw, ds)
    build_standards(raw, ds)
    return ds
