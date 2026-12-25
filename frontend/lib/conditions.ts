import { DAYS, daysText, won } from "./format.ts";
import type { Conditions, Interpretation } from "./types";

export const EMPTY: Conditions = {
  region: null, sports: [], exclude_sports: [], days: [], times: [], age: null, sex: null, goals: [], pain: [],
  accessible: false, disability_types: [], level: null, max_price: null,
};

export const AGES = ["어린이", "10대", "20대", "30대", "40대", "50대", "60대", "70대 이상"] as const;
export const TIMES = ["오전", "오후", "저녁"] as const;
export const PAINS = ["무릎", "허리", "어깨"] as const;
export const LEVELS = ["입문", "중급", "상급"] as const;
export const DISABILITIES = ["지체", "뇌병변", "시각", "청각/언어", "지적/자폐"] as const;
export const GOALS = {
  "체중 관리 · 유산소": "체중 관리와 유산소",
  "근력 키우기": "근력 키우기",
  "유연성 · 뻐근함 완화": "유연성, 뻐근함 풀기",
  "균형감각 · 순발력": "균형감각과 순발력",
} as const;
export const SPORTS = [
  "태권도", "헬스", "필라테스", "수영", "복싱", "댄스(줌바 등)", "축구(풋살)", "합기도", "무용(발레 등)", "줄넘기", "유도", "검도",
  "주짓수", "요가", "농구", "탁구", "배드민턴", "테니스", "골프", "클라이밍", "롤러인라인", "야구", "볼링", "에어로빅", "승마",
  "빙상(스케이트)", "크로스핏", "당구", "펜싱", "스쿼시", "배구", "종합체육시설", "기타종목",
] as const;

export const FIELD_LABEL: Record<string, string> = {
  region: "지역", sports: "종목", exclude_sports: "뺄 종목", days: "요일", times: "시간", age: "나이", sex: "성별",
  goals: "목적", pain: "불편한 곳", accessible: "장애인 이용권", disability_types: "장애 유형", level: "단계", max_price: "금액",
};

/** 조건 한 칸을 사람이 읽는 말로. 비어 있으면 null */
export function valueText(field: string, c: Conditions): string | null {
  switch (field) {
    case "region": return c.region;
    case "sports": return c.sports.join(", ") || null;
    case "exclude_sports": return c.exclude_sports.join(", ") || null;
    case "days": return c.days.length ? daysText(c.days) : null;
    case "times": return c.times.join(", ") || null;
    case "age": return c.age;
    case "sex": return c.sex;
    case "goals": return c.goals.map((g) => GOALS[g]).join(", ") || null;
    case "pain": return c.pain.join(", ") || null;
    case "accessible": return c.accessible ? "장애인 이용권 시설" : null;
    case "disability_types": return c.disability_types.join(", ") || null;
    case "level": return c.level;
    case "max_price": return c.max_price ? `${won(c.max_price)} 이하` : null;
    default: return null;
  }
}

export const without = (field: string, c: Conditions): Conditions =>
  field === "accessible" ? { ...c, accessible: false, disability_types: [] } : { ...c, [field]: EMPTY[field as keyof Conditions] };

/** 새로 읽은 조건을 지금 조건에 얹는다. 문장에 없던 칸은 그대로 둔다. */
export function overlay(now: Conditions, read: Conditions): Conditions {
  const out: Record<string, unknown> = { ...now };
  for (const [key, value] of Object.entries(read)) {
    if (Array.isArray(value) ? value.length : value) out[key] = value;
  }
  return out as Conditions;
}

/** 두 해석이 다른 칸의 이름 */
export const differs = (a: Conditions, b: Conditions) =>
  Object.keys(EMPTY).filter((k) => JSON.stringify(a[k as keyof Conditions]) !== JSON.stringify(b[k as keyof Conditions]));

export const relaxText = (field: string, count: number, c: Conditions) =>
  field === "region"
    ? `${c.region?.split(" ")[0]} 전체로 넓히면 ${count}곳`
    : `${FIELD_LABEL[field] ?? field} 조건을 빼면 ${count}곳`;

/** 첫 화면 찾기 창의 요일 묶음 */
export const DAY_GROUPS: Record<string, number[]> = { 평일: [0, 1, 2, 3, 4], 주말: [5, 6] };

export { DAYS };
export type { Conditions, Interpretation };
