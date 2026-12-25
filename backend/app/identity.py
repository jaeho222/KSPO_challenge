"""로그인 없이 작성자를 확인한다. 서버가 만든 무작위 값을 httpOnly 쿠키로 주고 DB에는 해시만 둔다."""

import hashlib
import secrets
from datetime import timedelta

from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.db import get_session
from app.models import Participant, WriteEvent

COOKIE = "kc_pid"
YEAR = 60 * 60 * 24 * 365


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def client_hash(request: Request, settings: Settings = Depends(get_settings)) -> str:
    """API는 웹 서버 뒤에만 두므로 전달 헤더를 믿는다. IP는 저장하지 않고 해시만 남긴다."""
    ip = request.headers.get("x-client-ip") or (request.client.host if request.client else "unknown")
    return hashlib.sha256(f"{settings.client_hash_salt}:{ip}".encode()).hexdigest()


def reader(request: Request, session: Session = Depends(get_session)) -> int | None:
    """읽기 요청: 쿠키가 있으면 누구인지 알고, 없으면 새로 만들지 않는다."""
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    return session.scalar(select(Participant.id).where(Participant.token_hash == _hash(token)))


def writer(
    response: Response,
    me: int | None = Depends(reader),
    who: str = Depends(client_hash),
    session: Session = Depends(get_session),
    settings: Settings = Depends(get_settings),
) -> int:
    """쓰기 요청: 횟수를 확인하고, 처음이면 쿠키를 발급한다."""
    recent = session.scalar(
        select(func.count()).where(
            WriteEvent.client_hash == who, WriteEvent.created_at > func.now() - timedelta(hours=1)
        )
    )
    if recent >= settings.writes_per_hour:
        raise HTTPException(429, "짧은 시간에 너무 많이 보냈어요. 한 시간 뒤에 다시 해주세요.")
    session.add(WriteEvent(client_hash=who))
    if me is None:
        token = secrets.token_urlsafe(32)
        person = Participant(token_hash=_hash(token))
        session.add(person)
        session.flush()
        me = person.id
        response.set_cookie(
            COOKIE, token, max_age=YEAR, httponly=True, samesite="lax", secure=settings.cookie_secure, path="/"
        )
    session.commit()
    return me
