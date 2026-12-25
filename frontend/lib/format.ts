export const DAYS = ["월", "화", "수", "목", "금", "토", "일"];

export function daysText(days: number[]): string {
  const key = days.join("");
  if (!days.length) return "요일 미정";
  if (key === "0123456") return "매일";
  if (key === "01234") return "평일";
  if (key === "56") return "주말";
  if (key === "012345") return "월~토";
  return days.map((d) => DAYS[d]).join("");
}

export const hm = (time: string) => time.slice(0, 5);

export function hoursText(course: { start_time?: string | null; end_time?: string | null; time_ok: boolean }): string {
  if (!course.time_ok || !course.start_time || !course.end_time) return "시간 확인 필요";
  if (minutes(course.start_time) === 0 && minutes(course.end_time) >= 23 * 60) return "24시간 운영";
  return `${hm(course.start_time)}~${hm(course.end_time)}`;
}

export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const won = (price: number | null | undefined) => (price ? `${price.toLocaleString("ko-KR")}원` : "금액 확인 필요");

export function dateText(iso: string | null | undefined): string {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 한국 시각의 요일(0=월)과 분 */
export function seoulNow(at = new Date()): { day: number; minute: number } {
  const kst = new Date(at.getTime() + 9 * 60 * 60 * 1000);
  return { day: (kst.getUTCDay() + 6) % 7, minute: kst.getUTCHours() * 60 + kst.getUTCMinutes() };
}

/** 오늘부터 7일. day는 0=월 */
export function nextWeek(at = new Date()): { day: number; date: number; month: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const kst = new Date(at.getTime() + (9 + 24 * i) * 60 * 60 * 1000);
    return { day: (kst.getUTCDay() + 6) % 7, date: kst.getUTCDate(), month: kst.getUTCMonth() + 1 };
  });
}

/** "이/가", "을/를"처럼 받침에 따라 바뀌는 조사 */
export function josa(word: string, withFinal: string, without: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code <= 11171 && code % 28 > 0 ? withFinal : without);
}
