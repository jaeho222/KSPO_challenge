import asyncio
import contextlib
import logging
import re
import uuid
from collections import Counter, defaultdict
from datetime import timedelta

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import func, or_, select, text
from sqlalchemy.orm import Session

from app import llm, schemas, social
from app.cleanup import purge_every_hour
from app.clock import now
from app.conditions import Interpretation
from app.config import Settings, get_settings
from app.db import get_session
from app.identity import client_hash, reader, writer
from app.interpret import RegionIndex, interpret
from app.models import (
    Course,
    DataSource,
    EtlRun,
    Facility,
    FitnessRecord,
    FitnessStandard,
    LlmCall,
    Region,
    Video,
    WriteEvent,
)
from app.models import Interpretation as InterpretationRow
from app.recommend import is_class, recommend

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
PAGE = 20
MIN_SAMPLE = 3


@contextlib.asynccontextmanager
async def lifespan(_: FastAPI):
    task = asyncio.create_task(purge_every_hour())
    yield
    task.cancel()


app = FastAPI(title="김코치 API", version="2.0.0", lifespan=lifespan)
app.include_router(social.router)


@app.exception_handler(RequestValidationError)
async def invalid_input(_: Request, error: RequestValidationError) -> JSONResponse:
    """기본 응답은 사용자가 보낸 값(전화번호 등)을 그대로 돌려준다. 어느 칸이 왜 틀렸는지만 남긴다."""
    problems = []
    for e in error.errors():
        message = str(e["ctx"]["error"]) if e["type"] == "value_error" else "값을 확인해 주세요."
        problems.append({"field": ".".join(str(p) for p in e["loc"][1:]), "message": message})
    first = problems[0]
    detail = first["message"] if first["message"] != "값을 확인해 주세요." else "입력한 값을 다시 확인해 주세요."
    return JSONResponse({"detail": detail, "problems": problems}, status_code=422)


# ── 공통 ──

_index: tuple[int, RegionIndex] | None = None


def region_index(session: Session = Depends(get_session)) -> RegionIndex:
    """지역 이름표. 데이터를 다시 적재했을 때만 새로 만든다."""
    global _index
    version = session.scalar(select(func.max(EtlRun.id)).where(EtlRun.status == "done")) or 0
    if _index is None or _index[0] != version:
        rows = session.execute(select(Region.name, Region.sido, Region.sigungu, Region.aliases)).all()
        _index = (version, RegionIndex.build([tuple(r) for r in rows]))
    return _index[1]


def collected_on(session: Session, key: str = "courses"):
    return session.scalar(select(DataSource.collected_on).where(DataSource.key == key))


def get_region(session: Session, name: str) -> Region:
    if region := session.get(Region, name):
        return region
    raise HTTPException(404, "그런 이름의 지역이 없어요. 목록에서 골라 주세요.")


@app.get("/api/health")
def health(session: Session = Depends(get_session)) -> dict[str, str]:
    session.execute(text("select 1"))
    return {"status": "ok"}


# ── 지역과 시간표 ──


@app.get("/api/regions")
def list_regions(session: Session = Depends(get_session)) -> list[schemas.RegionOut]:
    return list(session.scalars(select(Region).order_by(Region.name)))


@app.get("/api/regions/standing")
def region_standing(region: str, session: Session = Depends(get_session)) -> schemas.RegionStanding:
    mine = get_region(session, region)
    total, facilities, sports, ahead = session.execute(
        select(
            func.count(),
            func.avg(Region.facility_count),
            func.avg(Region.sport_count),
            func.count().filter(Region.facility_count > mine.facility_count),
        )
    ).one()
    return schemas.RegionStanding(
        region=mine, rank=ahead + 1, total=total, average_facilities=facilities, average_sports=sports
    )


