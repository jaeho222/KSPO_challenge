import { test } from "node:test";
import assert from "node:assert/strict";
import { computeTop, dedupeByParticipant } from "../lib/ranking.js";

test("상위 퍼센트는 방향에 따라 계산된다", () => {
  assert.equal(computeTop([10, 20, 30, 40], 40, "higher"), 25);
  assert.equal(computeTop([10, 20, 30, 40], 10, "lower"), 25);
  assert.equal(computeTop([], 1, "higher"), null);
});

test("참여자별 최신 기록만 남긴다", () => {
  const rows = [
    { id: 1, participant_id: "a", created_at: "2026-01-01" },
    { id: 2, participant_id: "a", created_at: "2026-02-01" },
    { id: 3, participant_id: null, created_at: "2026-01-01" },
  ];
  assert.deepEqual(dedupeByParticipant(rows).map((r) => r.id), [2, 3]);
});
