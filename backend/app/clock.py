"""날짜와 요일은 모두 한국 시각으로 센다. 서버와 DB의 시간대가 달라도 하루가 어긋나지 않게 한다."""

from datetime import date, datetime
from zoneinfo import ZoneInfo

KST = ZoneInfo("Asia/Seoul")


def now() -> datetime:
    return datetime.now(KST)


def today() -> date:
    return now().date()
