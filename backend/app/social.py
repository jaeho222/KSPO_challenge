"""후기, 문의 메모, 모임. 작성자 확인은 서버가 준 쿠키로만 하고 요청 본문의 식별자는 받지 않는다."""

import io
import uuid
from collections import Counter
from datetime import timedelta

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app import schemas
from app.clock import today
from app.config import Settings, get_settings
from app.db import get_session
from app.identity import client_hash, reader, writer
from app.models import Facility, Inquiry, Meetup, MeetupComment, MeetupMember, Region, Review, ReviewReport

router = APIRouter()
MAX_PHOTO = 5 * 1024 * 1024
HIDE_AFTER = 3
Image.MAX_IMAGE_PIXELS = 50_000_000


# ── 후기 ──


def _photo(upload: UploadFile) -> bytes:
    """다시 인코딩해 저장한다. 휴대전화 사진에 든 촬영 위치(EXIF)가 이때 사라진다."""
    raw = upload.file.read(MAX_PHOTO + 1)
    if len(raw) > MAX_PHOTO:
        raise HTTPException(413, "사진이 5MB보다 커요. 더 작은 사진을 골라 주세요.")
    try:
        with Image.open(io.BytesIO(raw), formats=["JPEG", "PNG", "WEBP"]) as image:
            image = ImageOps.exif_transpose(image).convert("RGB")
            image.thumbnail((1280, 1280))
            out = io.BytesIO()
            image.save(out, "JPEG", quality=80)
            return out.getvalue()
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as error:
        raise HTTPException(422, "사진을 열 수 없어요. JPG, PNG, WebP 파일을 골라 주세요.") from error


@router.get("/api/facilities/{fid}/reviews")
def list_reviews(
    fid: str, me: int | None = Depends(reader), session: Session = Depends(get_session)
) -> schemas.ReviewsOut:
    rows = session.execute(
        select(Review.id, Review.rating, Review.text, Review.tags, Review.photo.isnot(None), Review.photo_alt,
               Review.participant_id, Review.created_at)
        .where(Review.facility_id == fid, Review.hidden.is_(False))
        .order_by(Review.created_at.desc())
    ).all()  # fmt: skip
    reported = (
        set(session.scalars(select(ReviewReport.review_id).where(ReviewReport.participant_id == me))) if me else set()
    )
    tags = Counter(t for r in rows for t in r.tags)
    return schemas.ReviewsOut(
        average=sum(r.rating for r in rows) / len(rows) if rows else None,
        count=len(rows),
        tags=[schemas.TagCount(tag=t, count=n) for t, n in tags.most_common()],
        items=[
            schemas.ReviewOut(
                id=r.id,
                rating=r.rating,
                text=r.text,
                tags=r.tags,
                photo_alt=r.photo_alt if r[4] else None,
                mine=r.participant_id == me,
                reported=r.id in reported,
                created_at=r.created_at,
            )
            for r in rows
        ],
    )


@router.post("/api/facilities/{fid}/reviews", status_code=201)
def add_review(
    fid: str,
    rating: int = Form(ge=1, le=5),
    text: str = Form("", max_length=1000),
    tags: list[str] = Form(default=[]),
    photo: UploadFile | None = File(None),
    photo_alt: str = Form("", max_length=100),
    me: int = Depends(writer),
    session: Session = Depends(get_session),
) -> dict[str, uuid.UUID]:
    if not session.get(Facility, fid):
        raise HTTPException(404, "시설을 찾을 수 없어요.")
    if any(t not in schemas.ACCESS_TAGS for t in tags):
        raise HTTPException(422, "고를 수 없는 접근성 항목이에요.")
    image = _photo(photo) if photo and photo.filename else None
    if image and not photo_alt.strip():
        raise HTTPException(422, "화면을 볼 수 없는 분을 위해 사진에 무엇이 있는지 적어 주세요.")
    review = Review(
        facility_id=fid,
        participant_id=me,
        rating=rating,
        text=text.strip(),
        tags=sorted(set(tags)),
        photo=image,
        photo_alt=photo_alt.strip(),
    )
    session.add(review)
    try:
        session.commit()
    except IntegrityError as error:
        raise HTTPException(409, "이 시설에는 이미 후기를 남겼어요. 고치려면 지우고 다시 써 주세요.") from error
    return {"id": review.id}


@router.get("/api/reviews/{rid}/photo")
def review_photo(rid: uuid.UUID, session: Session = Depends(get_session)) -> Response:
    photo = session.scalar(select(Review.photo).where(Review.id == rid, Review.hidden.is_(False)))
    if photo is None:
        raise HTTPException(404, "사진이 없어요.")
    return Response(photo, media_type="image/jpeg", headers={"x-content-type-options": "nosniff"})


