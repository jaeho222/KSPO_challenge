"""규칙으로 문장을 조건으로 바꾼다. API 키가 없어도 돌고, 정확도는 evals/interpret.py가 잰다."""

import re
from dataclasses import dataclass, field

from app.conditions import DAY_NAMES, Conditions, Evidence, Interpretation, Notice
from etl.normalize import SIDO_FULL

# 시군구에서 "시·군·구"를 떼면 다른 뜻이 되는 이름. 붙여 쓴 경우만 지역으로 본다.
COMMON_WORDS = {
    "수영", "달성", "장수", "고령", "완주", "진도", "연수", "사상", "인제", "음성", "기장", "영광", "공주", "보은",
    "상주", "성주", "의성", "구미", "유성", "동해", "고성",
}  # fmt: skip
NOT_WORD = r"(?<![가-힣A-Za-z0-9])"
AFTER_PLACE = r"(?=$|[\s,.!?]|에|쪽|사는|살|근처|인근|역|의|이요|이나|나\s|랑|로|동네|부근)"

SPORT_WORDS = {
    "수영": r"수영(?!구)|아쿠아|물에서 하는",
    "요가": r"요가",
    "필라테스": r"필라테스|필라(?=[\s,]|$)",
    "헬스": r"헬스|웨이트|피트니스|휘트니스|PT(?![a-z])|피티",
    "탁구": r"탁구",
    "배드민턴": r"배드민턴|배드(?=[\s,]|$)",
    "테니스": r"테니스",
    "골프": r"(?<!파크)골프",
    "볼링": r"볼링",
    "댄스(줌바 등)": r"댄스|줌바|춤",
    "에어로빅": r"에어로빅",
    "축구(풋살)": r"축구|풋살",
    "농구": r"농구",
    "배구": r"배구",
    "야구": r"야구",
    "태권도": r"태권도",
    "합기도": r"합기도",
    "유도": r"유도(?!하|해|를 위)",
    "검도": r"검도",
    "복싱": r"복싱|권투",
    "주짓수": r"주짓수",
    "펜싱": r"펜싱",
    "클라이밍": r"클라이밍|암벽",
    "승마": r"승마",
    "롤러인라인": r"롤러|인라인",
    "빙상(스케이트)": r"스케이트(?!보드)|빙상",
    "당구": r"당구",
    "스쿼시": r"스쿼시",
    "크로스핏": r"크로스핏",
    "줄넘기": r"줄넘기",
    "무용(발레 등)": r"발레|무용",
}
EXCLUDE = r"(?:장|학원|반)?\s*(?:말고|빼고|빼|제외|은 싫|는 싫|은 별로|는 별로|은 못|는 못|외에|부 말고)"

GOAL_WORDS = {
    "체중 관리 · 유산소": r"살\s?(?:을\s?)?(?:좀\s?)?빼|살\s?빠|다이어트|체중|감량|유산소|뱃살",
    "근력 키우기": r"근력|근육|힘을? 기르|벌크",
    "유연성 · 뻐근함 완화": r"유연|뻐근|뻣뻣|스트레칭|뭉친|결리",
    "균형감각 · 순발력": r"균형|넘어지|넘어져|낙상|순발력|비틀",
}
LEVEL_WORDS = {
    "입문": r"처음|초보|입문|초급|기초|가볍|가벼운|살살|무리\s?(?:없|안)|안 해\s?[봤본]|부담\s?없",
    "중급": r"중급",
    "상급": r"상급|고급|선수",
}
DISABILITY_WORDS = {
    "지체": r"휠체어|지체\s?장애|지체",
    "뇌병변": r"뇌병변|뇌성마비",
    "시각": r"시각\s?장애|저시력",
    "청각/언어": r"청각|언어\s?장애|난청",
    "지적/자폐": r"지적\s?장애|자폐|발달\s?장애|발달장애",
}
HURT = r"아프|아파|아픈|안\s?좋|안좋|불편|통증|수술|시큰|시리|쑤시|디스크|협착|관절염|뻐근|결리|다쳐|다쳤|약하|약해"
NOT_HURT = r"안\s?아프|안\s?아파|괜찮|멀쩡|튼튼"
AGES = ["어린이", "10대", "20대", "30대", "40대", "50대", "60대", "70대 이상"]
NATIVE_AGE = {
    "스물": 20,
    "서른": 30,
    "마흔": 40,
    "쉰": 50,
    "예순": 60,
    "환갑": 60,
    "일흔": 70,
    "칠순": 70,
    "여든": 80,
    "팔순": 80,
}
NATIVE_CHILD = r"(?:다섯|여섯|일곱|여덟|아홉|열)\s?살"
MONEY = {"오": 5, "육": 6, "칠": 7, "팔": 8, "구": 9, "십": 10, "십오": 15, "이십": 20}

