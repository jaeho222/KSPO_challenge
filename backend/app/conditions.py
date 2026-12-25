"""찾는 조건의 스키마. 폼, 규칙 해석, AI 해석이 모두 이 모양으로 모인다."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

DAY_NAMES = "월화수목금토일"
Age = Literal["어린이", "10대", "20대", "30대", "40대", "50대", "60대", "70대 이상"]
TimeSlot = Literal["오전", "오후", "저녁"]
Goal = Literal["체중 관리 · 유산소", "근력 키우기", "유연성 · 뻐근함 완화", "균형감각 · 순발력"]
PainArea = Literal["무릎", "허리", "어깨"]
DisabilityType = Literal["지체", "뇌병변", "시각", "청각/언어", "지적/자폐"]
Level = Literal["입문", "중급", "상급"]
SPORTS = (
    "태권도", "헬스", "필라테스", "수영", "복싱", "댄스(줌바 등)", "축구(풋살)", "합기도", "무용(발레 등)", "줄넘기",
    "유도", "검도", "주짓수", "요가", "농구", "탁구", "배드민턴", "테니스", "골프", "클라이밍", "롤러인라인", "야구",
    "볼링", "에어로빅", "승마", "빙상(스케이트)", "크로스핏", "당구", "펜싱", "스쿼시", "배구", "종합체육시설", "기타종목",
)  # fmt: skip
Sport = Literal[SPORTS]  # type: ignore[valid-type]


class Conditions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    # "서울 강동구", 시도 전체는 "서울"
    region: str | None = Field(None, max_length=20)
    sports: list[Sport] = Field(default_factory=list, max_length=10)
    exclude_sports: list[Sport] = Field(default_factory=list, max_length=10)
    days: list[int] = Field(default_factory=list, max_length=7)
    times: list[TimeSlot] = Field(default_factory=list, max_length=3)
    age: Age | None = None
    sex: Literal["여성", "남성"] | None = None
    goals: list[Goal] = Field(default_factory=list, max_length=4)
    pain: list[PainArea] = Field(default_factory=list, max_length=3)
    accessible: bool = False
    disability_types: list[DisabilityType] = Field(default_factory=list, max_length=5)
    level: Level | None = None
    max_price: int | None = Field(None, ge=1000, le=10_000_000)

    def clean(self) -> "Conditions":
        """순서와 겹침을 정리하고, 서로 모순되는 값을 없앤다."""
        order = {s: i for i, s in enumerate(SPORTS)}
        self.sports = sorted(set(self.sports) - set(self.exclude_sports), key=order.get)
        self.exclude_sports = sorted(set(self.exclude_sports), key=order.get)
        self.days = sorted({d for d in self.days if 0 <= d <= 6})
        self.times = [t for t in ("오전", "오후", "저녁") if t in self.times]
        self.accessible = self.accessible or bool(self.disability_types)
        return self


class Evidence(BaseModel):
    """어떤 말을 보고 어떤 조건으로 읽었는지."""

    field: str
    phrase: str


class Notice(BaseModel):
    kind: Literal["care", "missing"]
    text: str


class Interpretation(BaseModel):
    conditions: Conditions
    evidence: list[Evidence] = []
    # 이름이 같은 지역이 여럿이거나 두 곳을 말했을 때 고를 후보
    region_candidates: list[str] = []
    notices: list[Notice] = []
