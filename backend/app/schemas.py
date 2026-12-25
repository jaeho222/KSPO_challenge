import re
import uuid
from datetime import date, datetime, time
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints

from app.conditions import Conditions, Interpretation, Sport

Sex = Literal["여성", "남성"]


def _line(max_length: int, min_length: int = 1):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)]


def _phone(value: str) -> str:
    digits = re.sub(r"\D", "", value)
    if not re.fullmatch(r"0\d{8,10}", digits):
        raise ValueError("전화번호를 010-1234-5678처럼 적어 주세요.")
    return digits


class Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ── 시설과 강좌 ──


class RegionOut(Out):
    name: str
    sido: str
    sigungu: str
    facility_count: int
    sport_count: int
    disability_count: int


class RegionStanding(BaseModel):
    region: RegionOut
    rank: int
    total: int
    average_facilities: float
    average_sports: float


class CourseOut(Out):
    id: int
    kind: Literal["general", "disability"]
    name: str
    sport: str
    days: list[int]
    start_time: time | None
    end_time: time | None
    time_ok: bool
    price: int | None
    description: str
    audience: list[str]
    level: str | None
    disability_types: list[str]


class FacilityOut(Out):
    id: str
    name: str
    region: str
    sport: str
    address: str
    address_detail: str
    phone: str | None
    voucher: bool
    disability: bool


class FacilityDetail(FacilityOut):
    active: bool
    courses: list[CourseOut]
    collected_on: date | None


class BoardClass(BaseModel):
    course_id: int
    facility_id: str
    facility: str
    address: str
    name: str
    sport: str
    start_time: time
    end_time: time
    price: int | None
    audience: list[str]


class Board(BaseModel):
    region: RegionOut
    day: int
    # 요일별 수업 수. 월요일부터
    counts: list[int]
    sports: list[str]
    classes: list[BoardClass]
    collected_on: date | None


class RecommendIn(BaseModel):
    conditions: Conditions
    class_only: bool = False
    page: int = Field(1, ge=1, le=500)


class MatchOut(BaseModel):
    facility: FacilityOut
    courses: list[CourseOut]
    course_count: int
    reasons: list[str]
    cautions: list[str]


class RecommendOut(BaseModel):
    total: int
    page: int
    size: int
    items: list[MatchOut]
    # 조건 하나를 뺐을 때 나오는 시설 수
    relax: dict[str, int]
    collected_on: date | None


class SearchHit(FacilityOut):
    course_count: int


class SearchOut(BaseModel):
    total: int
    page: int
    size: int
    items: list[SearchHit]


class InterpretIn(BaseModel):
    text: _line(200, 2)


class InterpretOut(BaseModel):
    result: Interpretation
    # AI 해석이 뒤이어 도는 경우 결과를 받아 갈 번호
    follow_up: uuid.UUID | None


class FollowUp(BaseModel):
    status: Literal["pending", "done", "failed"]
    result: Interpretation | None


# ── 운동 영상과 체력 기준 ──


class VideoOut(Out):
    id: int
    topic: str
    step: str
    title: str
    description: str
    part: str
    audience: str
    place: str
    level: str
    tool: str
    url: str


class ExerciseIn(BaseModel):
    age: str | None = Field(None, max_length=10)
    goals: list[str] = Field(default_factory=list, max_length=4)
    pain: list[str] = Field(default_factory=list, max_length=3)


class VideoGroup(BaseModel):
    title: str
    why: str
    videos: list[VideoOut]


class ExerciseOut(BaseModel):
    rehab: list[VideoGroup]
    routine: list[VideoGroup]
    routine_topic: str | None
    weekly: list[VideoGroup]
    week: str
    guide: list[VideoGroup]


class StandardItem(BaseModel):
    item: str
    unit: str
    direction: Literal["higher", "lower"]
    # 등급 → 기준값. 3등급 기준이 없는 항목도 있다.
    grades: dict[int, float]
    measure_url: str | None


class StandardsOut(BaseModel):
    stage: str
    age_min: int
    age_max: int
    sex: Sex
    items: list[StandardItem]
    collected_on: date | None


class RecordIn(BaseModel):
    age: int = Field(ge=11, le=110)
    sex: Sex
    item: _line(40)
    value: float = Field(allow_inf_nan=False)
    region: str = Field("", max_length=20)


class Standing(BaseModel):
    top_percent: int | None
    people: int


class RecordOut(BaseModel):
    grade: int | None
    next_grade: int | None
    next_value: float | None
    # 추천에 쓰는 단계
    level: Literal["입문", "중급", "상급"]
    nation: Standing
    region: Standing


# ── 사용자가 남기는 것 ──

ACCESS_TAGS = ("휠체어 진입 가능", "경사로 있음", "엘리베이터 있음", "장애인 화장실 있음")


class ReviewOut(BaseModel):
    id: uuid.UUID
    rating: int
    text: str
    tags: list[str]
    photo_alt: str | None
    mine: bool
    reported: bool
    created_at: datetime


class TagCount(BaseModel):
    tag: str
    count: int


class ReviewsOut(BaseModel):
    average: float | None
    count: int
    tags: list[TagCount]
    items: list[ReviewOut]


class InquiryIn(BaseModel):
    facility_id: _line(12)
    course_name: str = Field("", max_length=200)
    phone: Annotated[str, StringConstraints(max_length=20), AfterValidator(_phone)]
    message: str = Field("", max_length=300)
    agreed: Literal[True]


class InquiryOut(BaseModel):
    """전화번호는 남긴 사람에게도 다시 보여주지 않는다."""

    id: uuid.UUID
    facility_id: str
    facility: str
    course_name: str
    message: str
    created_at: datetime
    expires_on: date


class MeetupIn(BaseModel):
    region: _line(20)
    sport: Sport
    title: _line(60)
    message: str = Field("", max_length=500)
    nickname: _line(20)
    capacity: int | None = Field(None, ge=2, le=999)


class MeetupEdit(BaseModel):
    title: _line(60)
    message: str = Field("", max_length=500)


class MeetupOut(BaseModel):
    id: uuid.UUID
    region: str
    sport: str
    title: str
    message: str
    nickname: str
    capacity: int | None
    members: int
    comments: int
    mine: bool
    joined: bool
    created_at: datetime


class CommentIn(BaseModel):
    nickname: _line(20)
    message: _line(300)


class CommentOut(BaseModel):
    id: int
    nickname: str
    message: str
    mine: bool
    created_at: datetime


# ── 데이터 현황 ──


class SourceOut(Out):
    key: str
    title: str
    provider: str
    collected_on: date
    raw_rows: int
    loaded_rows: int


class CheckOut(BaseModel):
    name: str
    value: float
    op: str
    limit: float
    block: bool
    ok: bool


class LlmUsage(BaseModel):
    enabled: bool
    calls_7d: int
    failed_7d: int
    cost_today_usd: float
    budget_usd: float


class DataOut(BaseModel):
    sources: list[SourceOut]
    loaded_at: datetime | None
    checks: list[CheckOut]
    llm: LlmUsage