CARE = {
    "pain": "아픈 곳이 있으면 운동을 시작하기 전에 의사나 물리치료사와 먼저 상의해 주세요. 김코치는 진단이나 처방을 하지 않아요.",
    "urgent": "가슴 통증, 어지럼, 숨참이 있으면 운동보다 진료가 먼저예요. 지금 심하다면 119에 연락해 주세요.",
    "pregnant": "임신 중이면 운동 종류와 강도를 담당 의사와 먼저 정해 주세요. 데이터에는 임산부 강좌 표시가 없어요.",
}
MISSING = {
    r"주차": "주차",
    r"샤워|탈의": "샤워실과 탈의실",
    r"여성\s?전용|여자만": "여성 전용 여부",
    r"가까운|근처|가까이|도보|걸어서": "거리",
    r"무료|공짜": "무료 여부",
    r"셔틀|차량 운행": "셔틀",
    r"파크골프": "파크골프",
    r"경사로|엘리베이터|장애인 화장실": "경사로와 엘리베이터",
}


@dataclass
class RegionIndex:
    """지역 이름 → 표준 이름. 적재한 지역 표에서 만든다."""

    names: set[str]
    sidos: set[str]
    by_sigungu: dict[str, list[str]] = field(default_factory=dict)
    by_alias: dict[str, list[str]] = field(default_factory=dict)

    @classmethod
    def build(cls, rows: list[tuple[str, str, str, list[str]]]) -> "RegionIndex":
        index = cls({r[0] for r in rows}, {r[1] for r in rows})
        for name, _, sigungu, aliases in rows:
            index.by_sigungu.setdefault(sigungu, []).append(name)
            for alias in aliases:
                index.by_alias.setdefault(alias, []).append(name)
        return index

    def valid(self, region: str) -> bool:
        return region in self.names or region in self.sidos

    def find(self, text: str) -> tuple[list[str], str]:
        """문장에서 지역 후보와 근거가 된 말을 찾는다."""
        sido, sido_word, rest = None, "", text
        merged = re.search(NOT_WORD + r"(전남광주통합특별시|전남광주)", text)
        if merged:
            rest, sido_word = text[: merged.start()] + " " * len(merged[0]) + text[merged.end() :], merged[0]
        options = {"광주", "전남"} if merged else set()
        if not merged:
            for name, words in SIDO_FULL.items():
                for word in words:
                    # "광주 북구"의 광주는 시도, "경기 광주"의 광주는 경기 안의 시군구다.
                    if m := re.search(NOT_WORD + re.escape(word) + AFTER_PLACE, rest):
                        if sido is None or m.start() < text.index(sido_word):
                            sido, sido_word = name, word
                        break
            if sido:
                options = {sido}
                at = rest.index(sido_word)
                rest = rest[:at] + " " * len(sido_word) + rest[at + len(sido_word) :]

        hits: list[tuple[int, str, list[str]]] = []
        for table, bare in ((self.by_sigungu, True), (self.by_alias, False)):
            for key, names in table.items():
                # 별명이 1,500개쯤이라 글자가 있는 것만 정규식으로 확인한다.
                if key[:-1] not in rest:
                    continue
                names = [n for n in names if not options or n.split()[0] in options or n == "세종시"]
                if not names:
                    continue
                pattern = re.escape(key)
                stem = key[:-1]
                if len(stem) >= 2 and key[-1] in "시군구" and (sido or stem not in COMMON_WORDS):
                    if bare or stem in {"분당", "일산", "수지", "기흥", "동탄"}:
                        pattern = f"(?:{pattern}|{re.escape(stem)}{AFTER_PLACE})"
                if m := re.search(NOT_WORD + pattern, rest):
                    hits.append((m.start(), m[0], names))
            if hits:
                break
        if not hits and re.search(NOT_WORD + "일산", rest):
            hits = [(rest.index("일산"), "일산", ["경기 고양시"])]
        if hits:
            hits.sort(key=lambda h: (h[0], -len(h[1])))
            # 같은 자리에서 겹친 짧은 이름은 버린다.
            kept = [h for i, h in enumerate(hits) if not any(h[0] < g[0] + len(g[1]) for g in hits[:i])]
            names = sorted({n for h in kept for n in h[2]})
            phrase = " ".join(filter(None, [sido_word, *(h[1] for h in kept)]))
            return names, phrase
        if sido == "세종":
            return ["세종시"], sido_word
        if sido:
            return [sido], sido_word
        return [], ""


