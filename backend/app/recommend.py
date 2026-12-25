"""조건에 맞는 강좌를 고르고 이유를 붙인다.

지켜야 하는 조건(지역, 종목, 요일, 시간, 가격, 대상, 단계, 장애인 이용권)은 거르고,
목적과 아픈 곳은 순서를 정하는 데만 쓴다. 맞는 곳이 없으면 몰래 조건을 풀지 않고, 무엇을 빼면 몇 곳이 나오는지 알려준다.
"""

import re
from collections import defaultdict
from collections.abc import Callable
from dataclasses import dataclass
from datetime import time, timedelta

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.conditions import Conditions
from app.models import Course, Facility, Region

SLOTS = {"오전": (time(5), time(12)), "오후": (time(12), time(18)), "저녁": (time(18), time(23, 59))}
ALLOWED_LEVELS = {"입문": {"입문"}, "중급": {"중급"}, "상급": {"중급", "상급"}}
DISABILITY_WORDS = {
    "지체": {"지체"},
    "뇌병변": {"뇌병변"},
    "시각": {"시각"},
    "청각/언어": {"청각/언어", "언어"},
    "지적/자폐": {"지적/자폐", "지적"},
}

# 아래 두 표는 팀이 정한 규칙이고 전문가 검수를 받지 않았다 (docs/decisions.md 4번).
GOAL_SPORTS = {
    "체중 관리 · 유산소": {"수영", "댄스(줌바 등)", "에어로빅", "복싱", "줄넘기", "축구(풋살)", "농구", "배드민턴", "테니스", "스쿼시", "롤러인라인", "헬스", "크로스핏"},
    "근력 키우기": {"헬스", "크로스핏", "클라이밍", "필라테스", "주짓수", "유도", "복싱"},
    "유연성 · 뻐근함 완화": {"요가", "필라테스", "무용(발레 등)"},
    "균형감각 · 순발력": {"요가", "필라테스", "무용(발레 등)", "태권도", "탁구", "펜싱", "롤러인라인", "빙상(스케이트)"},
}  # fmt: skip
# 뛰기, 착지, 급한 방향 전환, 메치기가 많은 종목
IMPACT = {
    "태권도", "합기도", "줄넘기", "축구(풋살)", "농구", "배구", "스쿼시", "크로스핏", "배드민턴", "테니스", "복싱",
    "유도", "주짓수", "에어로빅", "클라이밍", "댄스(줌바 등)",
}  # fmt: skip
OVERHEAD = {"배드민턴", "테니스", "배구", "야구", "클라이밍", "수영"}


def allowed_audience(age: str) -> set[str]:
    if age == "어린이":
        return {"어린이"}
    if age == "10대":
        return {"청소년"}
    return {"어르신", "성인"} if age in ("60대", "70대 이상") else {"성인"}