@app.get("/api/board")
def board(
    region: str,
    day: int | None = Query(None, ge=0, le=6),
    sport: str | None = None,
    session: Session = Depends(get_session),
) -> schemas.Board:
    """그 요일에 여는 수업을 시작 시각 순서로. 운영 시간만 적힌 강좌는 시간표에 넣지 않는다."""
    place = get_region(session, region)
    day = now().weekday() if day is None else day
    rows = session.execute(
        select(Facility, Course)
        .join(Course, Course.facility_id == Facility.id)
        .where(Facility.region == region, Facility.active, Course.kind == "general", Course.time_ok)
        .order_by(Course.start_time, Facility.name, Course.id)
    ).all()
    rows = [(f, c) for f, c in rows if is_class(c)]
    counts = Counter(d for _, c in rows for d in c.days)
    today = [(f, c) for f, c in rows if day in c.days]
    sports = [s for s, _ in Counter(c.sport for _, c in today).most_common()]
    return schemas.Board(
        region=place,
        day=day,
        counts=[counts[d] for d in range(7)],
        sports=sports,
        classes=[
            schemas.BoardClass(
                course_id=c.id,
                facility_id=f.id,
                facility=f.name,
                address=f.address,
                name=c.name,
                sport=c.sport,
                start_time=c.start_time,
                end_time=c.end_time,
                price=c.price,
                audience=c.audience,
            )
            for f, c in today
            if sport is None or c.sport == sport
        ],
        collected_on=collected_on(session),
    )


# ── 조건 읽기와 추천 ──