def _days(text: str) -> tuple[list[int], str]:
    found: set[int] = set()
    refused: set[int] = set()
    words = []

    def take(m: re.Match, days) -> None:
        no = re.match(r"(?:은|는|엔|에는)?\s*(?:안\s?되|안\s?돼|말고|빼고|못|제외|쉬)", text[m.end() :])
        (refused if no else found).update(days)
        words.append(m[0])

    for pattern, days in ((r"평일|주중", range(5)), (r"주말|토일", (5, 6)), (r"매일|날마다", range(7))):
        if m := re.search(pattern, text):
            take(m, days)
    for m in re.finditer(r"([월화수목금토일])요일", text):
        take(m, [DAY_NAMES.index(m[1])])
    # "월수금", "화목"처럼 이어 쓴 요일. 순서가 뒤집힌 말(일수, 금목)은 요일이 아니다.
    for m in re.finditer(NOT_WORD + r"([월화수목금토일]{2,7})(?=$|[\s,.]|에|반|만|은|이)", text):
        indexes = [DAY_NAMES.index(c) for c in m[1]]
        if indexes == sorted(set(indexes)) and m[1] not in words:
            take(m, indexes)
    # 안 되는 요일만 말했으면 나머지 요일을 원한 것으로 읽는다.
    if refused and not found:
        found = set(range(7))
    return sorted(found - refused), " ".join(words)


def _times(text: str) -> tuple[list[str], str]:
    slots, words = [], []
    for slot, pattern in (
        ("오전", r"아침|새벽|오전"),
        ("오후", r"점심|오후|(?<![가-힣])낮|한낮"),
        ("저녁", r"저녁|(?<![가-힣])밤(?!새)|퇴근|야간"),
    ):
        if m := re.search(pattern, text):
            # "오후 7시"는 저녁이다.
            if slot == "오후" and (h := re.search(r"오후\s?(\d{1,2})시", text)) and 6 <= int(h[1]) <= 11:
                slot = "저녁"
            if slot not in slots:
                slots.append(slot)
            words.append(m[0])
    return slots, " ".join(words)


