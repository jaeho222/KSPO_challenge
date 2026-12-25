"""원본 한 칸을 서비스가 쓰는 값으로 바꾸는 순수 함수 모음."""

import hashlib
import re
from datetime import time

# 2026년 광주·전남 통합으로 원본에 "광주", "전남", "전남광주"가 섞여 있다.
# 사람들이 찾는 이름은 "광주 북구", "전남 순천시"이므로 예전 이름으로 모은다.
GWANGJU_DISTRICTS = {"동구", "서구", "남구", "북구", "광산구"}

SIDO_FULL = {
    "서울": ["서울특별시", "서울시", "서울"],
    "부산": ["부산광역시", "부산시", "부산"],
    "대구": ["대구광역시", "대구시", "대구"],
    "인천": ["인천광역시", "인천시", "인천"],
    "광주": ["광주광역시", "광주"],
    "대전": ["대전광역시", "대전시", "대전"],
    "울산": ["울산광역시", "울산시", "울산"],
    "세종": ["세종특별자치시", "세종시", "세종"],
    "경기": ["경기도", "경기"],
    "강원": ["강원특별자치도", "강원도", "강원"],
    "충북": ["충청북도", "충북"],
    "충남": ["충청남도", "충남"],
    "전북": ["전북특별자치도", "전라북도", "전북"],
    "전남": ["전라남도", "전남"],
    "경북": ["경상북도", "경북"],
    "경남": ["경상남도", "경남"],
    "제주": ["제주특별자치도", "제주도", "제주"],
}
MERGED_PREFIX = ("전남광주통합특별시", "전남광주")

# 같은 종목이 데이터셋마다 다른 이름으로 들어온다.
SPORT_ALIASES = {
    "축구": "축구(풋살)",
    "댄스": "댄스(줌바 등)",
    "발레": "무용(발레 등)",
    "빙상": "빙상(스케이트)",
    "클라이밍(암벽등반)": "클라이밍",
}

MOBILE = re.compile(r"01[016789][-.\s)]*\d{3,4}[-.\s]*\d{4}")
LANDLINE = re.compile(r"(?<!\d)(02|0[3-6]\d|070|050\d)[-.\s)]*(\d{3,4})[-.\s]*(\d{4})(?!\d)")
EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.]+")

AUDIENCE = {
    "어린이": r"유아|유치부|유치원|어린이|초등|초\s?\d학년|아동|키즈|유소년|주니어|7세|6세|5세",
    "청소년": r"청소년|중등|고등|중학|고교|중.?고등?부|학생|입시",
    "성인": r"성인|일반부|직장인|주부|대학생|엄마|여성",
    "어르신": r"시니어|실버|어르신|노인|경로|5060|50\+|60대",
}
AUDIENCE_IN_DESCRIPTION = {
    "어린이": r"유아|유치부|어린이|초등",
    "청소년": r"청소년|중등부|고등부|중.?고등?부",
    "성인": r"성인|일반부|직장인",
    "어르신": r"시니어|실버반|어르신|노인|60대",
}
LEVEL = {
    "입문": r"입문|초급|초보|기초|왕초보|첫걸음|처음",
    "중급": r"중급",
    "상급": r"상급|고급|선수|심화|연수반|마스터즈",
}


def clean(value: object) -> str:
    return re.sub(r"\s+", " ", str(value or "")).strip()


def make_id(*parts: str) -> str:
    return hashlib.sha256("|".join(parts).encode()).hexdigest()[:12]


def region_of(city: str, local: str) -> tuple[str, str]:
    """(시도, 시군구). 통합 이름 "전남광주"는 다시 광주와 전남으로 나눈다."""
    city, local = clean(city), clean(local)
    if city in MERGED_PREFIX:
        city = "광주" if local in GWANGJU_DISTRICTS else "전남"
    return city, local


def region_name(sido: str, sigungu: str) -> str:
    return "세종시" if sido == "세종" else f"{sido} {sigungu}"


