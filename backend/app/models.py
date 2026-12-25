import uuid
from datetime import date, datetime, time

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Identity,
    Index,
    Numeric,
    SmallInteger,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, TIMESTAMP
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column

CASCADE = "CASCADE"


class Base(DeclarativeBase):
    type_annotation_map = {datetime: TIMESTAMP(timezone=True), str: Text, list[str]: ARRAY(Text)}


# ── 공공데이터: ETL만 쓴다 ─────────────────────────────


class DataSource(Base):
    __tablename__ = "data_sources"

    key: Mapped[str] = mapped_column(primary_key=True)
    title: Mapped[str]
    provider: Mapped[str]
    collected_on: Mapped[date]
    raw_rows: Mapped[int]
    loaded_rows: Mapped[int]
    note: Mapped[str] = mapped_column(default="")
    sha256: Mapped[str]


class EtlRun(Base):
    __tablename__ = "etl_runs"

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    started_at: Mapped[datetime] = mapped_column(server_default=func.now())
    finished_at: Mapped[datetime | None]
    status: Mapped[str]
    fingerprint: Mapped[str]
    checks: Mapped[list] = mapped_column(JSONB, default=list)


class Region(Base):
    __tablename__ = "regions"

    name: Mapped[str] = mapped_column(primary_key=True)
    sido: Mapped[str] = mapped_column(index=True)
    sigungu: Mapped[str]
    # 데이터의 주소에서 뽑은 다른 이름: 분당구, 역삼동
    aliases: Mapped[list[str]]
    facility_count: Mapped[int]
    sport_count: Mapped[int]
    disability_count: Mapped[int]


class Facility(Base):
    __tablename__ = "facilities"
    __table_args__ = (Index("ix_facilities_region", "region", postgresql_where=text("active")),)

    id: Mapped[str] = mapped_column(primary_key=True)
    region: Mapped[str]
    sido: Mapped[str]
    name: Mapped[str]
    sport: Mapped[str]
    address: Mapped[str]
    address_detail: Mapped[str] = mapped_column(default="")
    phone: Mapped[str | None]
    # 스포츠강좌이용권 / 장애인스포츠강좌이용권 등록 여부
    voucher: Mapped[bool]
    disability: Mapped[bool]
    # 새 데이터에서 사라진 시설은 지우지 않고 내린다. 후기가 딸려 있을 수 있다.
    active: Mapped[bool] = mapped_column(default=True, server_default=text("true"))


class Course(Base):
    __tablename__ = "courses"
    __table_args__ = (CheckConstraint("kind IN ('general', 'disability')", name="courses_kind_check"),)

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    facility_id: Mapped[str] = mapped_column(ForeignKey("facilities.id", ondelete=CASCADE), index=True)
    kind: Mapped[str]
    name: Mapped[str]
    sport: Mapped[str]
    # 0=월 … 6=일
    days: Mapped[list[int]] = mapped_column(ARRAY(SmallInteger))
    start_time: Mapped[time | None]
    end_time: Mapped[time | None]
    # 끝나는 시각이 시작보다 늦을 때만 참. 거짓이면 시간 조건에 쓰지 않는다.
    time_ok: Mapped[bool]
    price: Mapped[int | None]
    description: Mapped[str] = mapped_column(default="")
    audience: Mapped[list[str]]
    level: Mapped[str | None]
    disability_types: Mapped[list[str]]


class Video(Base):
    __tablename__ = "videos"
    __table_args__ = (Index("ix_videos_kind", "kind", "topic"),)

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    # goal: 목적별 가이드, rehab: 통증 부위 표준운동, routine: 목표별 루틴, weekly: 주차별 표준운동, measure: 측정 방법
    kind: Mapped[str]
    topic: Mapped[str]
    step: Mapped[str] = mapped_column(default="")
    title: Mapped[str]
    description: Mapped[str]
    part: Mapped[str] = mapped_column(default="")
    audience: Mapped[str] = mapped_column(default="공통")
    place: Mapped[str] = mapped_column(default="")
    level: Mapped[str] = mapped_column(default="")
    tool: Mapped[str] = mapped_column(default="")
    url: Mapped[str]
    position: Mapped[int]


class FitnessStandard(Base):
    __tablename__ = "fitness_standards"
    __table_args__ = (UniqueConstraint("age_min", "sex", "item", "grade"),)

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    stage: Mapped[str]
    age_min: Mapped[int]
    age_max: Mapped[int]
    sex: Mapped[str]
    grade: Mapped[int] = mapped_column(SmallInteger)
    item: Mapped[str]
    unit: Mapped[str]
    value: Mapped[float]
    # higher: 클수록 좋은 항목, lower: 작을수록 좋은 항목
    direction: Mapped[str]


# ── 사용자가 남기는 것 ─────────────────────────────────


