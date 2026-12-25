import json

import pytest

from app import llm
from app.conditions import Conditions
from app.interpret import RegionIndex, interpret
from app.models import Interpretation, LlmCall
from app.recommend import recommend

REGIONS = RegionIndex.build(
    [("서울 중구", "서울", "중구", []), ("부산 중구", "부산", "중구", []), ("경북 고령군", "경북", "고령군", []),
     ("서울 노원구", "서울", "노원구", ["상계동"]), ("부산 수영구", "부산", "수영구", [])]
)  # fmt: skip


def names(result) -> set[str]:
    return {c.name for m in result.matches for c in m.courses}


def test_words_that_look_like_places_are_not_places():
    assert interpret("고령자가 할 운동", REGIONS).conditions.region is None
    assert interpret("수영 배우고 싶어요", REGIONS).conditions.region is None
    assert interpret("수영구에서 요가", REGIONS).conditions.region == "부산 수영구"


def test_same_name_regions_are_asked_not_guessed():
    got = interpret("중구에서 탁구", REGIONS)
    assert got.conditions.region is None and got.region_candidates == ["부산 중구", "서울 중구"]


def test_refusals_are_not_read_backwards():
    c = interpret("수영장 말고 토일은 쉬고 싶어요", REGIONS).conditions
    assert c.sports == [] and c.exclude_sports == ["수영"] and c.days == [0, 1, 2, 3, 4]


def test_pain_brings_care_notice():
    kinds = [n.kind for n in interpret("무릎이 아파요", REGIONS).notices]
    assert kinds == ["care"]
    assert "119" in interpret("운동하면 가슴이 아파요", REGIONS).notices[0].text


def test_hard_conditions_filter(loaded):
    base = dict(region="서울 노원구")
    assert names(recommend(loaded, Conditions(**base, age="60대", times=["오전"]))) == {
        "성인 오전 수영",
        "어르신 아쿠아",
    }
    assert names(recommend(loaded, Conditions(**base, age="어린이"))) == {"어린이 수영", "태권도"}
    assert names(recommend(loaded, Conditions(**base, exclude_sports=["태권도"], max_price=70000, days=[1]))) == {
        "어르신 아쿠아"
    }


def test_senior_course_and_low_impact_come_first(loaded):
    got = recommend(loaded, Conditions(region="서울 노원구", age="70대 이상", pain=["무릎"]))
    assert got.matches[0].courses[0].name == "어르신 아쿠아"
    taekwondo = next(m for m in got.matches if m.facility.sport == "태권도")
    assert got.matches.index(taekwondo) == len(got.matches) - 1 and "무릎" in taekwondo.cautions[0]


def test_accessible_search_uses_disability_courses(loaded):
    got = recommend(loaded, Conditions(region="서울 노원구", accessible=True))
    assert names(got) == {"장애인 수영"}
    # 강좌가 없는 등록 시설도 보여주되 물어보라고 알린다
    assert any("물어보세요" in m.cautions[0] for m in got.matches if not m.courses)


def test_no_match_never_relaxes_silently(loaded):
    got = recommend(loaded, Conditions(region="서울 노원구", sports=["수영"], times=["저녁"]))
    assert got.matches == [] and got.relax == {"times": 1, "sports": 1}


def test_ai_reply_is_kept_only_when_grounded():
    text = "계단에서 무릎이 찌릿해요 노원구"
    raw = json.dumps(
        {
            "conditions": {
                "pain": ["무릎"],
                "age": "60대",
                "region": "서울 없는구",
                "level": "최고",
                "prescription": "약",
            },
            "evidence": [
                {"field": "pain", "phrase": "무릎이 찌릿"},
                {"field": "age", "phrase": "예순"},
                {"field": "region", "phrase": "노원구"},
                {"field": "level", "phrase": "찌릿"},
            ],
        }
    )
    got = llm.validate(raw, text, REGIONS)
    # 문장에 없는 근거(나이), 없는 지역, 스키마 밖 값은 모두 버린다
    assert got.conditions == Conditions(pain=["무릎"])
    assert any(n.kind == "care" for n in got.notices)


def fake_client(text: str, stop: str = "end_turn"):
    class Message:
        content = [type("B", (), {"type": "text", "text": text})()]
        usage = type("U", (), {"input_tokens": 1000, "output_tokens": 100})()
        stop_reason = stop

    class Client:
        sent: list = []

        class messages:
            @staticmethod
            def create(**kwargs):
                Client.sent.append(kwargs)
                return Message

    return Client


@pytest.fixture
def with_key(settings, monkeypatch):
    settings.anthropic_api_key = "test"
    monkeypatch.setattr(llm, "get_settings", lambda: settings)
    return settings


def test_ai_follow_up_runs_after_rule_answer(loaded, client, with_key, monkeypatch, session):
    reply = '{"conditions": {"pain": ["무릎"]}, "evidence": [{"field": "pain", "phrase": "무릎이 찌릿"}]}'
    fake = fake_client(reply)
    monkeypatch.setattr(llm, "get_client", lambda: fake)
    body = client.post("/api/interpret", json={"text": "무릎이 찌릿 010-1234-5678 노원구"}).json()
    assert body["result"]["conditions"]["region"] == "서울 노원구"
    done = client.get(f"/api/interpret/{body['follow_up']}").json()
    assert done["status"] == "done" and done["result"]["conditions"]["pain"] == ["무릎"]
    assert done["result"]["conditions"]["region"] == "서울 노원구"
    # 전화번호는 보내지 않고, 쓴 문장은 저장하지 않는다
    assert "1234-5678" not in str(fake.sent)
    assert "찌릿 010" not in str(session.query(Interpretation).one().result)
    assert float(session.query(LlmCall).one().cost_usd) > 0


def test_truncated_reply_fails_and_rules_stay(loaded, client, with_key, monkeypatch, session):
    monkeypatch.setattr(llm, "get_client", lambda: fake_client("{", "max_tokens"))
    body = client.post("/api/interpret", json={"text": "노원구 수영"}).json()
    assert client.get(f"/api/interpret/{body['follow_up']}").json() == {"status": "failed", "result": None}
    assert session.query(LlmCall).one().error == "TruncatedResponse"


def test_budget_stops_ai_but_not_search(loaded, client, with_key):
    with_key.daily_budget_usd = 0
    body = client.post("/api/interpret", json={"text": "노원구 수영"}).json()
    assert body["follow_up"] is None and body["result"]["conditions"]["sports"] == ["수영"]
