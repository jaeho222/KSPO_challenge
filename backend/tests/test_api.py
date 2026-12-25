import io
import logging
import threading
from datetime import date

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import select, text, update

from app.cleanup import purge
from app.clock import today
from app.identity import COOKIE
from app.main import app
from app.models import Facility, Inquiry, MeetupMember, Participant, Review

MEETUP = {"region": "서울 노원구", "sport": "수영", "title": "같이 수영해요", "nickname": "물개", "capacity": 3}


@pytest.fixture
def fid(loaded):
    return loaded.scalar(select(Facility.id).where(Facility.name == "노원수영장"))


def ip(n: int) -> dict[str, str]:
    return {"x-client-ip": f"10.0.0.{n}"}


def test_board_lists_classes_not_opening_hours(loaded, client):
    monday = client.get("/api/board", params={"region": "서울 노원구", "day": 0}).json()
    assert [c["name"] for c in monday["classes"]] == ["성인 오전 수영", "어린이 수영"]
    assert monday["counts"] == [2, 1, 2, 1, 2, 0, 0]
    assert monday["collected_on"] == "2026-09-22"


def test_search_mixes_region_sport_and_name(loaded, client):
    hit = lambda q: {i["name"] for i in client.get("/api/search", params={"q": q}).json()["items"]}  # noqa: E731
    assert hit("노원구 태권도") == {"상계태권도"}
    assert hit("북구") == {"북구체육관", "북구요가"}
    assert hit("노원수영장") == {"노원수영장"}
    assert hit("%") == set()


def test_facility_detail(client, fid):
    f = client.get(f"/api/facilities/{fid}").json()
    assert f["disability"] and {c["kind"] for c in f["courses"]} == {"general", "disability"}
    assert "대표자이름" not in str(f) and "1111-2222" not in str(f)


def test_identity_is_a_server_cookie(client, other, loaded, session):
    res = client.post("/api/meetups", json=MEETUP | {"participantId": "someone-else"})
    cookie = res.headers["set-cookie"]
    assert cookie.startswith(COOKIE) and "HttpOnly" in cookie and "SameSite=lax" in cookie
    token = client.cookies[COOKIE]
    assert session.scalar(select(Participant.token_hash)) != token
    mid = res.json()["id"]
    edit = {"title": "바꿈", "message": ""}
    assert other.patch(f"/api/meetups/{mid}", json=edit).status_code == 403
    assert other.delete(f"/api/meetups/{mid}").status_code == 403
    assert client.patch(f"/api/meetups/{mid}", json=edit).json()["title"] == "바꿈"
    # 꾸며 낸 쿠키는 새 사람으로 본다
    forged = TestClient(app, cookies={COOKIE: "forged"})
    assert forged.get(f"/api/meetups/{mid}").json()["mine"] is False


def test_capacity_holds_under_concurrent_joins(client, loaded, session):
    mid = client.post("/api/meetups", json=MEETUP).json()["id"]
    codes, gate = [], threading.Barrier(12)

    def join():
        with_own_cookie = TestClient(app)
        gate.wait()
        codes.append(with_own_cookie.post(f"/api/meetups/{mid}/join").status_code)

    threads = [threading.Thread(target=join) for _ in range(12)]
    [t.start() for t in threads]
    [t.join() for t in threads]
    # 만든 사람이 한 자리, 남은 두 자리
    assert sorted(codes) == [200] * 2 + [409] * 10
    assert len(session.scalars(select(MeetupMember.participant_id)).all()) == 3


def test_meetup_join_twice_leave_and_comments(client, other, loaded):
    mid = client.post("/api/meetups", json=MEETUP).json()["id"]
    other.post(f"/api/meetups/{mid}/join")
    assert other.post(f"/api/meetups/{mid}/join").json()["members"] == 2
    assert other.delete(f"/api/meetups/{mid}/join").json()["members"] == 1
    assert client.delete(f"/api/meetups/{mid}/join").status_code == 409
    cid = other.post(f"/api/meetups/{mid}/comments", json={"nickname": "오리", "message": "저요"}).json()["id"]
    assert client.delete(f"/api/comments/{cid}").status_code == 403
    assert client.get(f"/api/meetups/{mid}/comments").json()[0]["mine"] is False
    assert other.delete(f"/api/comments/{cid}").status_code == 204


def test_daily_post_limit(client, loaded, settings):
    settings.posts_per_day = 1
    assert client.post("/api/meetups", json=MEETUP).status_code == 201
    assert client.post("/api/meetups", json=MEETUP).status_code == 429