@router.delete("/api/reviews/{rid}", status_code=204)
def delete_review(rid: uuid.UUID, me: int = Depends(writer), session: Session = Depends(get_session)) -> None:
    review = session.get(Review, rid)
    if review is None or review.participant_id != me:
        raise HTTPException(403, "내가 쓴 후기만 지울 수 있어요.")
    session.delete(review)
    session.commit()


@router.post("/api/reviews/{rid}/report", status_code=204)
def report_review(
    rid: uuid.UUID,
    me: int = Depends(writer),
    who: str = Depends(client_hash),
    session: Session = Depends(get_session),
) -> None:
    review = session.scalar(select(Review).where(Review.id == rid).with_for_update())
    if review is None:
        raise HTTPException(404, "후기를 찾을 수 없어요.")
    session.execute(
        insert(ReviewReport).values(review_id=rid, participant_id=me, client_hash=who).on_conflict_do_nothing()
    )
    # 쿠키를 지우며 혼자 여러 번 신고하는 것을 막으려고 접속 위치가 다른 신고만 센다.
    people = session.scalar(
        select(func.count(ReviewReport.client_hash.distinct())).where(ReviewReport.review_id == rid)
    )
    if people >= HIDE_AFTER:
        review.hidden = True
    session.commit()


# ── 문의 메모 ──