def sido_in_address(address: str) -> str | None:
    """주소 첫머리의 시도. 통합 이름이면 뒤의 시군구로 가른다."""
    for prefix in MERGED_PREFIX:
        if address.startswith(prefix):
            rest = address[len(prefix) :].split()
            return region_of("전남광주", rest[0] if rest else "")[0]
    for sido, names in SIDO_FULL.items():
        if any(address.startswith(n) for n in names):
            return sido
    return None


def short_address(address: str) -> str:
    address = clean(address)
    for prefix in MERGED_PREFIX:
        if address.startswith(prefix):
            rest = address[len(prefix) :].strip()
            return f"{sido_in_address(address)} {rest}"
    for sido, names in SIDO_FULL.items():
        for name in names:
            if address.startswith(name + " "):
                return sido + address[len(name) :]
    return address


def sport_of(name: object) -> str:
    name = clean(name) or "기타종목"
    return SPORT_ALIASES.get(name, name)


def days_of(value: object) -> list[int]:
    value = clean(value)
    return [i for i, c in enumerate(value) if c == "1"] if re.fullmatch("[01]{7}", value) else []


def time_of(value: object) -> time | None:
    m = re.fullmatch(r"([01]\d|2[0-3]):?([0-5]\d)", clean(value))
    return time(int(m[1]), int(m[2])) if m else None


def hours_of(start: object, end: object) -> tuple[time | None, time | None, bool]:
    """시작, 끝, 시간 조건에 써도 되는지. 새벽에 닫는 곳은 그날 끝까지로 본다."""
    s, e = time_of(start), time_of(end)
    if s and e and e <= time(2) and s >= time(5):
        e = time(23, 59)
    return s, e, bool(s and e and e > s)


def price_of(value: object) -> int | None:
    value = clean(value)
    # 1만 원이 안 되는 금액은 시험 입력으로 보고 비운다.
    return int(value) if value.isdigit() and int(value) >= 1000 else None


def landline(text: str) -> str | None:
    """시설 대표번호만 고른다. 휴대전화는 개인 번호일 수 있어 쓰지 않는다."""
    m = LANDLINE.search(text)
    if not m or set(m[2] + m[3]) == {"0"}:
        return None
    return f"{m[1]}-{m[2]}-{m[3]}"


def phone_of(raw: object) -> str | None:
    digits = re.sub(r"\D", "", clean(raw))
    if re.fullmatch(r"1[568]\d{6}", digits):
        return f"{digits[:4]}-{digits[4:]}"
    m = re.fullmatch(r"(02|0[3-6]\d|070|050\d)(\d{3,4})(\d{4})", digits)
    return "-".join(m.groups()) if m else None


def mask_contacts(text: str) -> str:
    return EMAIL.sub("(이메일 가림)", MOBILE.sub("(휴대전화 가림)", text))


def description_of(value: object) -> str:
    text = str(value or "").replace("\r\n", "\n").replace("\r", "\n")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
    return mask_contacts("\n".join(line for line in lines if line))[:600]


def _tags(rules: dict[str, str], text: str) -> list[str]:
    return [tag for tag, pattern in rules.items() if re.search(pattern, text)]


def audience_of(name: str, description: str) -> list[str]:
    """강좌 이름에 대상이 적혀 있으면 그것만 믿고, 없을 때만 설명을 본다.

    설명에는 "학생 할인", "여성 탈의실"처럼 대상이 아닌 말이 섞여 있어 분명한 표현만 센다.
    """
    return _tags(AUDIENCE, name) or _tags(AUDIENCE_IN_DESCRIPTION, description)


def level_of(name: str) -> str | None:
    """이름에 단계가 하나만 적힌 강좌만 단계를 붙인다. "초급~상급"은 비워 둔다."""
    found = _tags(LEVEL, name)
    return found[0] if len(found) == 1 else None


def match_key(name: str) -> str:
    """두 시설 목록을 이름으로 맞출 때 쓰는 키. 괄호와 띄어쓰기를 지운다."""
    return re.sub(r"\(.*?\)|[\s·.,\-]", "", name).lower()
