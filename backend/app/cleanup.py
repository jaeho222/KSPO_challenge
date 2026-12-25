"""보관 기한이 지난 것을 지운다. API가 켜질 때와 한 시간마다 돈다. 직접 실행: python -m app.cleanup"""

import asyncio
import logging
from datetime import timedelta

from sqlalchemy import delete, func

from app.clock import today
from app.db import SessionLocal
from app.models import Inquiry, Interpretation, WriteEvent

log = logging.getLogger("kimcoach.cleanup")


def purge() -> dict[str, int]:
    day_ago = func.now() - timedelta(days=1)
    with SessionLocal() as s:
        counts = {
            "inquiries": s.execute(delete(Inquiry).where(Inquiry.expires_on <= today())).rowcount,
            "write_events": s.execute(delete(WriteEvent).where(WriteEvent.created_at < day_ago)).rowcount,
            "interpretations": s.execute(delete(Interpretation).where(Interpretation.created_at < day_ago)).rowcount,
        }
        s.commit()
    return counts


async def purge_every_hour() -> None:
    while True:
        try:
            log.info("보관 기한 정리: %s", await asyncio.to_thread(purge))
        except Exception as error:
            log.error("보관 기한 정리 실패: %s", type(error).__name__)
        await asyncio.sleep(3600)


if __name__ == "__main__":
    print(purge())
