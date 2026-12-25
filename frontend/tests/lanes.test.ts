import assert from "node:assert/strict";
import { test } from "node:test";
import { nextWeek } from "../lib/format.ts";
import { axis, toLanes, type Class } from "../lib/lanes.ts";

const at = (sport: string, start: string, end: string) => ({ sport, start_time: `${start}:00`, end_time: `${end}:00` }) as Class;

test("겹치는 수업은 줄을 나누고, 줄이 모자라면 남은 수를 센다", () => {
  const list = [at("수영", "09:00", "10:00"), at("수영", "09:30", "10:30"), at("수영", "09:40", "10:40"), at("수영", "10:00", "11:00"), at("요가", "09:00", "10:00")];
  const [swim, yoga] = toLanes(list, 5, [2, 1]);
  assert.deepEqual([swim.total, swim.rows.map((r) => r.length), swim.hidden], [4, [2, 1], 1]);
  assert.equal(yoga.hidden, 0);
});

test("오늘은 지금 시각부터, 다른 날은 첫 수업부터 그린다", () => {
  const list = [at("수영", "08:00", "09:00"), at("수영", "20:00", "21:30")];
  assert.deepEqual(axis(list, null), [8, 22]);
  assert.deepEqual(axis(list, 14 * 60 + 20), [14, 22]);
});

test("날짜 띠는 한국 시각의 오늘에서 시작한다", () => {
  const week = nextWeek(new Date("2026-12-30T16:00:00Z"));
  assert.deepEqual(week[0], { day: 3, date: 31, month: 12 });
  assert.deepEqual(week[1], { day: 4, date: 1, month: 1 });
});