@router.post("/api/inquiries", status_code=201)
def add_inquiry(
    body: schemas.InquiryIn,
    me: int = Depends(writer),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> schemas.InquiryOut:
    facility = session.get(Facility, body.facility_id)
    if facility is None:
        raise HTTPException(404, "시설을 찾을 수 없어요.")
    row = Inquiry(
        facility_id=facility.id,
        participant_id=me,
        course_name=body.course_name.strip(),
        phone=body.phone,
        message=body.message.strip(),
        expires_on=today() + timedelta(days=settings.inquiry_retention_days),
    )
    session.add(row)
    session.commit()
    return _inquiry(row, facility.name)


def _inquiry(row: Inquiry, facility: str) -> schemas.InquiryOut:
    return schemas.InquiryOut(
        id=row.id,
        facility_id=row.facility_id,
        facility=facility,
        course_name=row.course_name,
        message=row.message,
        created_at=row.created_at,
        expires_on=row.expires_on,
    )


@router.get("/api/inquiries")
def my_inquiries(me: int | None = Depends(reader), session: Session = Depends(get_session)) -> list[schemas.InquiryOut]:
    if me is None:
        return []
    rows = session.execute(
        select(Inquiry, Facility.name)
        .join(Facility, Facility.id == Inquiry.facility_id)
        .where(Inquiry.participant_id == me, Inquiry.expires_on > today())
        .order_by(Inquiry.created_at.desc())
    )
    return [_inquiry(row, name) for row, name in rows]


@router.delete("/api/inquiries/{iid}", status_code=204)
def delete_inquiry(iid: uuid.UUID, me: int = Depends(writer), session: Session = Depends(get_session)) -> None:
    row = session.get(Inquiry, iid)
    if row is None or row.participant_id != me:
        raise HTTPException(404, "문의 메모를 찾을 수 없어요.")
    session.delete(row)
    session.commit()


# ── 모임 ──


def _meetups(session: Session, me: int | None, *where) -> list[schemas.MeetupOut]:
    members = select(func.count()).where(MeetupMember.meetup_id == Meetup.id).scalar_subquery()
    comments = select(func.count()).where(MeetupComment.meetup_id == Meetup.id).scalar_subquery()
    joined = (
        select(MeetupMember.meetup_id)
        .where(MeetupMember.meetup_id == Meetup.id, MeetupMember.participant_id == me)
        .exists()
    )
    rows = session.execute(
        select(Meetup, members, comments, joined).where(*where).order_by(Meetup.created_at.desc()).limit(50)
    )
    return [
        schemas.MeetupOut(
            id=m.id, region=m.region, sport=m.sport, title=m.title, message=m.message, nickname=m.nickname,
            capacity=m.capacity, members=n, comments=k, mine=m.participant_id == me, joined=j, created_at=m.created_at,
        )
        for m, n, k, j in rows
    ]  # fmt: skip


@router.get("/api/meetups")
def list_meetups(
    region: str | None = Query(None, max_length=20),
    me: int | None = Depends(reader),
    session: Session = Depends(get_session),
) -> list[schemas.MeetupOut]:
    return _meetups(session, me, *([Meetup.region == region] if region else []))


@router.get("/api/meetups/{mid}")
def get_meetup(
    mid: uuid.UUID, me: int | None = Depends(reader), session: Session = Depends(get_session)
) -> schemas.MeetupOut:
    if found := _meetups(session, me, Meetup.id == mid):
        return found[0]
    raise HTTPException(404, "모임을 찾을 수 없어요.")


@router.post("/api/meetups", status_code=201)
def add_meetup(
    body: schemas.MeetupIn,
    me: int = Depends(writer),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> schemas.MeetupOut:
    if not session.get(Region, body.region):
        raise HTTPException(422, "지역을 목록에서 골라 주세요.")
    today = session.scalar(
        select(func.count()).where(Meetup.participant_id == me, Meetup.created_at > func.now() - timedelta(days=1))
    )
    if today >= settings.posts_per_day:
        raise HTTPException(
            429, f"모임은 하루에 {settings.posts_per_day}개까지 만들 수 있어요. 내일 다시 만들어 주세요."
        )
    row = Meetup(participant_id=me, **body.model_dump())
    session.add(row)
    session.flush()
    # 만든 사람도 정원에 든다.
    session.add(MeetupMember(meetup_id=row.id, participant_id=me))
    session.commit()
    return _meetups(session, me, Meetup.id == row.id)[0]


def _mine(session: Session, mid: uuid.UUID, me: int) -> Meetup:
    row = session.get(Meetup, mid)
    if row is None:
        raise HTTPException(404, "모임을 찾을 수 없어요.")
    if row.participant_id != me:
        raise HTTPException(403, "내가 만든 모임만 고치거나 지울 수 있어요.")
    return row


@router.patch("/api/meetups/{mid}")
def edit_meetup(
    mid: uuid.UUID, body: schemas.MeetupEdit, me: int = Depends(writer), session: Session = Depends(get_session)
) -> schemas.MeetupOut:
    row = _mine(session, mid, me)
    row.title, row.message = body.title, body.message.strip()
    session.commit()
    return _meetups(session, me, Meetup.id == mid)[0]


@router.delete("/api/meetups/{mid}", status_code=204)
def delete_meetup(mid: uuid.UUID, me: int = Depends(writer), session: Session = Depends(get_session)) -> None:
    session.delete(_mine(session, mid, me))
    session.commit()


@router.post("/api/meetups/{mid}/join")
def join_meetup(
    mid: uuid.UUID, me: int = Depends(writer), session: Session = Depends(get_session)
) -> schemas.MeetupOut:
    """모임 행을 잠근 채로 세고 넣는다. 마지막 한 자리에 동시에 신청해도 한 사람만 들어간다."""
    row = session.scalar(select(Meetup).where(Meetup.id == mid).with_for_update())
    if row is None:
        raise HTTPException(404, "모임을 찾을 수 없어요.")
    if not session.get(MeetupMember, (mid, me)):
        n = session.scalar(select(func.count()).where(MeetupMember.meetup_id == mid))
        if row.capacity and n >= row.capacity:
            raise HTTPException(409, "방금 정원이 찼어요.")
        session.add(MeetupMember(meetup_id=mid, participant_id=me))
    session.commit()
    return _meetups(session, me, Meetup.id == mid)[0]


@router.delete("/api/meetups/{mid}/join")
def leave_meetup(
    mid: uuid.UUID, me: int = Depends(writer), session: Session = Depends(get_session)
) -> schemas.MeetupOut:
    row = session.get(Meetup, mid)
    if row is None:
        raise HTTPException(404, "모임을 찾을 수 없어요.")
    if row.participant_id == me:
        raise HTTPException(409, "모임을 만든 사람은 빠질 수 없어요. 그만두려면 모임을 지워 주세요.")
    if member := session.get(MeetupMember, (mid, me)):
        session.delete(member)
        session.commit()
    return _meetups(session, me, Meetup.id == mid)[0]


@router.get("/api/meetups/{mid}/comments")
def list_comments(
    mid: uuid.UUID, me: int | None = Depends(reader), session: Session = Depends(get_session)
) -> list[schemas.CommentOut]:
    rows = session.scalars(select(MeetupComment).where(MeetupComment.meetup_id == mid).order_by(MeetupComment.id))
    return [_comment(c, me) for c in rows]


def _comment(c: MeetupComment, me: int | None) -> schemas.CommentOut:
    return schemas.CommentOut(
        id=c.id, nickname=c.nickname, message=c.message, mine=c.participant_id == me, created_at=c.created_at
    )


@router.post("/api/meetups/{mid}/comments", status_code=201)
def add_comment(
    mid: uuid.UUID, body: schemas.CommentIn, me: int = Depends(writer), session: Session = Depends(get_session)
) -> schemas.CommentOut:
    if not session.get(Meetup, mid):
        raise HTTPException(404, "모임을 찾을 수 없어요.")
    row = MeetupComment(meetup_id=mid, participant_id=me, **body.model_dump())
    session.add(row)
    session.commit()
    return _comment(row, me)


@router.delete("/api/comments/{cid}", status_code=204)
def delete_comment(cid: int, me: int = Depends(writer), session: Session = Depends(get_session)) -> None:
    row = session.get(MeetupComment, cid)
    if row is None or row.participant_id != me:
        raise HTTPException(403, "내가 쓴 댓글만 지울 수 있어요.")
    session.delete(row)
    session.commit()