def _age(text: str) -> tuple[str | None, str]:
    def band(n: int) -> str:
        return AGES[0] if n <= 12 else AGES[min(n // 10, 7)]

    if m := re.search(r"(\d{1,3})\s?(대|세|살)(?!트)", text):
        return band(int(m[1])), m[0]
    if m := re.search("|".join(NATIVE_AGE), text):
        return band(NATIVE_AGE[m[0]]), m[0]
    for age, pattern in (
        ("어린이", rf"{NATIVE_CHILD}|초등|유치원|유아|어린이|(?<![가-힣])아이(?!스)|꼬마"),
        ("10대", r"중학생|고등학생|중고생|청소년|고[123](?!\d)|중[123](?!\d)"),
        ("20대", r"대학생|여대생"),
        ("70대 이상", r"할머니|할아버지|고령|어르신|노인|시니어|노모|노부모"),
    ):
        if m := re.search(pattern, text):
            return age, m[0]
    return None, ""


def _sex(text: str) -> tuple[str | None, str]:
    if m := re.search(
        r"어머니|엄마|할머니|아내|와이프|여동생|(?<![가-힣])딸|누나|언니|여성(?!\s?전용)|여자|여대생|주부|장모|노모",
        text,
    ):
        return "여성", m[0]
    if m := re.search(r"아버지|아빠|할아버지|남편|(?<![가-힣])아들|남동생|남성|남자|장인어른", text):
        return "남성", m[0]
    return None, ""


def _pain(text: str) -> tuple[list[str], str]:
    parts, words = [], []
    for m in re.finditer(r"무릎|허리|어깨", text):
        after = text[m.end() : m.end() + 14]
        # 다음 부위가 나오기 전까지만 본다. "허리 안 아프고 무릎만 아파요"
        nxt = re.search(r"무릎|허리|어깨", after)
        scope = after[: nxt.start()] if nxt else after
        joined = nxt and re.fullmatch(r"\s?(?:도|이랑|랑|하고|와|과|,)?\s*", scope)
        if joined:
            scope = after
        if re.search(NOT_HURT, scope):
            continue
        if hurt := re.search(HURT, scope):
            parts.append(m[0])
            words.append(f"{m[0]} {hurt[0]}")
    if m := re.search(r"오십견", text):
        parts.append("어깨")
        words.append(m[0])
    return sorted(set(parts), key=["무릎", "허리", "어깨"].index), ", ".join(words)


def _price(text: str) -> tuple[int | None, str]:
    limit = r"\s*(?:원)?\s*(?:이하|이내|안쪽|안으로|미만|넘지|밑|아래|까지)"
    if m := re.search(r"(\d+(?:\.\d+)?)\s?만" + limit, text):
        return int(float(m[1]) * 10000), m[0].strip()
    if m := re.search(r"(\d{1,3}(?:,\d{3})+|\d{4,7})" + limit, text):
        return int(m[1].replace(",", "")), m[0].strip()
    if m := re.search(rf"({'|'.join(sorted(MONEY, key=len, reverse=True))})\s?만" + limit, text):
        return MONEY[m[1]] * 10000, m[0].strip()
    return None, ""


def interpret(text: str, regions: RegionIndex) -> Interpretation:
    text = re.sub(r"\s+", " ", text).strip()
    c = Conditions()
    evidence: list[Evidence] = []
    candidates: list[str] = []

    def note(name: str, phrase: str) -> None:
        evidence.append(Evidence(field=name, phrase=phrase))

    names, phrase = regions.find(text)
    if len(names) == 1:
        c.region = names[0]
        note("region", phrase)
    elif names:
        candidates = names
        note("region", phrase)

    for sport, pattern in SPORT_WORDS.items():
        hits = list(re.finditer(pattern, text, re.IGNORECASE))
        if not hits:
            continue
        kept = [m for m in hits if not re.match(EXCLUDE, text[m.end() :])]
        (c.sports if kept else c.exclude_sports).append(sport)
        note("sports" if kept else "exclude_sports", (kept or hits)[0][0])

    for name, reader in (
        ("days", _days),
        ("times", _times),
        ("age", _age),
        ("sex", _sex),
        ("pain", _pain),
        ("max_price", _price),
    ):
        value, phrase = reader(text)
        if value:
            setattr(c, name, value)
            note(name, phrase)

    for goal, pattern in GOAL_WORDS.items():
        if m := re.search(pattern, text):
            c.goals.append(goal)
            note("goals", m[0])
    for kind, pattern in DISABILITY_WORDS.items():
        if m := re.search(pattern, text):
            c.disability_types.append(kind)
            note("disability_types", m[0])
    if m := re.search(r"장애(?!물)", text):
        c.accessible = True
        if not c.disability_types:
            note("accessible", m[0])
    for level, pattern in LEVEL_WORDS.items():
        if m := re.search(pattern, text):
            c.level = level
            note("level", m[0])
            break
    return Interpretation(
        conditions=c.clean(), evidence=evidence, region_candidates=candidates, notices=notices_for(text, c)
    )


def notices_for(text: str, c: Conditions) -> list[Notice]:
    out = []
    if re.search(r"가슴.{0,4}(?:아프|아파|아픈|통증|답답|조[이여])|어지럽|어지러|숨이? ?차|호흡 ?곤란|실신", text):
        out.append(Notice(kind="care", text=CARE["urgent"]))
    if re.search(r"임산부|임신|산모", text):
        out.append(Notice(kind="care", text=CARE["pregnant"]))
    if c.pain or re.search(rf"(?:목|발목|손목|팔꿈치|고관절|골반|관절).{{0,6}}(?:{HURT})|수술", text):
        out.append(Notice(kind="care", text=CARE["pain"]))
    missing = [label for pattern, label in MISSING.items() if re.search(pattern, text)]
    if missing:
        out.append(Notice(kind="missing", text=f"{', '.join(missing)} 정보는 데이터에 없어서 찾는 데 쓰지 못했어요."))
    return out