def minutes(c: Course) -> int | None:
    if not (c.time_ok and c.start_time and c.end_time):
        return None
    span = timedelta(hours=c.end_time.hour, minutes=c.end_time.minute) - timedelta(
        hours=c.start_time.hour, minutes=c.start_time.minute
    )
    return int(span.total_seconds() // 60)


def is_class(c: Course) -> bool:
    """세 시간 이내면 수업 시간, 그보다 길면 시설 운영 시간으로 본다."""
    m = minutes(c)
    return m is not None and m <= 180


Pair = tuple[Facility, Course | None]


def rules(q: Conditions) -> dict[str, Callable[[Facility, Course | None], bool]]:
    """걸러내는 조건 이름 → 통과 여부. 이름은 화면의 조건 이름과 같다."""
    out: dict[str, Callable[[Facility, Course | None], bool]] = {}
    if q.sports:
        out["sports"] = lambda f, c: (c.sport if c else f.sport) in q.sports
    if q.exclude_sports:
        out["exclude_sports"] = lambda f, c: (
            f.sport not in q.exclude_sports and (c is None or c.sport not in q.exclude_sports)
        )
    if q.days:
        out["days"] = lambda f, c: c is not None and bool(set(c.days) & set(q.days))
    if q.times:
        spans = [SLOTS[t] for t in q.times]
        out["times"] = lambda f, c: (
            c is not None and c.time_ok and any(c.start_time < hi and c.end_time > lo for lo, hi in spans)
        )
    if q.max_price:
        out["max_price"] = lambda f, c: c is not None and c.price is not None and c.price <= q.max_price
    if q.level:
        out["level"] = lambda f, c: c is None or c.level is None or c.level in ALLOWED_LEVELS[q.level]
    if q.age:
        fits = allowed_audience(q.age)
        out["age"] = lambda f, c: c is None or not c.audience or bool(set(c.audience) & fits)
    if q.sex == "남성":
        out["sex"] = lambda f, c: c is None or not re.search(r"여성\s?전용|여성만", f"{c.name} {c.description}")
    if q.disability_types:
        wanted = set().union(*(DISABILITY_WORDS[t] for t in q.disability_types))
        out["disability_types"] = lambda f, c: (
            c is None or not c.disability_types or bool(set(c.disability_types) & wanted)
        )
    return out


def load(session: Session, region: str, accessible: bool) -> list[Pair]:
    kind = "disability" if accessible else "general"
    place = Facility.region == region if " " in region or region == "세종시" else Facility.sido == region
    listed = or_(Facility.disability) if accessible else Facility.voucher
    stmt = (
        select(Facility, Course)
        .outerjoin(Course, (Course.facility_id == Facility.id) & (Course.kind == kind))
        .where(place, listed, Facility.active)
    )
    return [(f, c) for f, c in session.execute(stmt)]


@dataclass
class Match:
    facility: Facility
    courses: list[Course]
    score: int
    reasons: list[str]
    cautions: list[str]


def _score_course(q: Conditions, c: Course) -> int:
    score = 0
    if q.age and c.audience:
        score += 4 if "어르신" in c.audience and q.age in ("60대", "70대 이상") else 2
    if q.level and c.level:
        score += 2
    if q.days and set(c.days) <= set(q.days):
        score += 1
    if q.disability_types and c.disability_types:
        score += 2
    return score + is_class(c)


def _score_sport(q: Conditions, sport: str) -> tuple[int, list[str], list[str]]:
    score, reasons, cautions = 0, [], []
    for goal in q.goals:
        if sport in GOAL_SPORTS[goal]:
            score += 2
            reasons.append(f"‘{goal}’에 맞춰 고른 종목이에요.")
    legs = [p for p in q.pain if p != "어깨"]
    if legs and sport in IMPACT:
        score -= 4
        cautions.append(f"뛰거나 방향을 급히 바꾸는 동작이 많은 종목이라 {'·'.join(legs)}에 부담이 될 수 있어요.")
    if "어깨" in q.pain and sport in OVERHEAD:
        score -= 3
        cautions.append("팔을 머리 위로 드는 동작이 많은 종목이라 어깨에 부담이 될 수 있어요.")
    if q.age in ("60대", "70대 이상") and not q.sports and sport in IMPACT - {"댄스(줌바 등)"}:
        score -= 2
    return score, reasons, cautions


def _facts(q: Conditions, f: Facility, c: Course | None) -> tuple[list[str], list[str]]:
    """데이터에 적힌 말로 이유를 만든다. 데이터에 없으면 없다고 알린다."""
    reasons, cautions = [], []
    if c is None:
        cautions.append("등록된 강좌 정보가 없어요. 무엇을 배울 수 있는지 시설에 물어보세요.")
        return reasons, cautions
    if q.times and not is_class(c):
        cautions.append("적힌 시간은 운영 시간이에요. 반마다 시작 시각이 달라요.")
    if q.age:
        fits = sorted(set(c.audience) & allowed_audience(q.age), reverse=True)
        if fits:
            reasons.append(f"강좌에 ‘{'·'.join(fits)}’ 대상이라고 적혀 있어요.")
        elif not c.audience:
            cautions.append("대상 나이가 적혀 있지 않아요. 등록 전에 확인해 주세요.")
    if q.level and c.level:
        reasons.append(f"강좌 이름에 ‘{c.level}’ 단계라고 적혀 있어요.")
    if q.disability_types and c.disability_types:
        reasons.append(f"받는 장애 유형에 {', '.join(q.disability_types)} 장애가 적혀 있어요.")
    if q.max_price and c.price:
        reasons.append(f"등록된 금액이 {c.price:,}원이에요.")
    return reasons, cautions


def rank(q: Conditions, pairs: list[Pair]) -> list[Match]:
    groups: dict[str, list[Pair]] = defaultdict(list)
    for f, c in pairs:
        groups[f.id].append((f, c))
    out = []
    for group in groups.values():
        f = group[0][0]
        courses = sorted(
            (c for _, c in group if c),
            key=lambda c: (-_score_course(q, c) - _score_sport(q, c.sport)[0], c.start_time or time(23, 59), c.id),
        )
        best = courses[0] if courses else None
        sport_score, reasons, cautions = _score_sport(q, best.sport if best else f.sport)
        more, warn = _facts(q, f, best)
        score = sport_score + (_score_course(q, best) if best else -5) + bool(f.phone)
        out.append(Match(f, courses, score, more + reasons, cautions + warn))
    out.sort(key=lambda m: (-m.score, m.facility.name, m.facility.id))
    return out


@dataclass
class Result:
    matches: list[Match]
    # 조건 하나를 뺐을 때 나오는 시설 수 (결과가 적을 때만)
    relax: dict[str, int]


def recommend(session: Session, q: Conditions, class_only: bool = False) -> Result:
    if not q.region:
        return Result([], {})
    pairs = load(session, q.region, q.accessible)
    checks = rules(q)
    if class_only:
        pairs = [(f, c) for f, c in pairs if c and is_class(c)]

    def passing(skip: str | None = None) -> list[Pair]:
        active = [fn for name, fn in checks.items() if name != skip]
        return [(f, c) for f, c in pairs if all(fn(f, c) for fn in active)]

    matches = rank(q, passing())
    relax: dict[str, int] = {}
    if len(matches) < 3:
        for name in checks:
            n = len({f.id for f, _ in passing(skip=name)})
            if n > len(matches):
                relax[name] = n
        sido = session.scalar(select(Region.sido).where(Region.name == q.region))
        if sido and sido != q.region:
            wide = load(session, sido, q.accessible)
            n = len({f.id for f, c in wide if all(fn(f, c) for fn in checks.values())})
            if n > len(matches):
                relax["region"] = n
    return Result(matches, relax)
