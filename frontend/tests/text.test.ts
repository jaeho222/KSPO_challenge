import assert from "node:assert/strict";
import { test } from "node:test";
import { differs, EMPTY, overlay, relaxText, valueText, without } from "../lib/conditions.ts";
import { daysText, hoursText, josa, seoulNow } from "../lib/format.ts";
import { readView } from "../lib/view.ts";

test("요일은 묶어서 읽는다", () => {
  assert.equal(daysText([0, 1, 2, 3, 4]), "평일");
  assert.equal(daysText([5, 6]), "주말");
  assert.equal(daysText([0, 2, 4]), "월수금");
  assert.equal(daysText([]), "요일 미정");
});

test("믿을 수 없는 시간은 그대로 보여주지 않는다", () => {
  assert.equal(hoursText({ start_time: "18:00:00", end_time: "17:00:00", time_ok: false }), "시간 확인 필요");
  assert.equal(hoursText({ start_time: "09:00:00", end_time: "09:50:00", time_ok: true }), "09:00~09:50");
  assert.equal(hoursText({ start_time: "00:00:00", end_time: "23:55:00", time_ok: true }), "24시간 운영");
});

test("오늘과 지금은 한국 시각으로 센다", () => {
  // UTC 목요일 16시는 한국 금요일 1시
  assert.deepEqual(seoulNow(new Date("2026-12-24T16:00:00Z")), { day: 4, minute: 60 });
});

test("받침에 맞는 조사를 고른다", () => {
  assert.equal(josa("무릎", "이", "가"), "무릎이");
  assert.equal(josa("허리", "이", "가"), "허리가");
  assert.equal(josa("abc", "이", "가"), "abc가");
});

test("새로 읽은 조건은 말한 칸만 덮어쓴다", () => {
  const now = { ...EMPTY, region: "서울 노원구", days: [5] };
  const next = overlay(now, { ...EMPTY, pain: ["무릎"], days: [0] });
  assert.equal(next.region, "서울 노원구");
  assert.deepEqual(next.days, [0]);
  assert.deepEqual(differs(now, next), ["days", "pain"]);
});

test("장애인 이용권을 빼면 장애 유형도 함께 빠진다", () => {
  const c = without("accessible", { ...EMPTY, accessible: true, disability_types: ["시각"] });
  assert.equal(valueText("disability_types", c), null);
});

test("조건을 풀 때 나오는 수를 말로 알려준다", () => {
  assert.equal(relaxText("times", 12, EMPTY), "시간 조건을 빼면 12곳");
  assert.equal(relaxText("region", 3, { ...EMPTY, region: "서울 노원구" }), "서울 전체로 넓히면 3곳");
});

test("보기 설정 쿠키가 망가져도 기본값으로 연다", () => {
  assert.deepEqual(readView("contrast.larger"), { theme: "contrast", size: "larger" });
  assert.deepEqual(readView("<script>"), { theme: "auto", size: "normal" });
});