def test_phone_never_leaves_the_table(client, other, fid, session, caplog):
    caplog.set_level(logging.DEBUG)
    body = {"facility_id": fid, "phone": "010-9876-5432", "message": "초급반 있나요", "agreed": True}
    made = client.post("/api/inquiries", json=body)
    assert made.status_code == 201
    mine = client.get("/api/inquiries")
    # 틀린 입력을 되돌려주는 오류 응답에도 번호가 없어야 한다
    refused = client.post("/api/inquiries", json=body | {"agreed": False})
    wrong = client.post("/api/inquiries", json=body | {"phone": "98765432"})
    assert refused.status_code == wrong.status_code == 422
    everything = made.text + mine.text + refused.text + wrong.text + caplog.text
    assert "9876" not in everything and "98765432" not in everything
    assert session.scalar(select(Inquiry.phone)) == "01098765432"
    assert other.get("/api/inquiries").json() == []
    assert other.delete(f"/api/inquiries/{made.json()['id']}").status_code == 404
    assert client.delete(f"/api/inquiries/{made.json()['id']}").status_code == 204


def test_database_errors_hide_values(session):
    with pytest.raises(Exception) as error:
        session.execute(text("SELECT CAST(:phone AS uuid)"), {"phone": "01098765432"})
    assert "[SQL parameters hidden" in str(error.value)


def test_inquiries_are_deleted_after_thirty_days(client, fid, session):
    body = {"facility_id": fid, "phone": "01098765432", "agreed": True}
    made = client.post("/api/inquiries", json=body).json()
    assert (date.fromisoformat(made["expires_on"]) - today()).days == 30
    assert purge()["inquiries"] == 0
    session.execute(update(Inquiry).values(expires_on=today()))
    session.commit()
    assert purge()["inquiries"] == 1


def photo_with_gps() -> bytes:
    exif = Image.Exif()
    exif.get_ifd(0x8825)[1] = "N"
    exif[0x010F] = "PhoneMaker"
    out = io.BytesIO()
    Image.new("RGB", (2000, 1000), "orange").save(out, "JPEG", exif=exif)
    return out.getvalue()


def test_review_photo_needs_description_and_loses_location(client, fid):
    url = f"/api/facilities/{fid}/reviews"
    files = {"photo": ("a.jpg", photo_with_gps(), "image/jpeg")}
    data = {"rating": 4, "text": "깨끗해요", "tags": ["경사로 있음"]}
    assert client.post(url, data=data, files=files).status_code == 422
    rid = client.post(url, data=data | {"photo_alt": "입구 경사로"}, files=files).json()["id"]
    saved = Image.open(io.BytesIO(client.get(f"/api/reviews/{rid}/photo").content))
    assert max(saved.size) == 1280 and not saved.getexif()
    got = client.get(url).json()
    assert got["average"] == 4 and got["tags"] == [{"tag": "경사로 있음", "count": 1}] and got["items"][0]["mine"]
    assert client.post(url, data=data).status_code == 409
    bad = {"photo": ("a.jpg", b"<svg/>", "image/jpeg")}
    assert TestClient(app).post(url, data=data | {"photo_alt": "x"}, files=bad).status_code == 422


def test_reports_hide_only_from_different_places(client, fid, session):
    rid = client.post(f"/api/facilities/{fid}/reviews", data={"rating": 1, "text": "광고"}).json()["id"]
    hidden = lambda: session.scalar(select(Review.hidden).execution_options(populate_existing=True))  # noqa: E731
    for _ in range(4):  # 쿠키만 바꿔 여러 번
        TestClient(app).post(f"/api/reviews/{rid}/report", headers=ip(1))
    session.rollback()
    assert hidden() is False
    for n in (2, 3):
        TestClient(app).post(f"/api/reviews/{rid}/report", headers=ip(n))
    session.rollback()
    assert hidden() is True
    assert client.get(f"/api/facilities/{fid}/reviews").json()["count"] == 0


def test_write_limit_per_place(client, loaded, settings):
    settings.writes_per_hour = 2
    codes = [TestClient(app).post("/api/meetups", json=MEETUP, headers=ip(9)).status_code for _ in range(3)]
    assert codes == [201, 201, 429]


def test_grades_use_server_standards(client, loaded):
    items = client.get("/api/fitness/standards", params={"age": 62, "sex": "여성"}).json()["items"]
    assert {i["item"]: i["direction"] for i in items} == {"상대악력": "higher", "10미터 왕복 달리기": "lower"}
    send = lambda c, v, item="상대악력": c.post(
        "/api/fitness/records", json={"age": 62, "sex": "여성", "item": item, "value": v, "region": "서울 노원구"}
    )  # noqa: E731
    first = send(client, 39.0).json()
    assert first["grade"] == 2 and first["next_grade"] == 1 and first["next_value"] == 41.9 and first["level"] == "중급"
    assert send(client, 14.0, "10미터 왕복 달리기").json()["grade"] == 1
    assert send(client, 9999).status_code == 422
    # 세 명이 모이기 전에는 순위를 보여주지 않는다. 다시 재도 한 사람이다.
    assert send(client, 40.0).json()["nation"] == {"top_percent": None, "people": 1}
    send(TestClient(app), 30.0)
    assert send(TestClient(app), 45.0).json()["nation"] == {"top_percent": 33, "people": 3}