@app.post("/api/interpret")
def interpret_text(
    body: schemas.InterpretIn,
    tasks: BackgroundTasks,
    who: str = Depends(client_hash),
    regions: RegionIndex = Depends(region_index),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> schemas.InterpretOut:
    """규칙 해석은 바로 답한다. AI 해석은 응답 뒤에 돌고 화면이 follow_up으로 받아 간다."""
    rule = interpret(body.text, regions)
    if not settings.anthropic_api_key:
        return schemas.InterpretOut(result=rule, follow_up=None)
    recent = session.scalar(
        select(func.count()).where(
            WriteEvent.client_hash == who, WriteEvent.created_at > func.now() - timedelta(hours=1)
        )
    )
    if recent >= settings.writes_per_hour or llm.spent_today() >= settings.daily_budget_usd:
        return schemas.InterpretOut(result=rule, follow_up=None)
    row = InterpretationRow(status="pending")
    session.add_all([row, WriteEvent(client_hash=who)])
    session.commit()
    tasks.add_task(llm.run_interpretation, row.id, body.text, rule, regions)
    return schemas.InterpretOut(result=rule, follow_up=row.id)


@app.get("/api/interpret/{ref}")
def interpret_follow_up(ref: uuid.UUID, session: Session = Depends(get_session)) -> schemas.FollowUp:
    row = session.get(InterpretationRow, ref)
    if row is None:
        raise HTTPException(404, "해석 결과가 없어요.")
    return schemas.FollowUp(status=row.status, result=Interpretation.model_validate(row.result) if row.result else None)


@app.post("/api/recommend")
def recommend_courses(
    body: schemas.RecommendIn,
    regions: RegionIndex = Depends(region_index),
    session: Session = Depends(get_session),
) -> schemas.RecommendOut:
    """몸 상태가 담긴 조건이라 주소(URL)가 아니라 본문으로만 받는다."""
    q = body.conditions.clean()
    if q.region and not regions.valid(q.region):
        raise HTTPException(422, "그런 이름의 지역이 없어요. 목록에서 골라 주세요.")
    result = recommend(session, q, body.class_only)
    start = (body.page - 1) * PAGE
    return schemas.RecommendOut(
        total=len(result.matches),
        page=body.page,
        size=PAGE,
        items=[
            schemas.MatchOut(
                facility=m.facility,
                courses=m.courses[:3],
                course_count=len(m.courses),
                reasons=m.reasons,
                cautions=m.cautions,
            )
            for m in result.matches[start : start + PAGE]
        ],
        relax=result.relax,
        collected_on=collected_on(session, "disability_courses" if q.accessible else "courses"),
    )


@app.get("/api/search")
def search(
    q: str = Query(min_length=1, max_length=60),
    page: int = Query(1, ge=1, le=500),
    regions: RegionIndex = Depends(region_index),
    session: Session = Depends(get_session),
) -> schemas.SearchOut:
    """시설 이름, 종목, 지역을 섞어 찾는다. "강동구 태권도"처럼 지역과 종목을 먼저 떼고 남은 말로 이름과 주소를 찾는다."""
    read = interpret(q, regions)
    conds = [Facility.active]
    rest = q
    used = {"region": [read.conditions.region] if read.conditions.region else read.region_candidates}
    if used["region"]:
        conds.append(or_(Facility.region.in_(used["region"]), Facility.sido.in_(used["region"])))
    if read.conditions.sports:
        teaches = select(Course.facility_id).where(Course.sport.in_(read.conditions.sports))
        conds.append(or_(Facility.sport.in_(read.conditions.sports), Facility.id.in_(teaches)))
    for e in read.evidence:
        if e.field in ("region", "sports"):
            for word in e.phrase.split():
                rest = rest.replace(word, " ", 1)
    rest_words = [w for w in rest.split() if not re.fullmatch(r"[시군구동장]|에서|에|쪽", w)]
    narrowed = [*conds, *(_name_like(w) for w in rest_words)]
    # "수영나라"처럼 종목이나 지역 이름이 든 상호도 찾는다.
    whole = [Facility.active, *(_name_like(w) for w in q.split())]
    match = or_(_all(narrowed), _all(whole))
    total = session.scalar(select(func.count()).select_from(Facility).where(match))
    counts = select(Course.facility_id, func.count().label("n")).group_by(Course.facility_id).subquery()
    n_courses = func.coalesce(counts.c.n, 0)
    rows = session.execute(
        select(Facility, n_courses)
        .outerjoin(counts, counts.c.facility_id == Facility.id)
        .where(match)
        .order_by(_all(whole).desc(), (n_courses > 0).desc(), Facility.name, Facility.id)
        .offset((page - 1) * PAGE)
        .limit(PAGE)
    ).all()
    return schemas.SearchOut(
        total=total,
        page=page,
        size=PAGE,
        items=[
            schemas.SearchHit(**schemas.FacilityOut.model_validate(f).model_dump(), course_count=n) for f, n in rows
        ],
    )


def _all(conds: list):
    out = conds[0]
    for c in conds[1:]:
        out = out & c
    return out


def _name_like(word: str):
    escaped = re.sub(r"([%_\\])", r"\\\1", word)
    return Facility.name.ilike(f"%{escaped}%") | Facility.address.ilike(f"%{escaped}%")


@app.get("/api/facilities/{fid}")
def facility(fid: str, session: Session = Depends(get_session)) -> schemas.FacilityDetail:
    f = session.get(Facility, fid)
    if f is None:
        raise HTTPException(404, "시설을 찾을 수 없어요.")
    courses = session.scalars(
        select(Course)
        .where(Course.facility_id == fid)
        .order_by(Course.kind.desc(), Course.start_time.nulls_last(), Course.name)
    ).all()
    base = schemas.FacilityOut.model_validate(f).model_dump()
    key = "courses" if f.voucher else "disability_facilities"
    return schemas.FacilityDetail(**base, active=f.active, courses=courses, collected_on=collected_on(session, key))


# ── 운동 영상 ──

AUDIENCES = {
    "10대": ("청소년", "공통"),
    "60대": ("어르신", "공통"),
    "70대 이상": ("어르신", "공통"),
    "50대": ("공통", "어르신"),
    "어린이": ("유소년", "공통"),
}


@app.post("/api/exercise")
def exercise(body: schemas.ExerciseIn, session: Session = Depends(get_session)) -> schemas.ExerciseOut:
    videos: dict[str, list[Video]] = defaultdict(list)
    for v in session.scalars(select(Video).where(Video.kind != "measure").order_by(Video.kind, Video.position)):
        videos[v.kind].append(v)
    audience = AUDIENCES.get(body.age or "", ("공통",))

    def by_step(items: list[Video], per_step: int, why: str = "") -> list[schemas.VideoGroup]:
        steps: dict[str, list[Video]] = defaultdict(list)
        for v in items:
            if len(steps[v.step]) < per_step:
                steps[v.step].append(v)
        return [schemas.VideoGroup(title=s or "운동", why=why, videos=vs) for s, vs in steps.items() if s]

    rehab = [
        schemas.VideoGroup(
            title=f"{part} 표준운동",
            why=f"공단이 단계를 나눠 만든 {part} 운동 가운데 1단계예요.",
            videos=[v for v in videos["rehab"] if v.topic == part and v.step == "1단계"][:4],
        )
        for part in body.pain
        if part in ("무릎", "허리", "어깨")
    ]
    wishes = []
    if body.age == "70대 이상":
        wishes += ["낙상 예방", "골다공증 예방", "인지노쇠 예방"]
    wishes += ["요통 예방"] * ("허리" in body.pain) + ["직장인 뭉친 어깨 예방"] * ("어깨" in body.pain)
    for goal, topic in (
        ("균형감각 · 순발력", "낙상 예방"),
        ("유연성 · 뻐근함 완화", "스트레칭"),
        ("근력 키우기", "근력운동"),
        ("체중 관리 · 유산소", "유산소"),
    ):
        wishes += [topic] * (goal in body.goals)
    topics = {v.topic for v in videos["routine"]}
    topic = next((t for t in wishes if t in topics), None)
    routine = [v for v in videos["routine"] if v.topic == topic and v.audience in ("공통", "성인")]

    week = f"{now().isocalendar().week % 4 + 1}주차"
    group = "어르신" if body.age == "70대 이상" else "성인"
    weekly = [v for v in videos["weekly"] if v.topic == week and v.audience == group]
    guide = []
    for goal in body.goals:
        found = [v for a in audience for v in videos["goal"] if v.topic == goal and v.audience == a][:4]
        if found:
            guide.append(schemas.VideoGroup(title=goal, why="고른 운동 목적에 맞는 운동처방 가이드예요.", videos=found))
    return schemas.ExerciseOut(
        rehab=rehab,
        routine=by_step(routine, 3),
        routine_topic=topic,
        weekly=by_step(weekly, 4),
        week=week,
        guide=guide,
    )


# ── 체력 기준과 기록 ──


def _measure_key(name: str) -> str:
    return re.sub(r"\(.*?\)|\s", "", name).replace("미터", "m").replace("걷기", "").replace("보행", "")


def _standards(session: Session, age: int, sex: str) -> list[FitnessStandard]:
    rows = session.scalars(
        select(FitnessStandard)
        .where(FitnessStandard.age_min <= age, FitnessStandard.age_max >= age, FitnessStandard.sex == sex[0])
        .order_by(FitnessStandard.id)
    ).all()
    if not rows:
        raise HTTPException(404, "이 나이의 기준표가 없어요. 만 11세부터 볼 수 있어요.")
    return list(rows)


@app.get("/api/fitness/standards")
def standards(
    age: int = Query(ge=11, le=110), sex: schemas.Sex = Query(), session: Session = Depends(get_session)
) -> schemas.StandardsOut:
    rows = _standards(session, age, sex)
    videos = session.scalars(select(Video).where(Video.kind == "measure")).all()
    items: dict[str, schemas.StandardItem] = {}
    for r in rows:
        if r.item not in items:
            key = _measure_key(r.item)
            url = next((v.url for v in videos if _measure_key(v.title) in key or key in _measure_key(v.title)), None)
            items[r.item] = schemas.StandardItem(
                item=r.item, unit=r.unit, direction=r.direction, grades={}, measure_url=url
            )
        items[r.item].grades[r.grade] = r.value
    return schemas.StandardsOut(
        stage=rows[0].stage,
        age_min=rows[0].age_min,
        age_max=rows[0].age_max,
        sex=sex,
        items=list(items.values()),
        collected_on=collected_on(session, "fitness_standards"),
    )


@app.post("/api/fitness/records")
def add_record(
    body: schemas.RecordIn,
    me: int = Depends(writer),
    session: Session = Depends(get_session),
) -> schemas.RecordOut:
    """등급은 서버의 기준표로 판정한다. 화면이 보낸 기준값은 받지 않는다."""
    rows = [r for r in _standards(session, body.age, body.sex) if r.item == body.item]
    if not rows:
        raise HTTPException(422, "이 나이에는 없는 측정 항목이에요.")
    values = [r.value for r in rows]
    span = max(max(values) - min(values), abs(max(values)) * 0.5, 1)
    lo, hi = min(values) - span * 3, max(values) + span * 3
    if not lo <= body.value <= hi:
        raise HTTPException(422, "측정값이 기준표와 너무 달라요. 단위를 확인해 주세요.")

    higher = rows[0].direction == "higher"
    passed = [r.grade for r in rows if (body.value >= r.value if higher else body.value <= r.value)]
    grade = min(passed, default=None)
    better = [r for r in rows if grade is None or r.grade < grade]
    target = max(better, key=lambda r: r.grade, default=None)

    key = {"participant_id": me, "item": body.item, "age_min": rows[0].age_min, "sex": body.sex}
    record = session.get(FitnessRecord, key) or FitnessRecord(**key)
    record.value, record.region = body.value, body.region
    session.add(record)
    session.commit()

    ahead = FitnessRecord.value >= body.value if higher else FitnessRecord.value <= body.value
    same = [FitnessRecord.item == body.item, FitnessRecord.age_min == rows[0].age_min, FitnessRecord.sex == body.sex]

    def standing(*extra) -> schemas.Standing:
        people, n = session.execute(select(func.count(), func.count().filter(ahead)).where(*same, *extra)).one()
        top = max(1, round(n / people * 100)) if people >= MIN_SAMPLE else None
        return schemas.Standing(top_percent=top, people=people)

    return schemas.RecordOut(
        grade=grade,
        next_grade=target.grade if target else None,
        next_value=target.value if target else None,
        level={1: "상급", 2: "중급"}.get(grade, "입문"),
        nation=standing(),
        region=standing(FitnessRecord.region == body.region)
        if body.region
        else schemas.Standing(top_percent=None, people=0),
    )


@app.get("/api/fitness/records")
def my_records(me: int | None = Depends(reader), session: Session = Depends(get_session)) -> dict[str, float]:
    if me is None:
        return {}
    rows = session.scalars(
        select(FitnessRecord).where(FitnessRecord.participant_id == me).order_by(FitnessRecord.updated_at)
    )
    return {r.item: r.value for r in rows}


# ── 데이터 현황 ──


@app.get("/api/data")
def data_status(session: Session = Depends(get_session), settings: Settings = Depends(get_settings)) -> schemas.DataOut:
    last = session.scalar(select(EtlRun).where(EtlRun.status == "done").order_by(EtlRun.id.desc()).limit(1))
    calls, failed = session.execute(
        select(func.count(), func.count(LlmCall.error)).where(LlmCall.created_at > func.now() - timedelta(days=7))
    ).one()
    return schemas.DataOut(
        sources=list(session.scalars(select(DataSource).order_by(DataSource.key))),
        loaded_at=last.finished_at if last else None,
        checks=last.checks if last else [],
        llm=schemas.LlmUsage(
            enabled=bool(settings.anthropic_api_key),
            calls_7d=calls,
            failed_7d=failed,
            cost_today_usd=llm.spent_today(),
            budget_usd=settings.daily_budget_usd,
        ),
    )