class Participant(Base):
    """로그인이 없는 서비스의 작성자 확인. 쿠키 원문은 저장하지 않고 해시만 남긴다."""

    __tablename__ = "participants"

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    token_hash: Mapped[str] = mapped_column(unique=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class WriteEvent(Base):
    """쓰기 횟수 제한용. IP는 해시만 남기고 하루 뒤 지운다."""

    __tablename__ = "write_events"
    __table_args__ = (Index("ix_write_events_client", "client_hash", "created_at"),)

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    client_hash: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (
        CheckConstraint("rating BETWEEN 1 AND 5", name="reviews_rating_check"),
        UniqueConstraint("facility_id", "participant_id"),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    facility_id: Mapped[str] = mapped_column(ForeignKey("facilities.id", ondelete=CASCADE))
    participant_id: Mapped[int] = mapped_column(ForeignKey("participants.id", ondelete=CASCADE))
    rating: Mapped[int]
    text: Mapped[str]
    tags: Mapped[list[str]]
    photo: Mapped[bytes | None]
    photo_alt: Mapped[str] = mapped_column(default="")
    hidden: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class ReviewReport(Base):
    __tablename__ = "review_reports"

    review_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("reviews.id", ondelete=CASCADE), primary_key=True)
    participant_id: Mapped[int] = mapped_column(ForeignKey("participants.id", ondelete=CASCADE), primary_key=True)
    client_hash: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class Inquiry(Base):
    """시설 문의 메모. 전화번호는 어떤 응답에도 싣지 않고 expires_on이 지나면 지운다."""

    __tablename__ = "inquiries"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    facility_id: Mapped[str] = mapped_column(ForeignKey("facilities.id", ondelete=CASCADE))
    participant_id: Mapped[int] = mapped_column(ForeignKey("participants.id", ondelete=CASCADE), index=True)
    course_name: Mapped[str] = mapped_column(default="")
    phone: Mapped[str]
    message: Mapped[str] = mapped_column(default="")
    expires_on: Mapped[date] = mapped_column(index=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class FitnessRecord(Base):
    """한 사람이 항목마다 최신 기록 하나만 갖는다. 다시 재면 덮어쓴다."""

    __tablename__ = "fitness_records"
    __table_args__ = (Index("ix_fitness_records_bracket", "item", "age_min", "sex"),)

    participant_id: Mapped[int] = mapped_column(ForeignKey("participants.id", ondelete=CASCADE), primary_key=True)
    item: Mapped[str] = mapped_column(primary_key=True)
    age_min: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    sex: Mapped[str] = mapped_column(primary_key=True)
    region: Mapped[str] = mapped_column(default="")
    value: Mapped[float]
    updated_at: Mapped[datetime] = mapped_column(server_default=func.now(), onupdate=func.now())


class Meetup(Base):
    __tablename__ = "meetups"
    __table_args__ = (CheckConstraint("capacity IS NULL OR capacity BETWEEN 2 AND 999", name="meetups_capacity_check"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    participant_id: Mapped[int] = mapped_column(ForeignKey("participants.id", ondelete=CASCADE), index=True)
    region: Mapped[str] = mapped_column(index=True)
    sport: Mapped[str]
    title: Mapped[str]
    message: Mapped[str]
    nickname: Mapped[str]
    capacity: Mapped[int | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class MeetupMember(Base):
    __tablename__ = "meetup_members"

    meetup_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("meetups.id", ondelete=CASCADE), primary_key=True)
    participant_id: Mapped[int] = mapped_column(ForeignKey("participants.id", ondelete=CASCADE), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class MeetupComment(Base):
    __tablename__ = "meetup_comments"

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    meetup_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("meetups.id", ondelete=CASCADE), index=True)
    participant_id: Mapped[int] = mapped_column(ForeignKey("participants.id", ondelete=CASCADE))
    nickname: Mapped[str]
    message: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


# ── LLM ───────────────────────────────────────────────


class Interpretation(Base):
    """AI 해석의 진행 상태와 결과. 사용자가 쓴 문장은 저장하지 않는다."""

    __tablename__ = "interpretations"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    status: Mapped[str]
    result: Mapped[dict | None] = mapped_column(JSONB(none_as_null=True))
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())


class LlmCall(Base):
    __tablename__ = "llm_calls"
    __table_args__ = (Index("ix_llm_calls_created", "created_at"),)

    id: Mapped[int] = mapped_column(Identity(), primary_key=True)
    stage: Mapped[str]
    model: Mapped[str]
    input_tokens: Mapped[int] = mapped_column(default=0)
    output_tokens: Mapped[int] = mapped_column(default=0)
    latency_ms: Mapped[int] = mapped_column(default=0)
    cost_usd: Mapped[float] = mapped_column(Numeric(12, 6), default=0)
    error: Mapped[str | None]
    created_at: Mapped[datetime] = mapped_column(server_default=func.now())
